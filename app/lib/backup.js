"use strict";
// Cópia automática das configurações do ForeverDeck.
// Uma cópia por dia (só quando algo mudou) em Documentos › ForeverDeck › Cópias automáticas, ou na pasta escolhida
// (Google Drive, OneDrive, pendrive...). Ficam as 60 mais recentes. Só os arquivos de cópia que o próprio app criou
// ("ForeverDeck AAAA-MM-DD.json") podem sair dessa pasta; nada mais é tocado. Sem áudio: só o que você configurou.
const fs = require("fs");
const path = require("path");

const RE = /^ForeverDeck (\d{4}-\d{2}-\d{2})( b)?\.json$/;
const KEEP = 60;
// tem algo de verdade para guardar? (configuração vazia de PC novo nunca vira cópia)
const has = (d) => !!d && !!(Object.keys(d.keys || {}).some((k) => d.keys[k] !== "busca" && d.keys[k] !== "repetir") || Object.keys(d.favorites || {}).length || Object.keys(d.items || {}).length || (d.sbins || []).length || (d.pbins || []).length || ((d.prefs || {}).soundFolders || []).length);

function list(dir) {
  try { return fs.readdirSync(dir).filter((f) => RE.test(f)).sort((a, b) => (a.replace(" b.json", ".json~") < b.replace(" b.json", ".json~") ? 1 : -1)).map((f) => path.join(dir, f)); } catch (e) { return []; }
}
function info(file) {
  try {
    const d = JSON.parse(fs.readFileSync(file, "utf8")); if (!d || d.foreverdeck !== 1) return null;
    return { file, at: d.at || "", keys: Object.keys(d.keys || {}).filter((k) => d.keys[k] !== "busca" && d.keys[k] !== "repetir").length, favs: Object.keys(d.favorites || {}).length, bins: (d.sbins || []).length + (d.pbins || []).length, has: has(d) };
  } catch (e) { return null; }
}
const today = (now) => { const t = now || new Date(); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

function create({ payload, prefs, def, now }) {
  let last = "", err = "", keepFile = "";
  const dir = () => { const p = prefs(); return p.backupDir && typeof p.backupDir === "string" ? p.backupDir : def; };
  const same = (a, b) => !!a && !!b && path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
  function save(force) {
    if (prefs().backupAuto === false && !force) return { ok: false };
    const out = payload();
    if (!has(out)) return { ok: false, error: "Nada para copiar ainda." };
    const body = JSON.stringify(Object.assign({}, out, { at: "" }));
    if (!force && body === last) return { ok: true, same: true };
    const d = dir(), day = today(now && now()), f0 = path.join(d, "ForeverDeck " + day + ".json");
    // a cópia achada no PC novo (e não restaurada) nunca é substituída: a de hoje vai com outro nome
    const file = same(keepFile, f0) ? path.join(d, "ForeverDeck " + day + " b.json") : f0;
    try {
      fs.mkdirSync(d, { recursive: true });
      fs.writeFileSync(file + ".tmp", JSON.stringify(out, null, 1)); fs.renameSync(file + ".tmp", file);
      last = body; err = "";
      for (const f of list(d).slice(KEEP)) { try { if (RE.test(path.basename(f)) && !same(f, keepFile)) fs.unlinkSync(f); } catch (e) {} }
      return { ok: true, file };
    } catch (e) { err = e.message; return { ok: false, error: "Não consegui salvar a cópia: " + e.message }; }
  }
  function state() {
    const L = list(dir()); let at = 0; try { if (L[0]) at = fs.statSync(L[0]).mtimeMs; } catch (e) {}
    return { dir: dir(), custom: !!prefs().backupDir, auto: prefs().backupAuto !== false, n: L.length, last: at, err };
  }
  // a cópia mais nova com algo de verdade (na pasta escolhida ou na padrão)
  function findOld() { for (const d of [dir(), def]) for (const f of list(d)) { const i = info(f); if (i && i.has) return i; } return null; }
  return { save, state, findOld, dir, has, reset: () => { last = ""; }, keep: (f) => { keepFile = f || ""; } };
}

module.exports = { create, list, info, has, RE };
