"use strict";
// Indexa as pastas de efeitos sonoros. Guarda só um número por arquivo (onde o som começa), nunca cópias do áudio.
const fs = require("fs");
const path = require("path");

const EXT = new Set([".wav", ".mp3", ".aif", ".aiff", ".ogg", ".flac", ".m4a", ".aac"]);

function scan(folders) {
  const out = [];
  const seen = new Set();
  function walk(dir, root, depth) {
    if (depth > 12) return;
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      if (e.name.startsWith(".")) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, root, depth + 1);
      else if (EXT.has(path.extname(e.name).toLowerCase())) {
        const key = full.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        let st; try { st = fs.statSync(full); } catch (x) { continue; }
        const rel = path.relative(root, dir);
        out.push({ id: "s:" + full, path: full, name: path.basename(e.name, path.extname(e.name)), file: e.name, folder: rel ? rel.split(path.sep) : [], root, size: st.size, mtime: Math.round(st.mtimeMs) });
      }
    }
  }
  for (const f of folders || []) walk(f, f, 0);
  return out;
}

// Sons soltos: arquivos do PC arrastados para uma pasta do ForeverDeck. Só o caminho é guardado; o arquivo fica onde está.
// Se o arquivo mudar de lugar, o som continua na lista com o aviso (missing), sem apagar nada do que foi configurado.
function loose(paths, have) {
  const seen = new Set((have || []).map((s) => s.path.toLowerCase())), out = [];
  for (const full of paths || []) {
    if (typeof full !== "string" || !path.isAbsolute(full) || !EXT.has(path.extname(full).toLowerCase())) continue;
    const key = full.toLowerCase(); if (seen.has(key)) continue; seen.add(key);
    let st = null; try { st = fs.statSync(full); if (!st.isFile()) st = null; } catch (e) {}
    const file = path.basename(full);
    out.push({ id: "s:" + full, path: full, name: path.basename(file, path.extname(file)), file, folder: [], root: path.dirname(full), loose: true, missing: !st, size: st ? st.size : 0, mtime: st ? Math.round(st.mtimeMs) : 0 });
  }
  return out;
}
// o que foi solto do Explorador: arquivos de som, e os sons de dentro das pastas (com limite)
function fromDrop(paths, max) {
  const out = [], seen = new Set();
  const add = (f) => { const k = f.toLowerCase(); if (!seen.has(k) && out.length < max) { seen.add(k); out.push(f); } };
  for (const p of paths || []) {
    if (typeof p !== "string" || !path.isAbsolute(p)) continue;
    let st; try { st = fs.statSync(p); } catch (e) { continue; }
    if (st.isDirectory()) scan([p]).forEach((s) => add(s.path));
    else if (st.isFile() && EXT.has(path.extname(p).toLowerCase())) add(p);
  }
  return out;
}

// análise guardada: { [caminho]: { size, mtime, startMs, durMs, status } }  status: "trim" | "clean" | "check" | "error"
const AV = 2; // versão da análise (analyze.js devolve av)
function merge(list, cache) {
  const fresh = {};
  const pending = [];
  for (const s of list) {
    const c = cache[s.path];
    if (s.missing) { if (c) fresh[s.path] = c; continue; } // arquivo fora do lugar: guarda a análise para quando ele voltar
    if (c && c.size === s.size && c.mtime === s.mtime) {
      fresh[s.path] = c; Object.assign(s, { startMs: c.startMs, durMs: c.durMs, status: c.status, lvl: c.lvl });
      // análise antiga, sem o volume medido: o corte continua valendo e ele mede de novo, uma vez, em segundo plano
      // análise de uma versão antiga do corte: refaz uma vez em segundo plano (melhorou o corte de silêncio)
      if ((c.lvl == null || c.av !== AV) && c.status !== "error") pending.push(s.path);
    } else pending.push(s.path);
  }
  return { fresh, pending }; // o que não está mais na pasta sai da análise sozinho
}

module.exports = { scan, merge, loose, fromDrop, EXT };
