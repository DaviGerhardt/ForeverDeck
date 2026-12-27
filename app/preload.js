"use strict";
const { contextBridge, ipcRenderer, webUtils } = require("electron");
contextBridge.exposeInMainWorld("fd", {
  state: () => ipcRenderer.invoke("state"),
  onState: (cb) => ipcRenderer.on("state", (e, s) => cb(s)),
  set: (what, a, b) => ipcRenderer.invoke("set", what, a, b),
  run: (id, opts) => ipcRenderer.invoke("run", id, opts),
  pickSounds: () => ipcRenderer.invoke("pickSounds"),
  pmKeysCheck: () => ipcRenderer.invoke("pmKeysCheck"),
  pickFolder: () => ipcRenderer.invoke("pickFolder"),
  pickPresets: () => ipcRenderer.invoke("pickPresets"),
  restoreBackup: () => ipcRenderer.invoke("restoreBackup"),
  presetBackupDir: () => ipcRenderer.invoke("presetBackupDir"),
  update: (what) => ipcRenderer.invoke("update", what),
  importFolder: (target) => ipcRenderer.invoke("importFolder", target || null),
  ppImport: () => ipcRenderer.invoke("pp:import"),
  ppNo: () => ipcRenderer.invoke("pp:no"),
  configExport: () => ipcRenderer.invoke("config:export"),
  configImport: () => ipcRenderer.invoke("config:import"),
  backup: (what) => ipcRenderer.invoke("backup", what),
  diagMake: () => ipcRenderer.invoke("diag:make"),
  reveal: (p) => ipcRenderer.invoke("reveal", p),
  reload: () => ipcRenderer.invoke("reload"),
  // arquivos soltos do Explorador: só o caminho, para o app guardar o atalho do som
  looseAdd: (files) => ipcRenderer.invoke("looseAdd", Array.from(files || []).map((f) => { try { return (webUtils && webUtils.getPathForFile ? webUtils.getPathForFile(f) : f.path) || ""; } catch (e) { return ""; } }).filter(Boolean)),
  drag: (file, more) => ipcRenderer.send("drag", file, more || []),
  dragPrep: (file) => ipcRenderer.send("dragprep", file),
  pghost: (what, name, x, y) => ipcRenderer.send("pghost", what, name, x, y),
  pdrop: (id, x, y) => ipcRenderer.invoke("pdrop", id, x, y),
  win: (what) => ipcRenderer.send("win", what),
  paletteRun: (id, opts) => ipcRenderer.invoke("palette:run", id, opts),
  paletteClose: () => ipcRenderer.send("palette:close"),
  onPalette: (cb) => { ipcRenderer.on("palette:show", () => cb("show")); ipcRenderer.on("palette:hide", () => cb("hide")); },
  // janela de análise dos sons
  onAnalyze: (cb) => ipcRenderer.on("analyze", (e, job) => cb(job)),
  readFile: async (f) => { const b = await ipcRenderer.invoke("fs:read", f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); },
  analyzed: (r) => ipcRenderer.send("analyzed", r)
});
