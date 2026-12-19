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

// ---- atalhos que a aplicação usa para abrir os painéis (padrão do Premiere) ----
const NEED = [
  { combo: "Shift+3", cmd: "uif.window.Timelines", name: "Timeline" },
  { combo: "Shift+5", cmd: "uif.window.Effect Controls", name: "Effect Controls" },
  { combo: "Shift+7", cmd: "uif.window.Effects", name: "Effects" }
];
// o arquivo de atalhos que o Premiere está usando: ele anota o nome nas preferências do perfil
function activeFile(presetFile) {
  if (!presetFile) return { file: "", name: "", none: true };
  const dir = path.dirname(presetFile);
  let name = "";
  try { const t = fs.readFileSync(path.join(dir, "Adobe Premiere Pro Prefs"), "utf8"); const m = /<FE\.Prefs\.Shortcuts\.Filename>([^<]*)</.exec(t); if (m) name = m[1].trim(); } catch (e) {}
  if (name) { const f = path.join(dir, "Win", name); return { file: fs.existsSync(f) ? f : "", name, prefs: path.join(dir, "Adobe Premiere Pro Prefs") }; }
  return { file: fileFor(presetFile), name: "", prefs: path.join(dir, "Adobe Premiere Pro Prefs") };
}
// só os atalhos globais (os que valem com qualquer painel em foco)
function globalItems(text) {
  const m = /<context\.global[^>]*>([\s\S]*?)<\/context\.global>/.exec(text);
  return parse(m ? m[1] : "");
}
// confere Shift+3, Shift+5 e Shift+7. known=false quando não dá para saber (então não bloqueia nada).
function panelCheck(presetFile) {
  const a = activeFile(presetFile);
  const base = { file: a.file, prefs: a.prefs, set: a.name };
  if (!a.file) {
    // sem arquivo próprio: o Premiere usa um conjunto embutido; o "Adobe Premiere Pro Default" já tem os três
    const def = !a.none && (!a.name || /premiere pro default/i.test(a.name));
    return Object.assign(base, { known: def, ok: def, rows: NEED.map((n) => ({ combo: n.combo, name: n.name, ok: def, why: def ? "" : "não consegui conferir este conjunto de atalhos" })) });
  }
  let t; try { t = fs.readFileSync(a.file, "utf8"); } catch (e) { return Object.assign(base, { known: false, ok: false, rows: [] }); }
  const items = globalItems(t);
  const rows = NEED.map((n) => {
    if (items.some((x) => x.combo === n.combo && x.cmd === n.cmd)) return { combo: n.combo, name: n.name, ok: true, why: "" };
    const other = items.filter((x) => x.combo === n.combo).map((x) => pretty(x.cmd))[0];
    const now = items.filter((x) => x.cmd === n.cmd).map((x) => x.combo)[0];
    const why = other ? n.combo + " hoje faz outra coisa: " + other : now ? "o " + n.name + " está no " + now : "o " + n.name + " está sem atalho";
    return { combo: n.combo, name: n.name, ok: false, why };
  });
  return Object.assign(base, { known: true, ok: rows.every((r) => r.ok), rows });
}
// Ctrl+Z é Desfazer e Ctrl+Shift+Z é Refazer no conjunto de atalhos ativo? (só lê)
// Sem certeza = false: aí o ForeverDeck não manda Ctrl+Z/Ctrl+Shift+Z extras, para nunca fazer outra coisa no lugar.
function undoCheck(presetFile) {
  const a = activeFile(presetFile);
  if (!a.file) { const def = !a.none && (!a.name || /premiere pro default/i.test(a.name)); return { undo: def, redo: def }; }
  let t; try { t = fs.readFileSync(a.file, "utf8"); } catch (e) { return { undo: false, redo: false }; }
  const items = globalItems(t), is = (combo, cmd) => items.some((x) => x.combo === K.normalize(combo) && x.cmd === cmd) && !items.some((x) => x.combo === K.normalize(combo) && x.cmd !== cmd);
  return { undo: is("Ctrl+Z", "cmd.edit.undo"), redo: is("Ctrl+Shift+Z", "cmd.edit.redo") };
}
module.exports = { parse, conflicts, pretty, fileFor, panelCheck, activeFile, undoCheck, NEED };
