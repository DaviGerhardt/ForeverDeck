"use strict";
// Lê (só lê) os atalhos do Premiere para avisar quando uma tecla escolhida no ForeverDeck já faz outra coisa lá.
const fs = require("fs");
const path = require("path");
const K = require("./keys");

// código da tecla no arquivo .kys -> nome do ForeverDeck
function keyName(vk) {
  vk = Number(vk);
  if (vk >= 0x80000000) { const c = String.fromCharCode(vk - 0x80000000).toUpperCase(); return /^[0-9A-Z]$/.test(c) ? c : ""; }
  if (vk === 1) return "Espaço";
  if (vk >= 7 && vk <= 18) return "F" + (vk - 6);
  return "";
}
function parse(text) {
  const out = [];
  const re = /<item\.\d+[^>]*>([\s\S]*?)<\/item\.\d+>/g; let m;
  while ((m = re.exec(text))) {
    const b = m[1], vk = /<virtualkey>(\d+)<\/virtualkey>/.exec(b), cmd = /<commandname>([^<]+)<\/commandname>/.exec(b);
    if (!vk || !cmd) continue;
    const key = keyName(vk[1]); if (!key) continue;
    const on = (n) => new RegExp("<modifier\\." + n + ">true<").test(b);
    const combo = K.normalize([on("ctrl") && "Ctrl", on("alt") && "Alt", on("shift") && "Shift", key].filter(Boolean).join("+"));
    if (combo) out.push({ combo, cmd: cmd[1] });
  }
  return out;
}
// o .kys mais recente da mesma versão/perfil onde estão os presets
function fileFor(presetFile) {
  if (!presetFile) return "";
  const dir = path.join(path.dirname(presetFile), "Win");
  try { return fs.readdirSync(dir).filter((f) => /\.kys$/i.test(f)).map((f) => path.join(dir, f)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || ""; } catch (e) { return ""; }
}
const NAMES = [
  [/^cmd\.multicam\.choose(nocut\.)?camera\.?(\d+)$/, (m) => "Câmera " + m[2] + " do multicam"],
  [/^cmd\.multicam\.toggle\.record$/, () => "gravar no multicam"],
  [/^cmd\.tools\./, () => "uma ferramenta (tecla de ferramenta)"],
  [/^cmd\.window\.modeindex\.(\d+)$/, (m) => "modo " + m[1] + " da janela"],
  [/^cmd\.window\.user\.workspace\.(\d+)$/, (m) => "espaço de trabalho " + (Number(m[1]) + 1)],
  [/^cmd\.transport\.play/, () => "um play"],
  [/^cmd\.sequence\.razorateditline$/, () => "Adicionar edição (o corte)"],
  [/^uif\.window\.(.+)$/, (m) => "abrir o painel " + m[1].replace(/\.\d+\.\d+$/, "")],
  [/^cmd\.edit\.undo$/, () => "Desfazer"],
  [/^cmd\.edit\.clear/, () => "Apagar"]
];
function pretty(cmd) { for (const [re, f] of NAMES) { const m = re.exec(cmd); if (m) return f(m); } return cmd; }
function conflicts(presetFile, combo) {
  const f = fileFor(presetFile); if (!f) return [];
  let t; try { t = fs.readFileSync(f, "utf8"); } catch (e) { return []; }
  const seen = new Set();
  return parse(t).filter((x) => x.combo === combo).map((x) => pretty(x.cmd)).filter((n) => !seen.has(n) && seen.add(n));
}
module.exports = { parse, conflicts, pretty, fileFor };
