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
      const mode = P.target === "mouse" ? "mouse" : "auto";
      await this.helper.cmd("waitKeysUp", { ms: 900 });
      const cursor = await this.helper.cmd("cursor");
      // alvo no Premiere e janela do Premiere ao mesmo tempo
      const [tgt, pm] = await Promise.all([
        mode !== "mouse" ? this.bridge.call("fd_target", ["auto", "auto", preset.audio ? "audio" : "video"]) : Promise.resolve(null),
        this.helper.cmd("premiere"),
      ]);
      if (!pm || !pm.found) throw new Error("Premiere não encontrado. Ele está aberto?");
      if (mode !== "mouse") {
        if (!tgt || !tgt.ok) throw new Error((tgt && tgt.err) || "Nenhum clipe para aplicar.");
        step("alvo", { clip: tgt.name, track: tgt.track, comps: tgt.comps, keys: tgt.keys, count: tgt.count });
        if (opts.prepare) { await opts.prepare(tgt); step("som preparado"); }
      }
      await this.helper.cmd("focus", { hwnd: pm.hwnd });
      const rows = visibleRows(lib, preset.name);
      const idx = rows.findIndex((r) => r.id === preset.id);
      if (idx < 0) throw new Error("Esse preset não está na lista de presets do Premiere. Feche e abra o Premiere para ele gravar os presets novos.");
      const L = P.layout && P.layout.win === pm.w + "x" + pm.h ? P.layout : {};
      const sc = this.scaleAt(pm.x + 10, pm.y + 10);
      const args = { hwnd: pm.hwnd, name: preset.name, idx, minText: Math.max(10, Math.min(60, preset.name.length * 3)), sc,
        mode: mode === "mouse" ? "pt" : "ec", tx: cursor.x, ty: cursor.y, syo: (P.searchClick && P.searchClick.y) || 58, sxo: (P.searchClick && P.searchClick.x) || 60 };
      if (L.fx) args.fx = L.fx; if (L.ec) args.ec = L.ec; if (L.tl) args.tl = L.tl;
      const m = await this.helper.cmd("macro", args, 9000);
      step("macro", { ok: m.ok, ms: m.ms, passos: m.steps, recal: !!m.recal, etapa: m.stage, linhas: m.bands, texto: m.textPx, de: m.from, para: m.to });
      if (m.fx) {
        P.layout = { win: pm.w + "x" + pm.h, fx: m.fx, ec: m.ec || L.ec || null, tl: m.tl || L.tl || null };
        if (m.syo) P.searchClick = { x: args.sxo, y: m.syo };
        this.config.save();
      }
      if (!m.ok) { keep = true; if (m.stage === "ec" || m.stage === "fx") { P.layout = null; this.config.save(); } throw new Error(m.error || "Não consegui aplicar."); }
      if (m.warn) result.warn = m.warn;
      if (tgt) {
        // confere o clipe assim que o Premiere registrar (sem esperar à toa)
        let now = null, changed = false;
        for (let i = 0; i < 10 && !changed; i++) {
          await sleep(i ? 70 : 40);
          now = await this.bridge.call("fd_comps", []);
          changed = !!(now && (now.comps !== tgt.comps || now.keys !== tgt.keys || now.sig !== tgt.sig));
        }
        step("conferência", { antes: [tgt.comps, tgt.keys], depois: now && [now.comps, now.keys], mudou: changed });
        if (!changed) {
          keep = true; result.unchanged = true;
          result.warn = "Não deu para confirmar que o preset entrou (o clipe ficou igual). Se ele já tinha esse preset, está tudo certo.";
        }
        result.start = tgt.start;
      }
      ok = true;
      return Object.assign(result, { ok: true, steps, ms: Date.now() - t0, target: tgt });
    } catch (e) {
      keep = true;
      step("erro", { error: e.message });
      const err = new Error(e.message); err.steps = steps; err.dir = dir; throw err;
    } finally {
      this.busy = false;
      if (keep || this.prefs().keepShots) {
        try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "passos.json"), JSON.stringify({ preset: preset.name, ok, steps }, null, 2)); } catch (e) {}
        try { const pm = await this.helper.cmd("premiere"); if (pm.found) await this.helper.cmd("shot", { x: pm.x, y: pm.y, w: pm.w, h: pm.h, file: path.join(dir, "tela.png") }, 8000); } catch (e) {}
      }
    }
  }
}

module.exports = { Applier, visibleRows };
