"use strict";
// Configurações e dados do usuário em %APPDATA%\ForeverDeck (tudo pequeno: nada de cópia de áudio).
const fs = require("fs");
const path = require("path");
const K = require("./keys");

const DEFAULTS = {
  prefs: {
    startWithWindows: false, minToTray: true, autoUpdate: true,
    target: "auto",           // auto = selecionado na agulha > começa no corte > embaixo da agulha | mouse = sob o mouse
    audioTrack: "auto",       // auto = abaixo de todo áudio que não é SFX | "1".."n" = a partir dessa faixa
    volumeDb: -6, trimSilence: true,
    playVolume: 1,            // volume de reprodução: só o que você ouve no app (0..1), nunca muda o som no Premiere
    calmPreview: true,        // prévia sem susto: abaixa só na prévia os sons muito altos
    soundFolders: [],
    looseSounds: [],          // sons arrastados do Explorador para pastas do ForeverDeck: só o caminho, sem cópia
    presetFile: "",           // escolhido à mão (vazio = automático)
    // aprendidos sozinhos (não aparecem na tela):
    applyMethod: "drag-ec",   // só arrastar para o Effect Controls (duplo clique abre o "Preset Properties": nunca)
    searchClick: { x: 60, y: 58 },
    layout: null,             // onde ficam Effects e Effect Controls (guardado; procura de novo se o layout mudar) // onde fica a busca do painel Effects (achado e guardado sozinho)
    keepShots: false,
    skipVersion: "",          // versão que a pessoa mandou pular
    keysPaused: false,        // "Pausar atalhos" na bandeja
    onboarded: false,         // já viu os primeiros passos
    seenVersion: "",          // última versão cujas novidades a pessoa já viu
    pmSkip: [],               // pastas do Premiere que a pessoa desfez no ForeverDeck (não oferece de novo)
    backupAuto: true,         // cópia automática das configurações (uma por dia, só quando algo mudou)
    backupDir: ""             // pasta das cópias (vazio = Documentos › ForeverDeck › Cópias automáticas)
  },
  favorites: {},              // id -> ordem
  hidden: {},                 // id -> true
  uses: {},                   // id -> { n, last }
  learned: {},                // prefixo -> { id: n }
  slots: {},                  // (antigo) "1".."20" -> id do item; virou "keys"
  keys: null,                 // tecla ("2", "Alt+1", "Shift+Espaço") -> id do item, "busca" ou "repetir"
  items: {},                  // id -> { sounds:[{path, volumeDb}], target, track }
  soundMeta: {},              // caminho -> { noTrim:true, volumeDb }
  sbins: [],                  // pastas do ForeverDeck na aba Sons: [{ id, name, paths }]. Só agrupam: nunca mexem no disco
  pbins: null,                // pastas de presets na Biblioteca: [{ id, name, parent, ids }]. Só agrupam: nada muda no Premiere
  analysis: {},               // caminho -> { size, mtime, startMs, durMs, status }
  last: null,                 // último item aplicado (para "repetir")
  presetFound: "",            // onde a busca funda achou os presets (para não varrer de novo)
  presetSearchedAt: 0,
  ppImported: 0,              // quando os favoritos do Preset Pilot foram trazidos
  ppDeclined: 0,              // a pessoa disse "Agora não" para trazer as teclas do Preset Pilot
  dashBounds: null            // onde a janela estava (abre no mesmo lugar e tamanho)
};

function create(dir) {
  const file = path.join(dir, "config.json");
  const fresh = !fs.existsSync(file); // PC novo ou app reinstalado do zero
  let data;
  try { data = JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) {
    data = {};
    // arquivo estragado: guarda uma cópia dele antes de começar do zero (nada se perde de vez)
    try { if (fs.existsSync(file) && fs.statSync(file).size > 0) fs.copyFileSync(file, path.join(dir, "config-estragada-" + Date.now() + ".json")); } catch (e2) {}
  }
  for (const k of Object.keys(DEFAULTS)) {
    if (data[k] === undefined) data[k] = JSON.parse(JSON.stringify(DEFAULTS[k]));
    else if (k === "prefs") { data.prefs = Object.assign(JSON.parse(JSON.stringify(DEFAULTS.prefs)), data.prefs); delete data.prefs.startHidden; if (data.prefs.applyMethod !== "drag-ec") data.prefs.applyMethod = "drag-ec"; }
  }
  // versões antigas: "começa na agulha" e "selecionado" viraram o automático; a A2 fixa (padrão antigo) também
  const P = data.prefs;
  if (P.target === "cut" || P.target === "sel") P.target = "auto";
  if (P.audioTrack === 2 && !P.audioTrackSet) P.audioTrack = "auto";
  delete P.videoTrack; delete P.globalPalette;
  for (const id of Object.keys(data.items || {})) if (data.items[id]) delete data.items[id].target;
  // teclas: antes eram os ForeverDeck 01..20 ligados no Premiere; agora a tecla fica no próprio app.
  // Quem veio do Preset Pilot já ganha a tecla que usava; a busca ganha Shift+Espaço.
  if (!data.keys || typeof data.keys !== "object") {
    data.keys = {};
    for (const n of Object.keys(data.slots || {})) {
      const id = data.slots[n], it = data.items && data.items[id], k = it && K.normalize(it.oldKey);
      if (id && k && !data.keys[k]) data.keys[k] = id;
    }
    if (!Object.values(data.keys).includes("busca") && !data.keys["Shift+Espaço"]) data.keys["Shift+Espaço"] = "busca";
  }
  // as antigas "seções dos favoritos" viram pastas de presets (uma vez só; o nome da seção fica guardado no item)
  if (!Array.isArray(data.pbins)) {
    const by = new Map();
    for (const id of Object.keys(data.items || {})) { const k = data.items[id] && data.items[id].section; if (typeof k === "string" && k.trim()) { const n = k.trim().slice(0, 40); if (!by.has(n)) by.set(n, []); by.get(n).push(id); } }
    data.pbins = Array.from(by.keys()).sort().map((n, i) => ({ id: "f" + (i + 1), name: n, parent: null, ids: by.get(n) }));
  }
  let timer = null;
  function save(now) {
    clearTimeout(timer);
    const write = () => { try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + ".tmp", JSON.stringify(data)); fs.renameSync(file + ".tmp", file); } catch (e) {} };
    if (now) write(); else timer = setTimeout(write, 400);
  }
  return { data, save, file, fresh };
}

module.exports = { create, DEFAULTS };
