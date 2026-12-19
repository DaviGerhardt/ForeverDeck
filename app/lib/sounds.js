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

// análise guardada: { [caminho]: { size, mtime, startMs, durMs, status } }  status: "trim" | "clean" | "check" | "error"
const AV = 2; // versão da análise (analyze.js devolve av)
function merge(list, cache) {
  const fresh = {};
  const pending = [];
  for (const s of list) {
    const c = cache[s.path];
    if (c && c.size === s.size && c.mtime === s.mtime) {
      fresh[s.path] = c; Object.assign(s, { startMs: c.startMs, durMs: c.durMs, status: c.status, lvl: c.lvl });
      // análise antiga, sem o volume medido: o corte continua valendo e ele mede de novo, uma vez, em segundo plano
      // análise de uma versão antiga do corte: refaz uma vez em segundo plano (melhorou o corte de silêncio)
      if ((c.lvl == null || c.av !== AV) && c.status !== "error") pending.push(s.path);
    } else pending.push(s.path);
  }
  return { fresh, pending }; // o que não está mais na pasta sai da análise sozinho
}

module.exports = { scan, merge, EXT };
