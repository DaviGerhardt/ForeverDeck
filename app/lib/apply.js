"use strict";
// Aplica um preset do jeito que só o próprio Premiere sabe fazer: pelo painel Effects.
// O app acha o painel sozinho (borda azul de painel em foco), digita o nome na busca, acha a linha
// do resultado comparando a tela antes e depois, aplica no clipe e devolve o mouse. Nada de calibrar.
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

class Applier {
  constructor({ helper, bridge, config, screen, shotsDir, log }) {
    Object.assign(this, { helper, bridge, config, screen, shotsDir, log: log || (() => {}) });
    this.busy = false; this.ecRect = null;
  }
  prefs() { return this.config.data.prefs; }
  async pm() {
    const r = await this.helper.cmd("premiere");
    if (!r.found) throw new Error("Premiere não encontrado. Ele está aberto?");
    return r;
  }
  scaleAt(x, y) {
    try { const d = this.screen.getDisplayNearestPoint(this.screen.screenToDipPoint({ x, y })); return d.scaleFactor || 1; } catch (e) { return 1; }
  }
  async shot(pm, name, dir) {
    const file = path.join(dir, name + ".png");
    await this.helper.cmd("shot", { x: pm.x, y: pm.y, w: pm.w, h: pm.h, file }, 8000);
    return file;
  }
  async panelRect(pm, combo, dir, tag) {
    await this.helper.cmd("keys", { combo });
    await sleep(140);
    const a = await this.shot(pm, tag, dir);
    const r = await this.helper.cmd("locate", { x: pm.x, y: pm.y, before: a, after: a }, 8000);
    if (!r.panel) throw new Error("Não achei o painel (" + combo + "). Ele está aberto em alguma aba do Premiere?");
    return { rect: r.panel, shot: a };
  }

  // ---------- campo de busca do painel Effects, com trava de segurança ----------
  // Regra: nenhuma tecla que apaga (Backspace/Delete) é mandada, nunca (o ajudante também recusa).
  // Ctrl+A e texto só depois de confirmar na tela que o foco está DENTRO do campo de busca.
  fieldRect(panel, sx, sy, sc) {
    const [x0, y0, x1, y1] = panel;
    const h = Math.round(13 * sc);
    const fx0 = Math.max(x0 + 2, sx - Math.round(50 * sc)), fx1 = Math.min(x1 - 2, sx + Math.round(260 * sc));
    return { x: fx0, y: Math.max(y0 + 1, sy - h), w: Math.max(10, fx1 - fx0), h: Math.min(2 * h, y1 - sy + h) };
  }
  // clica no campo e confere se ele ganhou o foco (borda acesa ou o tracinho de digitação piscando)
  async focusField(panel, sx, sy, sc, step, knownR) {
    const R = knownR || this.fieldRect(panel, sx, sy, sc);
    sc = sc || 1;
    await this.helper.cmd("move", { x: sx, y: sy });
    await sleep(140); // deixa o efeito de "mouse em cima" assentar antes da foto
    await this.helper.cmd("snap", Object.assign({ key: "pre" }, R));
    await this.helper.cmd("click", { x: sx, y: sy, count: 1 });
    await sleep(160);
    const c1 = await this.helper.cmd("cmp", Object.assign({ key: "pre", update: 0 }, R));
    const lit = c1.n >= 4 && c1.n < R.w * R.h * 0.5; // a borda do campo acendeu (e não foi uma linha inteira selecionada)
    // se não acendeu, procura o tracinho de digitação piscando (o campo já podia estar com o foco)
    let blink = 0;
    if (!lit) await this.helper.cmd("snap", Object.assign({ key: "blink" }, R));
    for (let i = 0; i < 3 && !blink && !lit; i++) { await sleep(190); const c = await this.helper.cmd("cmp", Object.assign({ key: "blink" }, R)); if (c.n >= 3 && c.n < 400 && c.box && c.box[2] - c.box[0] <= Math.round(4 * sc)) blink = c.n; }
    const ok = lit || blink > 0;
    step("foco na busca?", { x: sx, y: sy, mudou: c1.n, pisca: blink, ok });
    return { ok, R, changed: c1.n };
  }
  async findSearch(panel, sc, step) {
    const P = this.prefs(), [x0, y0] = panel;
    const tries = [P.searchClick].concat([34, 28, 40, 24, 46, 52].filter((y) => y !== P.searchClick.y).map((y) => ({ x: P.searchClick.x, y })));
    for (const t of tries) {
      const sx = Math.round(x0 + t.x * sc), sy = Math.round(y0 + t.y * sc);
      const f = await this.focusField(panel, sx, sy, sc, step);
      if (f.ok) {
        if (t !== P.searchClick) { P.searchClick = { x: t.x, y: t.y }; this.config.save(); step("posição da busca guardada", t); }
        return Object.assign(f, { sx, sy });
      }
      await sleep(420); // nada de clique duplo sem querer entre as tentativas
    }
    return null;
  }

  // Aplica; se o duplo clique não mudar o clipe, tenta arrastar para o Effect Controls e guarda o que funcionou.
  async apply(preset, lib, opts) {
    if (this.busy) throw new Error("Ainda aplicando o anterior.");
    opts = opts || {};
    const P = this.prefs();
    const first = opts.method || P.applyMethod || "dblclick";
    const r = await this.applyOnce(preset, lib, Object.assign({}, opts, { method: first }));
    if (r.unchanged && r.target && !opts.method) {
      const other = first === "dblclick" ? "drag-ec" : "dblclick";
      const r2 = await this.applyOnce(preset, lib, Object.assign({}, opts, { method: other, retry: true }));
      if (!r2.unchanged) { P.applyMethod = other; this.config.save(); r2.steps = r.steps.concat(r2.steps); return r2; }
      return r2;
    }
    return r;
  }
  async applyOnce(preset, lib, opts) {
    if (this.busy) throw new Error("Ainda aplicando o anterior.");
    this.busy = true;
    const P = this.prefs();
    const steps = []; const t0 = Date.now();
    const step = (s, extra) => { const e = Object.assign({ s, ms: Date.now() - t0 }, extra || {}); steps.push(e); this.log(e); };
    const dir = path.join(this.shotsDir, new Date().toISOString().replace(/[:.]/g, "-"));
    fs.mkdirSync(dir, { recursive: true });
    let cursor = null; let ok = false; let result = { warn: "" }; let typed = null;
    try {
      const mode = P.target === "mouse" ? "mouse" : "auto";
      await this.helper.cmd("waitKeysUp", { ms: 900 });
      cursor = await this.helper.cmd("cursor");
      let tgt = null;
      if (mode !== "mouse") {
        tgt = await this.bridge.call("fd_target", ["auto", "auto", preset.audio ? "audio" : "video"]);
        if (!tgt || !tgt.ok) throw new Error((tgt && tgt.err) || "Nenhum clipe para aplicar.");
        step("alvo", { clip: tgt.name, track: tgt.track, comps: tgt.comps, keys: tgt.keys, count: tgt.count });
        if (opts.prepare && !opts.retry) { await opts.prepare(tgt); step("som preparado"); }
      }
      const pm = await this.pm();
      await this.helper.cmd("focus", { hwnd: pm.hwnd });
      step("premiere em foco");

      const method = (opts && opts.method) || P.applyMethod;
      if (method === "drag-ec" && mode !== "mouse") {
        const ec = await this.panelRect(pm, "shift+5", dir, "0-effect-controls");
        this.ecRect = ec.rect; step("effect controls achado", { rect: ec.rect });
      }
      const fx = await this.panelRect(pm, "shift+7", dir, "1-effects");
      const sc = this.scaleAt(fx.rect[0], fx.rect[1]);
      step("painel effects achado", { rect: fx.rect, scale: sc });

      const field = await this.findSearch(fx.rect, sc, step);
      if (!field) throw new Error("Não consegui pôr o cursor na busca do painel Effects, então parei sem digitar nada (seus presets estão seguros). Deixe o painel Effects um pouco maior e tente de novo.");
      const { sx, sy } = field;
      await this.helper.cmd("keys", { combo: "ctrl+a" }); // só seleciona o texto da busca (o foco já foi conferido)
      await sleep(60);
      const before = await this.shot(pm, "2-antes-de-digitar", dir);
      await this.helper.cmd("snap", Object.assign({ key: "field" }, field.R));
      await this.helper.cmd("text", { s: preset.name });
      await sleep(480);
      // o nome tem que ter aparecido DENTRO da busca; senão a digitação foi parar em outro lugar
      const cf = await this.helper.cmd("cmp", Object.assign({ key: "field" }, field.R));
      const minText = Math.max(10, Math.min(60, preset.name.length * 3));
      step("nome na busca?", { mudou: cf.n, minimo: minText });
      if (cf.n < minText) throw new Error("O nome não apareceu na busca do painel Effects, então parei por segurança (nada foi apagado). Tente de novo; se repetir, mande a pasta de diagnóstico.");
      typed = field;
      const after = await this.shot(pm, "3-busca-com-nome", dir);
      const loc = await this.helper.cmd("locate", { x: pm.x, y: pm.y, before, after }, 8000);
      const bands = (loc.bands || []).filter((b) => b.y0 > sy + Math.round(10 * sc));
      const rows = visibleRows(lib, preset.name);
      const idx = rows.findIndex((r) => r.id === preset.id);
      step("resultado", { bandas: bands.length, linhasEsperadas: rows.length, linha: idx });
      if (idx < 0 || idx >= bands.length) throw new Error("Não achei a linha do preset no painel Effects (" + bands.length + " linhas na tela, " + rows.length + " esperadas). Deixe o painel Effects mais alto e tente de novo.");
      const b = bands[idx];
      const rx = Math.min(b.x1, b.x0 + Math.round(28 * sc)), ry = b.y;

      if (mode === "mouse") {
        await this.helper.cmd("drag", { x: rx, y: ry, x2: cursor.x, y2: cursor.y });
        step("arrastado até o mouse");
      } else if (method === "drag-ec") {
        const [ex0, ey0, ex1, ey1] = this.ecRect;
        await this.helper.cmd("drag", { x: rx, y: ry, x2: Math.round((ex0 + ex1) / 2), y2: Math.round(ey0 + (ey1 - ey0) * 0.6) });
        step("arrastado para o Effect Controls");
      } else {
        await this.helper.cmd("click", { x: rx, y: ry, count: 2 });
        step("duplo clique no preset");
      }
      await sleep(160);
      await this.clearSearch(fx.rect, sx, sy, sc, step, result);
      typed = null;
      await this.helper.cmd("move", { x: cursor.x, y: cursor.y });
      step("mouse devolvido");

      if (tgt) {
        await sleep(220);
        const now = await this.bridge.call("fd_comps", []);
        const changed = now && (now.comps !== tgt.comps || now.keys !== tgt.keys || now.sig !== tgt.sig);
        step("conferência", { antes: [tgt.comps, tgt.keys], depois: now && [now.comps, now.keys], mudou: !!changed });
        if (!changed) { result.unchanged = true; result.warn = "Não deu para confirmar que o preset entrou (o clipe ficou igual). Se ele já tinha esse preset, está tudo certo."; }
        result.start = tgt.start;
      }
      ok = true;
      return Object.assign(result, { ok: true, steps, ms: Date.now() - t0, target: tgt });
    } catch (e) {
      step("erro", { error: e.message });
      if (typed) try { await this.clearSearch(null, typed.sx, typed.sy, null, step, {}, typed); } catch (x) {}
      if (cursor) try { await this.helper.cmd("move", { x: cursor.x, y: cursor.y }); } catch (x) {}
      const err = new Error(e.message); err.steps = steps; err.dir = dir; throw err;
    } finally {
      this.busy = false;
      try { fs.writeFileSync(path.join(dir, "passos.json"), JSON.stringify({ preset: preset.name, ok, steps }, null, 2)); } catch (e) {}
      if (ok && !this.prefs().keepShots) try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
    }
  }
  // Limpa a busca do painel Effects: confere o foco de novo, seleciona o texto e apaga com um Backspace
  // "de texto" (só funciona dentro de campo de texto; num painel não faz nada). Se não der, deixa o nome lá.
  async clearSearch(panel, sx, sy, sc, step, result, known) {
    let f;
    if (known) f = await this.focusField(null, sx, sy, null, step, known.R);
    else f = await this.focusField(panel, sx, sy, sc, step);
    if (!f.ok) { result.warn = "A busca do painel Effects ficou com o nome do preset (limpe à mão)."; step("busca não limpa"); return; }
    await this.helper.cmd("snap", Object.assign({ key: "clr" }, f.R));
    await this.helper.cmd("keys", { combo: "ctrl+a" });
    await sleep(40);
    await this.helper.cmd("textBackspace");
    await sleep(200);
    const c = await this.helper.cmd("cmp", Object.assign({ key: "clr" }, f.R));
    step("busca limpa?", { mudou: c.n });
    if (c.n < 6) result.warn = result.warn || "A busca do painel Effects ficou com o nome do preset (limpe à mão).";
  }
}

module.exports = { Applier, visibleRows };
