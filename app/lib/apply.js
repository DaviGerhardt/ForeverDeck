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

  // item: { preset, target, sound, noSound }
  async apply(preset, lib, opts) {
    if (this.busy) throw new Error("Ainda aplicando o anterior.");
    this.busy = true;
    const P = this.prefs();
    const steps = []; const t0 = Date.now();
    const step = (s, extra) => { const e = Object.assign({ s, ms: Date.now() - t0 }, extra || {}); steps.push(e); this.log(e); };
    const dir = path.join(this.shotsDir, new Date().toISOString().replace(/[:.]/g, "-"));
    fs.mkdirSync(dir, { recursive: true });
    let cursor = null; let ok = false; let result = {};
    try {
      const mode = (opts && opts.target) || P.target;
      await this.helper.cmd("waitKeysUp", { ms: 700 });
      cursor = await this.helper.cmd("cursor");
      let tgt = null;
      if (mode !== "mouse") {
        tgt = await this.bridge.call("fd_target", [mode, String(P.videoTrack), preset.audio ? "audio" : "video"]);
        if (!tgt || !tgt.ok) throw new Error((tgt && tgt.err) || "Nenhum clipe para aplicar.");
        step("alvo", { clip: tgt.name, track: tgt.track, comps: tgt.comps });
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
      const [x0, y0, x1, y1] = fx.rect;
      const sc = this.scaleAt(x0, y0);
      const sx = Math.round(x0 + P.searchClick.x * sc), sy = Math.round(y0 + P.searchClick.y * sc);
      step("painel effects achado", { rect: fx.rect, scale: sc });

      await this.helper.cmd("click", { x: sx, y: sy, count: 1 });
      await this.helper.cmd("keys", { combo: "ctrl+a backspace" });
      await sleep(120);
      const before = await this.shot(pm, "2-busca-vazia", dir);
      await this.helper.cmd("text", { s: preset.name });
      await sleep(480);
      const after = await this.shot(pm, "3-busca-com-nome", dir);
      const loc = await this.helper.cmd("locate", { x: pm.x, y: pm.y, before, after }, 8000);
      const bands = (loc.bands || []).filter((b) => b.y0 > sy + Math.round(10 * sc));
      const rows = visibleRows(lib, preset.name);
      const idx = rows.findIndex((r) => r.id === preset.id);
      step("resultado", { bandas: bands.length, linhasEsperadas: rows.length, linha: idx });
      if (idx < 0 || bands.length < rows.length) throw new Error("Não achei a linha do preset no painel Effects (" + bands.length + " linhas na tela, " + rows.length + " esperadas).");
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
      // limpa a busca e devolve tudo como estava
      await this.helper.cmd("click", { x: sx, y: sy, count: 1 });
      await this.helper.cmd("keys", { combo: "ctrl+a backspace esc" });
      await this.helper.cmd("move", { x: cursor.x, y: cursor.y });
      step("mouse devolvido");

      if (tgt) {
        await sleep(200);
        const now = await this.bridge.call("fd_comps", []);
        const added = (now && now.comps) - tgt.comps;
        step("conferência", { antes: tgt.comps, depois: now && now.comps, esperado: preset.effects.length });
        if (!(added > 0)) throw new Error("O Premiere não aplicou o preset (o clipe continua com " + tgt.comps + " efeitos).");
        result.added = added;
        result.start = tgt.start;
      }
      ok = true;
      return Object.assign(result, { ok: true, steps, ms: Date.now() - t0, target: tgt });
    } catch (e) {
      step("erro", { error: e.message });
      if (cursor) try { await this.helper.cmd("move", { x: cursor.x, y: cursor.y }); } catch (x) {}
      const err = new Error(e.message); err.steps = steps; err.dir = dir; throw err;
    } finally {
      this.busy = false;
      try { fs.writeFileSync(path.join(dir, "passos.json"), JSON.stringify({ preset: preset.name, ok, steps }, null, 2)); } catch (e) {}
      if (ok && !this.prefs().keepShots) try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
    }
  }
}

module.exports = { Applier, visibleRows };
