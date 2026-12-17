"use strict";
// Lê o settings.json do Preset Pilot (só leitura) e acha, no ForeverDeck, os mesmos favoritos e presets com tecla.
const KIND = { videoEffect: "e:v:", audioEffect: "e:a:", transition: "t:v:", audioTransition: "t:a:" };
function keyName(t) {
  if (!t || !t.key) return "";
  const k = t.key === "Space" ? "Espaço" : String(t.key).length === 1 ? String(t.key).toUpperCase() : String(t.key);
  return [t.ctrl && "Ctrl", t.alt && "Alt", t.shift && "Shift", t.meta && "Win", k].filter(Boolean).join("+");
}
function match(d, presets) {
  const items = d && Array.isArray(d.presets) ? d.presets : [];
  const norm = (x) => String(x || "").normalize("NFC").trim().toLowerCase();
  const byName = new Map(); for (const p of presets) { const k = norm(p.name); if (!byName.has(k)) byName.set(k, p.id); }
  const fav = [], keys = [], missing = [];
  for (const it of items) {
    if (!it || !(it.favorite || it.trigger)) continue;
    let id = null;
    if (it.kind === "preset") id = byName.get(norm(it.name)) || null;
    else if (KIND[it.kind]) id = KIND[it.kind] + it.name;
    if (!id) { missing.push(it.name); continue; }
    if (it.favorite) fav.push(id);
    if (it.trigger && it.kind === "preset") keys.push({ id, key: keyName(it.trigger), name: it.name });
  }
  // ordem dos atalhos: pela tecla antiga (1, 2, 3... depois Alt+1...), fica fácil de lembrar
  keys.sort((a, b) => (a.key.length - b.key.length) || a.key.localeCompare(b.key, "pt", { numeric: true }));
  return { fav, keys, missing, found: items.length };
}
module.exports = { match, keyName };
