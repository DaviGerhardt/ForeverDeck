"use strict";
// Configurações e dados do usuário em %APPDATA%\ForeverDeck (tudo pequeno: nada de cópia de áudio).
const fs = require("fs");
const path = require("path");

const DEFAULTS = {
  prefs: {
    startWithWindows: false, startHidden: true, autoUpdate: true,
    target: "auto",           // auto = selecionado na agulha > começa no corte > embaixo da agulha | mouse = sob o mouse
    audioTrack: "auto",       // auto = abaixo de todo áudio que não é SFX | "1".."n" = a partir dessa faixa
    volumeDb: -6, trimSilence: true,
    soundFolders: [],
    presetFile: "",           // escolhido à mão (vazio = automático)
    // aprendidos sozinhos (não aparecem na tela):
    applyMethod: "dblclick",  // dblclick | drag-ec: troca sozinho se o duplo clique não funcionar no Premiere da pessoa
    searchClick: { x: 60, y: 34 }, // onde fica a busca do painel Effects (achado e guardado sozinho)
    keepShots: false,
    skipVersion: ""           // versão que a pessoa mandou pular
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
  presetSearchedAt: 0,
  ppImported: 0               // quando os favoritos do Preset Pilot foram trazidos
};

function create(dir) {
  const file = path.join(dir, "config.json");
  let data;
  try { data = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { data = {}; }
  for (const k of Object.keys(DEFAULTS)) {
    if (data[k] === undefined) data[k] = JSON.parse(JSON.stringify(DEFAULTS[k]));
    else if (k === "prefs") data.prefs = Object.assign(JSON.parse(JSON.stringify(DEFAULTS.prefs)), data.prefs);
  }
  // versões antigas: "começa na agulha" e "selecionado" viraram o automático; a A2 fixa (padrão antigo) também
  const P = data.prefs;
  if (P.target === "cut" || P.target === "sel") P.target = "auto";
  if (P.audioTrack === 2 && !P.audioTrackSet) P.audioTrack = "auto";
  delete P.videoTrack; delete P.globalPalette;
  for (const id of Object.keys(data.items || {})) if (data.items[id]) delete data.items[id].target;
  let timer = null;
  function save(now) {
    clearTimeout(timer);
    const write = () => { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + ".tmp", JSON.stringify(data)); fs.renameSync(file + ".tmp", file); } catch (e) {} };
    if (now) write(); else timer = setTimeout(write, 400);
  }
  return { data, save, file };
}

module.exports = { create, DEFAULTS };
