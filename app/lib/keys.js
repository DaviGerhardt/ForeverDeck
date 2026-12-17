"use strict";
// Teclas dos presets: nome que a pessoa lê ("Alt+2", "Shift+Espaço") <-> código do Windows que o ajudante vigia.
const CTRL = 1, ALT = 2, SHIFT = 4;

function vkOf(k) {
  if (/^[0-9]$/.test(k)) return 0x30 + Number(k);
  if (/^[A-Z]$/.test(k)) return k.charCodeAt(0);
  let m = /^F([1-9]|1[0-9]|2[0-4])$/.exec(k); if (m) return 0x6f + Number(m[1]);
  m = /^Num ([0-9])$/.exec(k); if (m) return 0x60 + Number(m[1]);
  if (k === "Espaço") return 0x20;
  return 0;
}
function keyOf(vk) {
  if (vk >= 0x30 && vk <= 0x39) return String(vk - 0x30);
  if (vk >= 0x41 && vk <= 0x5a) return String.fromCharCode(vk);
  if (vk >= 0x70 && vk <= 0x87) return "F" + (vk - 0x6f);
  if (vk >= 0x60 && vk <= 0x69) return "Num " + (vk - 0x60);
  if (vk === 0x20) return "Espaço";
  return "";
}
// "alt + 2", "Shift+Space", "ctrl+shift+k" -> "Alt+2", "Shift+Espaço", "Ctrl+Shift+K" (vazio se não der)
function normalize(s) {
  const parts = String(s || "").split("+").map((x) => x.trim()).filter(Boolean);
  if (!parts.length) return "";
  let mods = 0, key = "";
  for (const p of parts) {
    const l = p.toLowerCase();
    if (l === "ctrl" || l === "control") mods |= CTRL;
    else if (l === "alt") mods |= ALT;
    else if (l === "shift") mods |= SHIFT;
    else if (key) return "";
    else key = l === "space" || l === "espaço" || l === "espaco" ? "Espaço" : /^num ?[0-9]$/.test(l) ? "Num " + l.slice(-1) : /^f[0-9]+$/.test(l) ? l.toUpperCase() : p.length === 1 ? p.toUpperCase() : "";
  }
  if (!key || !vkOf(key)) return "";
  return name(mods, key);
}
function name(mods, key) { return [mods & CTRL && "Ctrl", mods & ALT && "Alt", mods & SHIFT && "Shift", key].filter(Boolean).join("+"); }
function toVk(combo) {
  const n = normalize(combo); if (!n) return null;
  const parts = n.split("+"), key = parts.pop();
  let mods = 0; for (const p of parts) mods |= p === "Ctrl" ? CTRL : p === "Alt" ? ALT : SHIFT;
  return [vkOf(key), mods];
}
function fromVk(vk, mods) { const k = keyOf(vk); return k ? name(mods || 0, k) : ""; }

module.exports = { normalize, toVk, fromVk, CTRL, ALT, SHIFT };
