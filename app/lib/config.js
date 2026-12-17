"use strict";
// Configurações e dados do usuário em %APPDATA%\ForeverDeck (tudo pequeno: nada de cópia de áudio).
const fs = require("fs");
const path = require("path");

const DEFAULTS = {
  prefs: {
    startWithWindows: false, startHidden: true, autoUpdate: true,
    target: "cut",            // cut = clipe que começa na agulha | sel = selecionado | mouse = sob o mouse
    videoTrack: "auto",       // "auto" = a de cima que tiver clipe | "1".."n"
    audioTrack: 2, volumeDb: -6, trimSilence: true,
    soundFolders: [],
    presetFile: "",           // escolhido à mão (vazio = automático)
    applyMethod: "dblclick",  // dblclick | drag-ec
    searchClick: { x: 60, y: 34 }, // onde fica a busca do painel Effects, a partir do canto do painel (px a 100%)
    globalPalette: false,     // atalho global só para testes (o normal é o atalho do Premiere)
    keepShots: false
  },
  favorites: {},              // id -> ordem
  hidden: {},                 // id -> true
  uses: {},                   // id -> { n, last }
  learned: {},                // prefixo -> { id: n }
  slots: {},                  // "1".."20" -> id do item
  items: {},                  // id -> { sounds:[{path, volumeDb}], target, track }
  soundMeta: {},              // caminho -> { noTrim:true, volumeDb }
  analysis: {},               // caminho -> { size, mtime, startMs, durMs, status }
  last: null,                 // último item aplicado (para "repetir")
  presetFound: "",            // onde a busca funda achou os presets (para não varrer de novo)
  presetSearchedAt: 0
};

function create(dir) {
  const file = path.join(dir, "config.json");
  let data;
  try { data = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { data = {}; }
  for (const k of Object.keys(DEFAULTS)) {
    if (data[k] === undefined) data[k] = JSON.parse(JSON.stringify(DEFAULTS[k]));
    else if (k === "prefs") data.prefs = Object.assign(JSON.parse(JSON.stringify(DEFAULTS.prefs)), data.prefs);
  }
  let timer = null;
  function save(now) {
    clearTimeout(timer);
    const write = () => { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + ".tmp", JSON.stringify(data)); fs.renameSync(file + ".tmp", file); } catch (e) {} };
    if (now) write(); else timer = setTimeout(write, 400);
  }
  return { data, save, file };
}

module.exports = { create, DEFAULTS };
