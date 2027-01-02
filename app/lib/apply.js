"use strict";
// Aplica um preset do jeito que só o próprio Premiere sabe fazer: pelo painel Effects.
// O app acha o painel sozinho (borda azul de painel em foco), digita o nome na busca, acha a linha
// do resultado, ARRASTA o preset para o Effect Controls e devolve o mouse. Tudo numa tacada só no ajudante.
// Segurança: toda tecla e todo clique vão com a "trava" (guard): o ajudante só manda se a janela principal do
// Premiere estiver na frente, sem diálogo nem menu aberto, e o ponto do clique cair nela. Duplo clique, nunca
// (no preset ele abre o "Preset Properties").
const fs = require("fs");
const path = require("path");
const os = require("os");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const lower = (s) => String(s).toLowerCase();

// Linhas que o painel Effects mostra ao buscar `q`, só dentro da pasta Presets (a primeira do painel).
// Ordem suposta: pastas primeiro, depois presets, cada grupo em ordem alfabética (o teste confirma).
function visibleRows(lib, q) {
  const k = lower(q);
  const root = { name: "Presets", folders: new Map(), items: [] };
  for (const p of lib.presets) {
    let node = root;
    for (const f of p.folder) { if (!node.folders.has(f)) node.folders.set(f, { name: f, folders: new Map(), items: [] }); node = node.folders.get(f); }
    node.items.push(p);
  }
  const cmp = (a, b) => a.localeCompare(b, "pt", { sensitivity: "base", numeric: true });
  const rows = [];
  function has(node) { return node.items.some((p) => lower(p.name).includes(k)) || [...node.folders.values()].some(has); }
  function walk(node, depth) {
    if (depth >= 0) rows.push({ kind: "folder", name: node.name, depth });
    const fs2 = [...node.folders.values()].filter(has).sort((a, b) => cmp(a.name, b.name));
    for (const f of fs2) walk(f, depth + 1);
    const its = node.items.filter((p) => lower(p.name).includes(k)).sort((a, b) => cmp(a.name, b.name));
    for (const p of its) rows.push({ kind: "preset", id: p.id, name: p.name, depth: depth + 1 });
  }
  if (has(root)) walk(root, 0);
  return rows;
}

// diagnóstico: guarda só as últimas `keep` pastas de aplicação (as mais velhas saem). Só pastas com nome de data
// criadas aqui dentro (2026-12-20T10-30-00-000Z); nenhum outro arquivo é tocado.
function pruneShots(dir, keep) {
  try {
    const old = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/.test(d.name)).map((d) => d.name).sort();
    for (const n of old.slice(0, Math.max(0, old.length - keep))) {
      const p = path.join(dir, n);
      try { for (const f of fs.readdirSync(p)) if (f === "passos.json" || f === "tela.png" || f === "antes.png") fs.unlinkSync(path.join(p, f)); fs.rmdirSync(p); } catch (e) {} // só sai se ficou vazia
    }
  } catch (e) {}
}
class Applier {
  constructor({ helper, bridge, config, screen, shotsDir, log }) {
    Object.assign(this, { helper, bridge, config, screen, shotsDir, log: log || (() => {}) });
    this.busy = false;
  }
  prefs() { return this.config.data.prefs; }
  scaleAt(x, y) {
    try { const d = this.screen.getDisplayNearestPoint(this.screen.screenToDipPoint({ x, y })); return d.scaleFactor || 1; } catch (e) { return 1; }
  }
  async apply(preset, lib, opts) { return this.applyOnce(preset, lib, opts || {}); }

  // Uma tacada só no ajudante ("macro"): foco nos painéis, busca, nome, lista, arrasto, limpa e devolve o mouse.
  // O app só prepara (alvo no Premiere, linha esperada, posições guardadas) e confere o clipe no fim.
  async applyOnce(preset, lib, opts) {
    if (this.busy) throw new Error("Ainda aplicando o anterior.");
    this.busy = true;
    const P = this.prefs();
    const steps = []; const t0 = Date.now();
    const step = (s, extra) => { const e = Object.assign({ s, ms: Date.now() - t0 }, extra || {}); steps.push(e); this.log(e); };
    const dir = path.join(this.shotsDir, new Date().toISOString().replace(/[:.]/g, "-"));
    let ok = false; let keep = false; const result = { warn: "" };
    try {
      // arrastado do ForeverDeck e solto na timeline: vai para o clipe embaixo do ponto onde soltou
      const at = opts.at && isFinite(opts.at.x) && isFinite(opts.at.y) ? { x: Math.round(opts.at.x), y: Math.round(opts.at.y) } : null;
      const mode = at ? "drop" : P.target === "mouse" ? "mouse" : "auto";
      // ao mesmo tempo: o alvo no Premiere e, do lado do Windows, a tecla subir, o mouse e a janela do Premiere
      const win = async () => { await this.helper.cmd("waitKeysUp", { ms: 900 }); return [await this.helper.cmd("cursor"), await this.helper.cmd("premiere")]; };
      const [tgt, [cursor, pm]] = await Promise.all([
        mode === "auto" ? this.bridge.call("fd_target", ["auto", "auto", preset.audio ? "audio" : "video"]) : Promise.resolve(null),
        win(),
      ]);
      if (!pm || !pm.found) throw new Error("Premiere não encontrado. Ele está aberto?");
      if (mode === "auto") {
        if (!tgt || !tgt.ok) throw new Error((tgt && tgt.err) || "Nenhum clipe para aplicar.");
        step("alvo", { clip: tgt.name, track: tgt.track, comps: tgt.comps, keys: tgt.keys, count: tgt.count });
        if (opts.prepare) { await opts.prepare(tgt); step("som preparado"); }
      }
      const L0 = P.layout && P.layout.win === pm.w + "x" + pm.h ? P.layout : {};
      if (at) {
        if (at.x < pm.x || at.y < pm.y || at.x >= pm.x + pm.w || at.y >= pm.y + pm.h) throw new Error("Solte o preset em cima de um clipe na timeline do Premiere. Não apliquei nada.");
        if (L0.tl && (at.x < L0.tl[0] || at.x > L0.tl[2] || at.y < L0.tl[1] || at.y > L0.tl[3])) throw new Error("Solte o preset em cima de um clipe na timeline do Premiere. Não apliquei nada.");
        if (opts.tr) {
          const t0 = await this.bridge.call("fd_tr0", []).catch(() => null);
          if (!t0 || !t0.ok) throw new Error("Não consegui ler a timeline do Premiere. Não apliquei nada.");
          if (!t0.can) throw new Error("Esta versão do Premiere não deixa o ForeverDeck conferir a transição, então não apliquei. Use a tecla ou Aplicar agora.");
          step("foto antes", { transicoes: t0.n });
        } else {
          const d0 = await this.bridge.call("fd_drop0", []).catch(() => null);
          if (!d0 || !d0.ok) throw new Error("Não consegui ler a timeline do Premiere. Não apliquei nada.");
          step("foto antes", { clipes: d0.n });
        }
      }
      // arrastado com som junto: o arquivo do som já fica pronto no projeto antes de soltar (depois só entra na timeline)
      if (at && opts.preload) { await opts.preload().catch(() => {}); step("som pronto"); }
      const fo = await this.helper.cmd("focus", { hwnd: pm.hwnd }).catch(() => null);
      if (!fo) throw new Error("Não consegui trazer o Premiere para a frente. Clique nele e tente de novo.");
      const byName = !!(opts.tr || opts.fx); // transição ou efeito: a linha é achada pela largura do nome na busca
      const rows = byName ? [] : visibleRows(lib, preset.name);
      const idx = byName ? -1 : rows.findIndex((r) => r.id === preset.id);
      if (idx < 0 && !byName) throw new Error("Esse preset não está na lista de presets do Premiere. Feche e abra o Premiere para ele gravar os presets novos.");
      const L = P.layout && P.layout.win === pm.w + "x" + pm.h ? P.layout : {};
      const sc = this.scaleAt(pm.x + 10, pm.y + 10);
      const args = { hwnd: pm.hwnd, name: preset.name, idx, minText: Math.max(10, Math.min(60, preset.name.length * 3)), sc,
        mode: mode === "auto" ? "ec" : "pt", tx: at ? at.x : cursor.x, ty: at ? at.y : cursor.y, inTl: at ? 1 : 0,
        // transição: a linha dela vem depois de 2 pastas (Video Transitions › Dissolve › Cross Dissolve); espera as 3 aparecerem
        minRows: opts.tr ? 3 : 2, exactRows: opts.tr ? 3 : 0, byW: byName ? 1 : 0,
        // seção do painel Effects onde o item mora (ordem fixa: 2 Audio Effects, 3 Audio Transitions, 4 Video Effects, 5 Video Transitions)
        sect: opts.tr ? (preset.audio ? 3 : 5) : opts.fx ? (preset.audio ? 2 : 4) : -1, syo: (P.searchClick && P.searchClick.y) || 58, sxo: (P.searchClick && P.searchClick.x) || 60 };
      args.before = path.join(dir, "antes.png"); // só é gravado se uma aba não puder voltar para a frente
      if (L.fx) args.fx = L.fx; if (L.ec) args.ec = L.ec; if (L.tl) args.tl = L.tl;
      // um clipe por vez: com vários selecionados o Effect Controls fica vazio, então o app seleciona cada um,
      // aplica e no fim devolve a seleção inteira
      const multi = tgt && tgt.count > 1;
      let lastM = null;
      const one = async (base, i, more) => {
        const m = await this.helper.cmd("macro", Object.assign({}, args, more || {}), 9000);
        lastM = m;
        step("macro" + (multi ? " " + (i + 1) : "") + (more && more.nth ? " tentativa " + (more.nth + 1) : ""), { ok: m.ok, ms: m.ms, passos: m.steps, recal: !!m.recal, etapa: m.stage, linhas: m.bands, texto: m.textPx, de: m.from, para: m.to, batem: m.batem });
        if (m.tabMiss) keep = true; // um painel não voltou para a frente: guarda as fotos de antes e de depois
        if (!m.ok && m.dropped && m.stage !== "depois") { m.ok = true; m.warn = m.warn || "O preset foi solto, mas não consegui deixar os painéis como estavam."; } // já soltou: confere o clipe em vez de dizer que falhou
        if (m.fx) {
          P.layout = { win: pm.w + "x" + pm.h, fx: m.fx, ec: m.ec || L.ec || null, tl: m.tl || L.tl || null };
          if (m.syo) P.searchClick = { x: args.sxo, y: m.syo };
          this.config.save();
          args.fx = m.fx; if (m.ec) args.ec = m.ec; if (m.tl) args.tl = m.tl;
        }
        if (!m.ok) { keep = true; throw new Error((multi && i ? "Apliquei em " + i + " de " + tgt.count + " clipes e parei: " : "") + (m.error || "Não consegui aplicar.")); }
        if (m.warn) result.warn = m.warn;
        // som preparado: entra logo depois de soltar o preset, sem esperar a conferência do clipe
        if (opts.early && !multi && !at) { await opts.early(); step("som"); }
        if (base) {
          // confere o clipe assim que o Premiere registrar (sem esperar à toa)
          let now = null, changed = false;
          for (let k = 0; k < 10 && !changed; k++) {
            await sleep(k ? 70 : 40);
            now = await this.bridge.call("fd_comps", []);
            changed = !!(now && (now.comps !== base.comps || now.keys !== base.keys || now.sig !== base.sig));
          }
          step("conferência" + (multi ? " " + (i + 1) : ""), { antes: [base.comps, base.keys], depois: now && [now.comps, now.keys], mudou: changed });
          return changed;
        }
        return true;
      };
      const undoMine = async (check) => {
        await this.helper.cmd("tlfocus", { tl: args.tl, guard: pm.hwnd }).catch(() => {});
        await sleep(120);
        await this.helper.cmd("keys", { combo: "ctrl+z", guard: pm.hwnd }).catch(() => {});
        for (let k = 0; k < 8; k++) { await sleep(k ? 90 : 60); const r = await this.bridge.call(check, []).catch(() => null); if (r && r.ok && Array.isArray(r.list) && !r.list.length) return true; }
        return false;
      };
      // várias linhas com o mesmo nome no painel Effects (pastas próprias, plugins com nomes iguais):
      // tenta uma, confere pelo nome o que entrou e, se for outro, desfaz e tenta a próxima (até 3)
      const MAXTRY = 3;
      if (multi) {
        result.starts = [];
        let fails = 0, ran = 0, done = new Set(), starts0 = null;
        // 1º jeito (rápido): busca o preset uma vez só e solta num dos clipes selecionados da timeline;
        // o Premiere aplica em todos. Só se der para conferir tudo; senão, um por vez (o jeito seguro de antes).
        if (!preset.audio && args.tl) {
          const before = await this.bridge.call("fd_sigsAll", []).catch(() => null);
          if (before && before.ok && Array.isArray(before.list) && before.list.length === tgt.count) {
            starts0 = before.starts;
            const m = await this.helper.cmd("macro", Object.assign({}, args, { mode: "sel", selN: tgt.count }), 9000).catch((e) => ({ ok: false, error: e.message }));
            step("macro todos", { ok: m.ok, ms: m.ms, etapa: m.stage, caixas: m.selRects, caixa: m.selBox, erro: m.ok ? undefined : m.error });
            if (m.fx) { args.fx = m.fx; if (m.tl) args.tl = m.tl; }
            if (m.tabMiss) keep = true;
            if (!m.ok && m.dropped && m.stage !== "depois") m.ok = true; // já soltou: confere, nunca aplica de novo
            // sem resposta do ajudante: não dá para saber se o preset já foi solto, então para em vez de arriscar aplicar duas vezes
            if (!m.ok && !m.steps) { keep = true; throw new Error("O Premiere demorou a responder e não sei se o preset entrou. Confira os clipes antes de aplicar de novo."); }
            if (!m.ok && m.stage === "depois") throw new Error(m.error || "Apareceu algo no Premiere depois de soltar o preset.");
            if (m.ok) {
              // espera o Premiere registrar (presets pesados demoram); para assim que todos mudarem
              let now = null;
              for (let k = 0; k < 36; k++) {
                await sleep(k ? 70 : 40);
                const r = await this.bridge.call("fd_sigsAll", []).catch(() => null);
                if (r && r.ok && Array.isArray(r.list)) now = r;
                if (now && (now.others !== before.others || now.list.every((x, i) => x !== before.list[i]))) break;
              }
              // soltou mas não deu para conferir: não aplica de novo (poderia duplicar o preset)
              if (!now) { keep = true; throw new Error("Soltei o preset, mas não consegui conferir os clipes. Confira no Premiere antes de aplicar de novo."); }
              if (now.others !== before.others) {
                // caiu em algum clipe que não era alvo: desfaz na hora e para
                await this.helper.cmd("tlfocus", { tl: args.tl, guard: pm.hwnd }).catch(() => {});
                await sleep(120);
                await this.helper.cmd("keys", { combo: "ctrl+z", guard: pm.hwnd }).catch(() => {});
                keep = true;
                throw new Error("O preset caiu num clipe que não estava selecionado, então desfiz. Nada mudou. Tente de novo.");
              }
              now.list.forEach((x, i) => { if (x !== before.list[i]) done.add(i); });
              step("conferência todos", { mudaram: done.size, de: tgt.count });
              if (m.warn) result.warn = m.warn;
              if (done.size) result.fast = true;
            }
          }
        }
        try {
          for (let i = 0; i < tgt.count; i++) {
            if (done.has(i)) { result.starts.push(starts0 ? starts0[i] : undefined); continue; }
            ran++;
            const b = await this.bridge.call("fd_pickOne", [i]);
            if (!b || !b.ok) throw new Error((b && b.err) || "Não consegui selecionar o clipe " + (i + 1) + ".");
            if (i) await sleep(60);
            if (!(await one(b, i))) fails++;
            result.starts.push(b.start);
          }
        } finally { try { await this.bridge.call("fd_reselect", []); } catch (e) {} }
        if (fails) { keep = true; result.unchanged = fails === tgt.count; result.unsure = !result.unchanged; result.warn = "Em " + fails + " de " + tgt.count + " clipes não deu para confirmar que o preset entrou (se já tinham esse preset, está tudo certo)."; }
        result.start = tgt.start;
        result.hist = (done.size ? 1 : 0) + ran; // passos no histórico: 1 pelo jeito rápido + 1 por clipe do jeito seguro
      } else if (at && opts.tr) {
        // qual transição entrou (e em qual corte); se for outra, desfaz e tenta a próxima linha com o mesmo nome
        let list = null, fps = 0;
        const want = lower(opts.tr.name);
        for (let n = 0; ; n++) {
          await one(null, 0, { nth: n });
          list = null;
          for (let k = 0; k < 14; k++) {
            await sleep(k ? 90 : 40);
            const r = await this.bridge.call("fd_tr1", []).catch(() => null);
            if (r && r.ok && Array.isArray(r.list)) { list = r.list; fps = r.fps || 0; if (list.length) break; }
          }
          step("conferência", { entraram: list ? list.map((x) => x.name) : null, tentativa: n + 1 });
          result.drop = true;
          const bad = (list || []).filter((x) => lower(x.name) !== want);
          if (!bad.length) break;
          keep = true;
          const back = await undoMine("fd_tr1");
          const hits = (lastM && +lastM.batem) || 1;
          if (!back) throw new Error("Entrou outra transição (" + bad[0].name + ") e tentei desfazer, mas não consegui confirmar. Confira no Premiere (Ctrl+Z).");
          if (n + 1 >= Math.min(hits, MAXTRY)) throw new Error("Entrou outra transição (" + bad[0].name + "), então desfiz. Nada mudou." + (hits > 1 ? " Tentei " + Math.min(hits, MAXTRY) + " linhas com esse nome." : "") + " Use a tecla ou Aplicar agora.");
          await sleep(150);
        }
        if (!list || !list.length) {
          keep = true; result.unchanged = true;
          result.warn = "Não deu para confirmar que a transição entrou. Solte bem em cima do corte e confira no Premiere.";
        } else {
          const t = list[0];
          result.target = { name: t.name, count: list.length, track: (t.audio ? "A" : "V") + (t.track + 1) };
          result.hist = 1;
          const fr = Math.round(+opts.tr.frames || 0);
          if (fr > 0 && fps > 0 && Math.abs((t.end - t.start) * fps - fr) > 0.5) {
            const r = await this.bridge.call("fd_trFrames", [!!t.audio, t.track, t.start, t.end, fr]).catch(() => null);
            if (r && r.ok && r.exact) { result.frames = fr; result.hist = 2; }
            else result.warn = "Entrou com a duração padrão do Premiere (não consegui mudar para " + fr + " frames).";
          } else if (fr > 0) result.frames = fr;
        }
      } else if (at) {
        // quais clipes mudaram (o do ponto, ou todos os selecionados se soltou num selecionado)
        let list = null;
        const wantFx = opts.fx ? lower(opts.fx.name) : "";
        for (let n = 0; ; n++) {
          await one(null, 0, opts.fx ? { nth: n } : null);
          list = null;
          for (let k = 0; k < 14; k++) {
            await sleep(k ? 90 : 40);
            const r = await this.bridge.call("fd_drop1", []).catch(() => null);
            if (r && r.ok && Array.isArray(r.list)) { list = r.list; if (list.length) break; }
          }
          step("conferência", { mudaram: list ? list.length : null, tentativa: n + 1 });
          if (!opts.fx || !list || !list.length) break;
          // só o que entrou agora conta (o clipe podia já ter esse mesmo efeito antes)
          const added = (c) => (c.n0 >= 0 && c.n0 <= c.fx.length ? c.fx.slice(c.n0) : c.fx);
          const wrong = list.filter((c) => Array.isArray(c.fx) && !added(c).some((x) => lower(x) === wantFx));
          if (!(wrong.length && wrong.length === list.length)) break;
          keep = true;
          const nm = added(wrong[0])[0] || wrong[0].fx[wrong[0].fx.length - 1] || "?", back = await undoMine("fd_drop1");
          const hits = (lastM && +lastM.batem) || 1;
          if (!back) throw new Error("Entrou outro efeito (" + nm + ") e tentei desfazer, mas não consegui confirmar. Confira no Premiere (Ctrl+Z).");
          if (n + 1 >= Math.min(hits, MAXTRY)) throw new Error("Entrou outro efeito (" + nm + "), então desfiz. Nada mudou." + (hits > 1 ? " Tentei " + Math.min(hits, MAXTRY) + " linhas com esse nome." : "") + " Use a tecla ou Aplicar agora.");
          await sleep(150);
        }
        result.drop = true;
        if (!list || !list.length) {
          keep = true; result.unchanged = true;
          result.warn = "Não deu para confirmar que o preset entrou. Confira no Premiere antes de soltar de novo.";
        } else {
          const vis = list.filter((c) => !c.audio), use = vis.length ? vis : list;
          result.target = { name: use[0].name, count: use.length, track: use[0].track };
          result.starts = use.map((c) => c.start).filter((t, i, a) => a.indexOf(t) === i).sort((x, y) => x - y);
          result.hist = 1;
        }
      } else {
        const changed = await one(tgt, 0);
        if (tgt) {
          if (!changed) {
            keep = true; result.unchanged = true;
            result.warn = "Não deu para confirmar que o preset entrou (o clipe ficou igual). Se ele já tinha esse preset, está tudo certo.";
          }
          result.start = tgt.start;
        }
      }
      ok = true;
      return Object.assign(result, { ok: true, steps, ms: Date.now() - t0, target: result.target || tgt });
    } catch (e) {
      keep = true;
      step("erro", { error: e.message });
      const err = new Error(e.message); err.steps = steps; err.dir = dir; throw err;
    } finally {
      this.busy = false;
      if (keep || this.prefs().keepShots) {
        try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "passos.json"), JSON.stringify({ preset: preset.name, ok, steps }, null, 2)); } catch (e) {}
        try { const pm = await this.helper.cmd("premiere"); if (pm.found) await this.helper.cmd("shot", { x: pm.x, y: pm.y, w: pm.w, h: pm.h, file: path.join(dir, "tela.png") }, 8000); } catch (e) {}
        pruneShots(this.shotsDir, 20);
      }
    }
  }
}

module.exports = { Applier, visibleRows, pruneShots };
