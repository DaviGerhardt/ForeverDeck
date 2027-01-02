"use strict";
// ForeverDeck - by revmpt
// App da bandeja: lê os presets e os sons, mostra a dashboard e a busca, e conversa com o painel do Premiere.
const { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu, nativeImage, screen } = require("electron");
const path = require("path");
const fs = require("fs");
const presets = require("./lib/presets");
const sounds = require("./lib/sounds");
const Config = require("./lib/config");
const { Bridge } = require("./lib/bridge");
const { Helper } = require("./lib/helper");
const { Applier } = require("./lib/apply");
const { Updater, newer } = require("./lib/updater");
const K = require("./lib/keys");
const kys = require("./lib/kys");
const { friendly } = require("./lib/friendly");

app.setName("ForeverDeck");
app.setAppUserModelId("com.revmpt.foreverdeck");
const DATA = path.join(app.getPath("appData"), "ForeverDeck");
app.setPath("userData", DATA);
app.setPath("sessionData", path.join(DATA, "sessao"));
// leve: sem cache de navegador crescendo com o tempo
app.commandLine.appendSwitch("disable-http-cache");
app.commandLine.appendSwitch("disk-cache-size", "1");
// memória: sem processo de reserva, sem cache de páginas, rede dentro do processo principal, sem recursos de navegador que não usamos
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion,SpareRendererForSitePerProcess,BackForwardCache,MediaRouter,DialMediaRouteProvider,AutofillServerCommunication,OptimizationHints,Translate,InterestFeedContentSuggestions,HardwareMediaKeyHandling");
app.commandLine.appendSwitch("enable-features", "NetworkServiceInProcess");
app.commandLine.appendSwitch("disable-site-isolation-trials");

if (!app.requestSingleInstanceLock()) { app.quit(); }

const ICON = path.join(__dirname, "build", "icon.ico");
const ICON_PNG = path.join(__dirname, "build", "icon.png");
const HELPER = app.isPackaged ? path.join(process.resourcesPath, "helper", "ForeverDeck Helper.exe") : path.join(__dirname, "..", "out", "helper", "ForeverDeck Helper.exe");

const config = Config.create(DATA);
const C = config.data;
const bridge = new Bridge();
const helper = new Helper(HELPER);
let applier = null;
const updater = new Updater({ config, isPremiereOpen: async () => { try { return !!(await helper.cmd("premiere")).found; } catch (e) { return true; } } });
updater.on("state", (st) => { push(); if (st.status === "ready" && tray) try { tray.displayBalloon({ title: "ForeverDeck", content: "Versão " + st.version + " disponível. Abra o ForeverDeck e clique em Atualizar agora quando quiser." }); } catch (e) {} });
ipcMain.handle("update", async (e, what) => {
  if (what === "check") { await updater.check(true); return updater.state; }
  if (what === "install") return updater.installNow();
  if (what === "skip") { updater.skip(); return updater.state; }
  return updater.state;
});
// instaladores de atualização que ficaram na pasta temporária
try { const tmp = require("os").tmpdir(); for (const f of fs.readdirSync(tmp)) if (/^ForeverDeck-Setup-v[\d.]+\.exe$/.test(f)) try { fs.unlinkSync(path.join(tmp, f)); } catch (e) {} } catch (e) {}
let tray = null, dash = null, palette = null, analyzer = null, paletteIdle = null;
let lib = { presets: [], folders: [], file: "", error: "" };
let sfx = [];
let lastLog = [];

// ---------- biblioteca ----------
// Efeitos e transições instalados no Premiere (nativos e de terceiros), lidos pelo painel ao conectar.
// Só na memória: sem o painel conectado não dá para aplicar mesmo; aí a busca mostra os que estão nos presets.
let fxLib = null;
function effectList() {
  const out = [], seen = new Set();
  const add = (t, kind, name) => { const id = t + ":" + kind + ":" + name; if (seen.has(id)) return; seen.add(id); out.push({ id, t: t === "e" ? "efeito" : "transicao", kind, name }); };
  if (fxLib) {
    for (const n of fxLib.videoEffects || []) add("e", "v", n);
    for (const n of fxLib.audioEffects || []) add("e", "a", n);
    for (const n of fxLib.videoTransitions || []) add("t", "v", n);
    for (const n of fxLib.audioTransitions || []) add("t", "a", n);
  } else for (const p of lib.presets) for (const e of p.effects) if (!/^(Motion|Movimento|Text|Texto|Opacity|Opacidade|Volume)$/i.test(e.name)) add("e", p.audio ? "a" : "v", e.name);
  return out;
}
async function loadFx() {
  try { const r = await bridge.call("fd_fxList", [], 20000); if (r && r.ok && (r.videoEffects || []).length) { fxLib = r; push(); } } catch (e) {}
}
// Qual arquivo de presets usar: o escolhido à mão; senão o do Premiere mais novo nas pastas Documentos
// (inclusive OneDrive); senão onde uma busca anterior achou; senão varre a pasta do usuário uma vez.
function presetSource(force) {
  const ok = (f) => { try { return !!f && fs.statSync(f).isFile(); } catch (e) { return false; } };
  if (ok(C.prefs.presetFile)) return { file: C.prefs.presetFile, version: "", how: "manual" };
  let docs = []; try { docs = [app.getPath("documents")]; } catch (e) {}
  const found = presets.findPresetFiles(docs);
  if (found.length) return Object.assign({ how: "auto", others: found.length - 1 }, found[0]);
  if (ok(C.presetFound)) return { file: C.presetFound, version: "", how: "auto" };
  // a varredura funda roda no máximo uma vez por dia (ou ao clicar em "Ler de novo")
  if (!force && Date.now() - (C.presetSearchedAt || 0) < 864e5) return null;
  const deep = presets.deepSearch(require("os").homedir());
  C.presetSearchedAt = Date.now();
  if (deep.length) C.presetFound = deep[0].file;
  config.save();
  if (deep.length) return Object.assign({ how: "auto" }, deep[0]);
  return null;
}
// atalhos do Premiere que a aplicação usa (Shift+3/5/7): confere lendo o arquivo de atalhos ativo, e de novo quando ele muda
let pmKeys = { known: false, ok: false, rows: [] }, pmKeysWatch = [];
function checkPmKeys() {
  try { pmKeys = kys.panelCheck(lib.file); } catch (e) { pmKeys = { known: false, ok: false, rows: [] }; }
  const want = [pmKeys.file, pmKeys.prefs].filter(Boolean);
  if (want.join("|") !== pmKeysWatch.join("|")) {
    for (const f of pmKeysWatch) fs.unwatchFile(f);
    pmKeysWatch = want;
    for (const f of want) fs.watchFile(f, { interval: 2000 }, () => { checkPmKeys(); push(); });
  }
  return pmKeys;
}
function watchPresets(file) {
  if (loadPresets.watching === file) return;
  if (loadPresets.watching) fs.unwatchFile(loadPresets.watching);
  loadPresets.watching = file;
  if (file) fs.watchFile(file, { interval: 3000 }, () => { loadPresets(); push(); });
  checkPmKeys();
}
// Rede de segurança: guarda as últimas versões do arquivo de presets (compactadas, ~300 KB cada, no máximo 10)
// e avisa se algum preset sumir de uma leitura para a outra.
const BACKUP = path.join(DATA, "backup-presets");
function backupPresets(file) {
  try {
    const raw = fs.readFileSync(file);
    const hash = require("crypto").createHash("sha1").update(raw).digest("hex").slice(0, 12);
    fs.mkdirSync(BACKUP, { recursive: true });
    const list = fs.readdirSync(BACKUP).filter((f) => f.endsWith(".prfpset.gz")).sort();
    if (list.some((f) => f.includes(hash))) return;
    const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 19);
    fs.writeFileSync(path.join(BACKUP, stamp + "_" + hash + ".prfpset.gz"), require("zlib").gzipSync(raw));
    list.push("novo");
    while (list.length > 10) { const old = list.shift(); try { fs.unlinkSync(path.join(BACKUP, old)); } catch (e) {} }
  } catch (e) {}
}
function latestBackup(skipNewest) {
  try { const l = fs.readdirSync(BACKUP).filter((f) => f.endsWith(".prfpset.gz")).sort(); return l.length ? path.join(BACKUP, l[l.length - 1 - (skipNewest && l.length > 1 ? 1 : 0)]) : ""; } catch (e) { return ""; }
}
function checkMissing(prev, now) {
  if (!prev || prev.file !== now.file || !prev.presets.length || now.error) return;
  const ids = new Set(now.presets.map((p) => p.id));
  const gone = prev.presets.filter((p) => !ids.has(p.id));
  if (!gone.length) return;
  const names = gone.slice(0, 5).map((p) => p.name).join(", ") + (gone.length > 5 ? " e mais " + (gone.length - 5) : "");
  const m = (gone.length === 1 ? "Um preset sumiu do Premiere: " : gone.length + " presets sumiram do Premiere: ") + names + ". Se não foi você, recupere em Configurações › Presets › Recuperar backup.";
  missingAlert = { at: Date.now(), names: gone.map((p) => p.name) };
  note({ ok: false, at: Date.now(), msg: m });
  if (tray) try { tray.displayBalloon({ title: "ForeverDeck", content: m, iconType: "warning" }); } catch (x) {}
}
let missingAlert = null;
function loadPresets(force) {
  const prev = lib;
  const src = presetSource(force);
  if (!src) {
    lib = { presets: [], folders: [], file: "", how: "", error: "Não achei os presets do Premiere neste PC. Salve um preset no Premiere (botão direito num efeito › Salvar predefinição) ou escolha o arquivo à mão em Configurações." };
    watchPresets(""); return;
  }
  const version = src.version && /\d/.test(src.version) ? src.version : (src.file.match(/Premiere Pro[^\\/]*[\\/]([\d.]+)/i) || [])[1] || "";
  try { const r = presets.load(src.file); lib = { presets: r.presets, folders: r.folders, file: src.file, version, how: src.how, error: "", at: Date.now() }; }
  catch (e) { lib = { presets: [], folders: [], file: src.file, version, how: src.how, error: "Não consegui ler os presets: " + e.message }; }
  checkMissing(prev, lib);
  if (!lib.error) backupPresets(src.file);
  watchPresets(src.file);
}
function loadSounds() {
  sfx = sounds.scan(C.prefs.soundFolders);
  // sons soltos do Explorador: valem enquanto estiverem em alguma pasta do ForeverDeck
  const inBins = new Set(); for (const b of C.sbins || []) for (const p of b.paths) inBins.add(p);
  sfx = sfx.concat(sounds.loose((C.prefs.looseSounds || []).filter((p) => inBins.has(p)), sfx));
  const { fresh, pending } = sounds.merge(sfx, C.analysis);
  C.analysis = fresh;
  for (const s of sfx) { const a = C.analysis[s.path]; if (a) { const { size, mtime, ...r } = a; Object.assign(s, r); } }
  config.save();
  if (pending.length) analyze(pending);
  watchSounds();
}
// ao voltar para o app: um som solto sumiu ou voltou para o lugar? Atualiza o aviso
async function checkLoose() {
  const L = sfx.filter((s) => s.loose); if (!L.length) return;
  const r = await Promise.all(L.map((s) => fs.promises.stat(s.path).then((x) => !x.isFile(), () => true)));
  if (L.some((s, i) => !!s.missing !== r[i])) { loadSounds(); push(); }
}
// Som novo (ou apagado/renomeado) nas pastas de sons aparece sozinho em alguns segundos; só o novo é analisado.
let soundWatch = { key: "", list: [], timer: null };
function watchSounds() {
  const key = C.prefs.soundFolders.join("|");
  if (soundWatch.key === key) return;
  for (const w of soundWatch.list) try { w.close(); } catch (e) {}
  soundWatch.list = []; soundWatch.key = key;
  for (const f of C.prefs.soundFolders) {
    try {
      const w = fs.watch(f, { recursive: true }, (ev, name) => {
        if (name && !/\.(wav|mp3|aif|aiff|m4a|aac|flac|ogg)$/i.test(name) && /\.[a-z0-9]{1,5}$/i.test(name)) return; // outro tipo de arquivo
        clearTimeout(soundWatch.timer);
        soundWatch.timer = setTimeout(() => { loadSounds(); push(); }, 1500);
      });
      w.on("error", () => {});
      soundWatch.list.push(w);
    } catch (e) {}
  }
}
function analyze(files) {
  if (analyzer) { analyzer.queue = (analyzer.queue || []).concat(files); return; }
  analyzer = new BrowserWindow({ show: false, webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: false, backgroundThrottling: false } });
  analyzer.queue = files.slice();
  analyzer.loadFile(path.join(__dirname, "renderer", "analyze.html"));
  analyzer.webContents.once("did-finish-load", nextBatch);
}
function nextBatch() {
  if (!analyzer) return;
  const batch = analyzer.queue.splice(0, 40);
  if (!batch.length) { const w = analyzer; analyzer = null; w.destroy(); push(); return; }
  analyzer.webContents.send("analyze", { files: batch });
}
function knownSound(f) { return sfx.some((s) => s.path === f) || Object.values(C.items).some((it) => (it.sounds || []).some((s) => s.path === f)); }
ipcMain.handle("fs:read", (e, f) => { if (!knownSound(f)) throw new Error("arquivo fora das pastas de sons"); return fs.readFileSync(f); });
// Solto do Explorador: guarda só o caminho de cada som (nada é copiado nem movido) e devolve os caminhos para a pasta
ipcMain.handle("looseAdd", (e, paths) => {
  if (!Array.isArray(paths)) return { paths: [] };
  const found = sounds.fromDrop(paths.slice(0, 2000), 2000), known = new Map(sfx.map((s) => [s.path.toLowerCase(), s.path]));
  const L = C.prefs.looseSounds = Array.isArray(C.prefs.looseSounds) ? C.prefs.looseSounds : [];
  const old = new Map(L.map((p) => [p.toLowerCase(), p])), out = [];
  for (const f of found) {
    const k = f.toLowerCase(), have = known.get(k) || old.get(k);
    if (!have) { L.push(f); old.set(k, f); }
    out.push(have || f);
  }
  config.save();
  return { paths: out };
});
ipcMain.on("analyzed", (e, results) => {
  for (const f of Object.keys(results)) {
    let st; try { st = fs.statSync(f); } catch (x) { continue; }
    C.analysis[f] = Object.assign({ size: st.size, mtime: Math.round(st.mtimeMs) }, results[f]);
    const s = sfx.find((x) => x.path === f); if (s) Object.assign(s, results[f]);
  }
  config.save(); push(); nextBatch();
});

// ---------- estado para as janelas ----------
// novidades das versões que a pessoa ainda não viu (uma vez só por versão)
let NEWS = {}; try { NEWS = JSON.parse(fs.readFileSync(path.join(__dirname, "news.json"), "utf8")); } catch (e) {}
function newsFor() {
  const seen = C.prefs.seenVersion, cur = app.getVersion();
  if (!seen || !newer(cur, seen)) return [];
  return Object.keys(NEWS).filter((v) => newer(v, seen) && !newer(v, cur)).sort((a, b) => (newer(a, b) ? -1 : 1)).map((v) => ({ v, items: NEWS[v] }));
}
function state() {
  return {
    news: newsFor(),
    version: app.getVersion(), premiere: bridge.connected, premiereInfo: bridge.info, helper: helper.available,
    lib: { presets: lib.presets, folders: lib.folders, file: lib.file, version: lib.version, how: lib.how, error: lib.error },
    sounds: sfx.map((s) => ({ id: s.id, path: s.path, name: s.name, file: s.file, folder: s.folder, root: s.root, startMs: s.startMs, durMs: s.durMs, status: s.status, lvl: s.lvl, loose: !!s.loose, missing: !!s.missing, noTrim: !!(C.soundMeta[s.path] && C.soundMeta[s.path].noTrim) })),
    effects: effectList(),
    prefs: C.prefs, favorites: C.favorites, hidden: C.hidden, uses: C.uses, learned: C.learned, slots: C.slots, keys: C.keys, items: C.items, soundMeta: C.soundMeta, sbins: C.sbins, pbins: C.pbins, ppRunning, pmKeys,
    startWithWindows: app.getLoginItemSettings().openAtLogin, log: lastLog, backup: bkState(), update: updater.state, importing, presetPilot: fs.existsSync(PP_FILE), ppImported: C.ppImported || 0, ppAsk: !C.ppImported && !C.ppDeclined && lib.presets.length > 0 && fs.existsSync(PP_FILE)
  };
}
// junta atualizações seguidas (análise dos sons, por exemplo) numa só: no máximo ~8 por segundo
let pushT = null, pushAt = 0;
function push() {
  if (pushT) return;
  pushT = setTimeout(() => {
    pushT = null; pushAt = Date.now();
    const st = state();
    for (const w of [dash, palette]) if (w && !w.isDestroyed()) w.webContents.send("state", st);
  }, Math.max(0, 120 - (Date.now() - pushAt)));
}
ipcMain.handle("state", () => state());
ipcMain.handle("pmKeysCheck", () => { checkPmKeys(); push(); return pmKeys; });

// ---------- executar um item (preset, som ou efeito) ----------
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function soundOf(p) { return sfx.find((s) => s.path === p) || null; }
function note(entry) { lastLog = [entry].concat(lastLog).slice(0, 30); push(); }
// Início e fim de cada som: automático (corta só silêncio real), sem corte, ou manual (as agulhas que você arrastou).
// O arquivo nunca muda: é só o ponto de entrada e saída do clipe no Premiere.
function trimOf(s, meta) {
  const mode = meta.trim || (meta.noTrim ? "off" : "auto");
  if (mode === "off") return { start: 0, end: 0 };
  if (mode === "manual") {
    const a = Math.max(0, +meta.inMs || 0); let b = +meta.outMs || 0;
    if (s.durMs && b >= s.durMs - 5) b = 0;
    return { start: s.durMs && a >= s.durMs - 20 ? 0 : a, end: b > a + 20 ? b : 0 };
  }
  return { start: C.prefs.trimSilence && s.status === "trim" ? s.startMs || 0 : 0, end: 0 };
}
function soundArgs(file, volumeDb) {
  const s = soundOf(file) || { path: file, startMs: 0, durMs: 0 };
  const meta = C.soundMeta[file] || {};
  const t = trimOf(s, meta);
  const db = volumeDb != null ? volumeDb : (meta.volumeDb != null ? meta.volumeDb : C.prefs.volumeDb);
  return { start: t.start, end: t.end, dur: s.durMs || 0, db, fi: Math.max(0, +meta.fadeInMs || 0), fo: Math.max(0, +meta.fadeOutMs || 0) };
}
// Desfazer seguro: só quando o último passo no Premiere foi o preset que o app acabou de aplicar.
// Foco na timeline (sai de qualquer campo de texto), Ctrl+Z, e confere que o clipe voltou a ser o de antes.
async function safeUndo(tgt) {
  try {
    const pm = await helper.cmd("premiere"); if (!pm.found) return false;
    await helper.cmd("focus", { hwnd: pm.hwnd });
    await helper.cmd("tlfocus", { tl: C.prefs.layout && C.prefs.layout.tl, guard: pm.hwnd });
    await new Promise((r) => setTimeout(r, 120));
    await helper.cmd("keys", { combo: "ctrl+z", guard: pm.hwnd });
    await new Promise((r) => setTimeout(r, 300));
    const now = await bridge.call("fd_comps", []);
    return !!(now && now.ok && now.sig === tgt.sig && now.comps === tgt.comps && now.keys === tgt.keys);
  } catch (e) { return false; }
}
async function run(id, opts) {
  opts = opts || {};
  const t0 = Date.now();
  // passos que esta aplicação deixou no histórico do Premiere (-1 = não dá para saber): com 2 ou mais,
  // o próximo Ctrl+Z desfaz todos juntos
  let hist = 0; const add = (n) => { hist = hist < 0 || n == null || n < 0 ? -1 : hist + n; };
  try {
    let msg = "";
    if (id.startsWith("p:")) {
      const p = lib.presets.find((x) => x.id === id);
      if (!p) throw new Error("Preset não encontrado (ele ainda existe no Premiere?).");
      if (pmKeys.known && !pmKeys.ok) { const bad = pmKeys.rows.filter((r) => !r.ok).map((r) => r.combo).join(", "); throw new Error("Não apliquei nada: o atalho " + bad + " do Premiere não está no padrão. Veja em Primeiros passos › Atalhos do Premiere."); }
      const it = C.items[id] || {};
      const snd = !opts.noSound && it.sounds && it.sounds.length ? pick(it.sounds) : null;
      const sa = snd ? soundArgs(snd.path, snd.volumeDb) : null;
      let prepared = false;
      // o som é preparado antes do preset: se não der para pôr o som, nada é aplicado
      const prepare = sa ? async (tgt) => {
        const r = await bridge.call("fd_soundPrep", [snd.path, tgt.start, sa.start, sa.dur, String(C.prefs.audioTrack), sa.end, sa.fi, sa.fo]);
        if (!r || !r.ok) throw new Error("Não apliquei nada: " + ((r && r.err) || "não consegui preparar o som."));
        prepared = true;
      } : null;
      // o som entra logo depois do preset (sem esperar a conferência); arrastado, o arquivo fica pronto antes
      let put = null;
      const early = sa ? async () => { if (prepared) put = await bridge.call("fd_soundPut", [sa.db]).catch((e) => ({ ok: false, err: e.message })); } : null;
      const preload = sa ? () => bridge.call("fd_soundItem", [snd.path]) : null;
      const res = await applier.apply(p, lib, { method: opts.method, prepare, at: opts.at, early, preload });
      add(res.unsure ? -1 : res.unchanged ? 0 : res.hist != null ? res.hist : (res.target && res.target.count) || 1);
      msg = p.name + " aplicado em " + (res.target ? res.target.name + (res.target.count > 1 ? " e mais " + (res.target.count - 1) : "") : "clipe sob o mouse");
      if (res.warn) msg += " · " + res.warn;
      if (snd) {
        let r = null;
        if (prepared) r = put || await bridge.call("fd_soundPut", [sa.db]);
        else if (res.drop) {
          // solto num clipe: o som vai no começo dele (sem saber o clipe, não põe som)
          const at0 = res.starts && res.starts.length ? res.starts[0] : null;
          r = at0 == null ? { ok: false, err: "não deu para saber em qual clipe o preset caiu" } : await bridge.call("fd_sound", [snd.path, at0, sa.start, sa.dur, String(C.prefs.audioTrack), sa.db, sa.end, sa.fi, sa.fo]);
        } else { const pos = await bridge.call("fd_playhead", []); r = await bridge.call("fd_sound", [snd.path, pos && pos.ok ? pos.t : -1, sa.start, sa.dur, String(C.prefs.audioTrack), sa.db, sa.end, sa.fi, sa.fo]); }
        if (!r || !r.ok) {
          const why = (r && r.err) || "o som não entrou";
          if (res.target && !res.unchanged && await safeUndo(res.target)) throw new Error("O som falhou (" + why + "), então desfiz o preset para não deixar pela metade. Tente de novo.");
          throw new Error(p.name + " foi aplicado, mas o som falhou (" + why + "). Confira a timeline.");
        }
        msg += " + som na " + r.track; add(r.steps);
        // vários clipes: um som no começo de cada um (sorteia a variação de novo para cada)
        const more = (res.starts || []).slice(1);
        let extra = 0;
        if (more.length) {
          // todos os outros de uma vez: o painel lê a sequência uma vez só e põe os sons em seguida
          const list = more.map((at) => { const s2 = pick(it.sounds), a2 = soundArgs(s2.path, s2.volumeDb); return { path: s2.path, at, start: a2.start, dur: a2.dur, end: a2.end, fi: a2.fi, fo: a2.fo, db: a2.db, track: String(C.prefs.audioTrack) }; });
          const rm = await bridge.call("fd_soundMany", [JSON.stringify(list)], 60000).catch((e) => ({ ok: false, err: e.message }));
          if (rm && rm.ok && Array.isArray(rm.list)) { for (const x of rm.list) if (x && x.ok) { extra++; add(x.steps); } if (rm.ms) res.steps.push({ s: "sons juntos", ms: Date.now() - t0, tempos: rm.ms }); }
          else add(-1);
        }
        if (more.length) msg += extra === more.length ? " (em cada clipe)" : " · som em " + (extra + 1) + " de " + (more.length + 1) + " clipes";
      }
      note({ ok: true, at: Date.now(), msg, ms: Date.now() - t0, steps: res.steps });
      if (!opts.at) await bridge.call("fd_restoreSel", []).catch(() => {});
    } else if (id.startsWith("s:")) {
      const file = id.slice(2), sa = soundArgs(file);
      if (!fs.existsSync(file)) throw new Error("O arquivo desse som não está mais no lugar. Se você moveu ou renomeou, arraste ele para a pasta de novo.");
      const pos = await bridge.call("fd_playhead", []);
      const r = await bridge.call("fd_sound", [file, pos && pos.ok ? pos.t : -1, sa.start, sa.dur, String(C.prefs.audioTrack), sa.db, sa.end, sa.fi, sa.fo]);
      if (!r || !r.ok) throw new Error((r && r.err) || "Não consegui inserir o som.");
      msg = "Som inserido na " + r.track; add(r.steps);
      note({ ok: true, at: Date.now(), msg, ms: Date.now() - t0 });
    } else if (/^t:[va]:/.test(id) && opts.at) {
      // transição arrastada e solta num corte: o próprio Premiere põe (do painel Effects), e o app confere qual entrou
      if (pmKeys.known && !pmKeys.ok) { const bad = pmKeys.rows.filter((r) => !r.ok).map((r) => r.combo).join(", "); throw new Error("Não apliquei nada: o atalho " + bad + " do Premiere não está no padrão. Veja em Primeiros passos › Atalhos do Premiere."); }
      const name = id.slice(4), fr = (C.items[id] && +C.items[id].frames) || 0;
      // a linha certa é conferida na própria busca do painel Effects (exatamente as 3 linhas da transição), e o que entrou é conferido depois
      const res = await applier.apply({ id, name, audio: id[2] === "a" }, lib, { at: opts.at, tr: { name, frames: fr } });
      add(res.unchanged ? 0 : res.hist || 1);
      msg = name + (res.frames ? " (" + res.frames + " frames)" : "") + (res.target ? " no corte da " + res.target.track : "");
      if (res.warn) msg += " · " + res.warn;
      note({ ok: true, at: Date.now(), msg, ms: Date.now() - t0, steps: res.steps });
    } else if (/^e:[va]:/.test(id) && opts.at) {
      // efeito arrastado e solto num clipe: o próprio Premiere põe (do painel Effects), e o app confere qual entrou
      if (pmKeys.known && !pmKeys.ok) { const bad = pmKeys.rows.filter((r) => !r.ok).map((r) => r.combo).join(", "); throw new Error("Não apliquei nada: o atalho " + bad + " do Premiere não está no padrão. Veja em Primeiros passos › Atalhos do Premiere."); }
      const name = id.slice(4);
      const res = await applier.apply({ id, name, audio: id[2] === "a" }, lib, { at: opts.at, fx: { name } });
      add(res.unchanged ? 0 : res.hist || 1);
      msg = name + " aplicado em " + (res.target ? res.target.name + (res.target.count > 1 ? " e mais " + (res.target.count - 1) : "") : "clipe");
      if (res.warn) msg += " · " + res.warn;
      note({ ok: true, at: Date.now(), msg, ms: Date.now() - t0, steps: res.steps });
    } else if (/^[et]:[va]:/.test(id)) {
      const kind = id[2] === "a" ? "audio" : "video", name = id.slice(4);
      if (id[0] === "e") {
        const tg = await bridge.call("fd_target", ["auto", "auto", kind]);
        if (!tg || !tg.ok) throw new Error((tg && tg.err) || "Nenhum clipe na agulha.");
        const r = await bridge.call("fd_effect", [name, kind]);
        if (!r || !r.ok) throw new Error((r && r.err) || "Não consegui aplicar o efeito.");
        add(r.n || 1);
        await bridge.call("fd_restoreSel", []).catch(() => {});
        msg = name + " aplicado em " + (r.of > 1 ? r.n + (r.n < r.of ? " de " + r.of : "") + " clipes" : tg.name);
      } else {
        const fr = (C.items[id] && +C.items[id].frames) || 0;
        const r = await bridge.call("fd_transition", [name, kind, fr]);
        if (!r || !r.ok) throw new Error((r && r.err) || "Não consegui aplicar a transição.");
        add(r.n || 1);
        msg = name + (fr ? " (" + fr + " frames)" : "") + (r.n > 1 ? " em " + r.n + " cortes" : " no corte de " + r.clip) + (fr && r.exact === false ? " · com a duração padrão (o Premiere não aceitou a escolhida)" : "");
      }
      note({ ok: true, at: Date.now(), msg, ms: Date.now() - t0 });
    } else throw new Error("Item desconhecido.");
    if (hist > 1) {
      // só agrupa se Ctrl+Z/Ctrl+Shift+Z são mesmo Desfazer/Refazer no seu Premiere
      let u = { undo: false, redo: false }; try { u = kys.undoCheck(lib.file); } catch (e) {}
      if (u.undo) helper.cmd("undoGroup", { n: hist - 1, ms: 120000, redo: u.redo ? 1 : 0 }).catch(() => {});
    }
    const u = C.uses[id] || { n: 0 }; u.n++; u.last = Date.now(); C.uses[id] = u;
    if (opts.query) { const k = opts.query.toLowerCase().slice(0, 12); C.learned[k] = C.learned[k] || {}; C.learned[k][id] = (C.learned[k][id] || 0) + 1; }
    C.last = id; config.save();
    return { ok: true, msg };
  } catch (e) {
    if (!opts.at && /^(p:|e:)/.test(id)) await bridge.call("fd_restoreSel", []).catch(() => {}); // a seleção volta como estava
    // frase simples para quem usa; a mensagem técnica fica no registro (diagnóstico)
    const f = friendly(e && e.message);
    note({ ok: false, at: Date.now(), msg: f.msg, detail: f.detail || undefined, ms: Date.now() - t0, steps: e.steps, dir: e.dir });
    if (tray) try { tray.displayBalloon({ title: "ForeverDeck", content: f.msg, iconType: "warning" }); } catch (x) {}
    return { ok: false, error: f.msg };
  }
}
ipcMain.handle("run", (e, id, opts) => run(id, opts));
// preset arrastado da Biblioteca e solto fora da janela: aplica no clipe embaixo do ponto (coordenadas de tela de verdade)
ipcMain.handle("pdrop", async (e, id, x, y) => {
  pghost("end");
  if (typeof id !== "string" || !/^(p:|[te]:[va]:)/.test(id) || !isFinite(x) || !isFinite(y)) return { ok: false, error: "Arraste um preset, um efeito ou uma transição." };
  let pt = { x, y }; try { pt = screen.dipToScreenPoint({ x: Math.round(x), y: Math.round(y) }); } catch (er) {}
  // soltou longe da timeline (área de trabalho, outro programa): só avisa aqui, sem balão e sem tocar em nada
  const miss = { ok: false, error: id.startsWith("t:") ? "Solte a transição em cima de um corte na timeline do Premiere." : "Solte o preset em cima de um clipe na timeline do Premiere." };
  const pm = await helper.cmd("premiere").catch(() => null);
  if (!pm || !pm.found) return { ok: false, error: "Premiere não encontrado. Ele está aberto?" };
  if (pt.x < pm.x || pt.y < pm.y || pt.x >= pm.x + pm.w || pt.y >= pm.y + pm.h) return miss;
  const L = C.prefs.layout, tl = L && L.win === pm.w + "x" + pm.h && L.tl;
  if (tl && (pt.x < tl[0] || pt.x > tl[2] || pt.y < tl[1] || pt.y > tl[3])) return miss;
  return run(id, { at: pt });
});
// etiqueta que acompanha o mouse enquanto arrasta um preset (por cima de tudo, sem pegar cliques)
let ghost = null;
function pghost(what, name, x, y) {
  try {
    if (what === "end") { if (ghost && !ghost.isDestroyed()) ghost.hide(); return; }
    if (what === "start") {
      if (!ghost || ghost.isDestroyed()) {
        ghost = new BrowserWindow({ width: 260, height: 40, frame: false, transparent: true, resizable: false, movable: false, focusable: false, skipTaskbar: true, alwaysOnTop: true, show: false, hasShadow: false, webPreferences: { sandbox: true, contextIsolation: true } });
        ghost.setIgnoreMouseEvents(true); ghost.setAlwaysOnTop(true, "screen-saver");
      }
      const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
      const html = '<html><body style="margin:0;background:transparent;font:600 12px Segoe UI,sans-serif;overflow:hidden"><div style="display:inline-flex;align-items:center;gap:7px;max-width:244px;margin:4px;padding:6px 11px;border-radius:9px;background:rgba(24,28,40,.94);border:1px solid #5a74e6;color:#eef0f4;box-shadow:0 6px 18px rgba(0,0,0,.45);white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="color:#7d9bff">●</span>' + esc(String(name || "").slice(0, 60)) + "</div></body></html>";
      ghost.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html)).catch(() => {});
    }
    if (ghost && !ghost.isDestroyed() && isFinite(x) && isFinite(y)) { ghost.setPosition(Math.round(x) + 14, Math.round(y) + 14); if (!ghost.isVisible()) ghost.showInactive(); }
  } catch (e) {}
}
ipcMain.on("pghost", (e, what, name, x, y) => pghost(what, name, x, y));

bridge.on("slot", (n) => {
  if (n === "busca") { showPalette(); return; }
  if (n === "repetir") { if (C.last) run(C.last); return; }
  const id = C.slots[String(parseInt(n, 10))];
  if (id) run(id);
  else note({ ok: false, at: Date.now(), msg: "A tecla do ForeverDeck " + n + " ainda não tem nada. Escolha um preset para ela na dashboard." });
});
// o Premiere só lê o script do painel quando abre: recarrega aqui, para uma atualização valer sem reiniciar o Premiere
const panelJsx = path.join(process.env.APPDATA || "", "Adobe", "CEP", "extensions", "ForeverDeck", "jsx", "host.jsx").replace(/\\/g, "/");
bridge.on("status", async (on) => {
  updateTray(); push();
  if (!on) return;
  if (fs.existsSync(panelJsx)) await bridge.call("$.evalFile", [panelJsx], 5000).catch(() => {});
  loadFx();
});

// ---------- configurações vindas das janelas ----------
ipcMain.handle("set", (e, what, a, b) => {
  switch (what) {
    case "fav": if (b) C.favorites[a] = Date.now(); else delete C.favorites[a]; break;
    case "favOrder": (a || []).forEach((id, i) => { if (C.favorites[id] != null) C.favorites[id] = i + 1; }); break;
    case "hidden": if (b) C.hidden[a] = true; else delete C.hidden[a]; break;
    case "slot": for (const k of Object.keys(C.slots)) if (C.slots[k] === a) delete C.slots[k]; if (b) C.slots[String(b)] = a; break;
    case "key": {
      // uma tecla por item; a tecla nova sai de quem tinha ela antes
      const k = b ? K.normalize(b) : "";
      if (b && !k) return { ok: false, error: "Essa tecla não dá para usar." };
      for (const x of Object.keys(C.keys)) if (C.keys[x] === a) delete C.keys[x];
      const before = k && C.keys[k]; if (k) C.keys[k] = a;
      config.save(); push(); armKeys();
      // só lê os atalhos do Premiere, para avisar o que essa tecla deixa de fazer lá
      return { ok: true, key: k, before: before || null, premiere: k ? kys.conflicts(lib.file, k) : [] };
    }
    case "item": C.items[a] = Object.assign(C.items[a] || {}, b); break;
    case "soundMeta": C.soundMeta[a] = Object.assign(C.soundMeta[a] || {}, b); break;
    case "sbins": {
      const v = cleanBins(a); if (!v) return false; C.sbins = v;
      // um som solto entrou ou saiu da última pasta dele: refaz a lista
      const on = new Set(); for (const x of v) for (const p of x.paths) on.add(p);
      if (sfx.some((s) => s.loose && !on.has(s.path)) || (C.prefs.looseSounds || []).some((p) => on.has(p) && !sfx.some((s) => s.path === p))) loadSounds();
      break;
    }
    case "pbins": { const v = cleanPbins(a); if (!v) return false; C.pbins = v; break; }
    case "pref":
      C.prefs[a] = b;
      if (a === "startWithWindows") app.setLoginItemSettings({ openAtLogin: !!b, args: ["--hidden"] });
      if (a === "audioTrack") C.prefs.audioTrackSet = b !== "auto";
      if (a === "autoUpdate" && b) updater.check(false);
      if (a === "soundFolders") loadSounds();
      if (a === "presetFile") loadPresets();
      break;
  }
  config.save(); push(); return true;
});
// pastas do ForeverDeck (aba Sons): só nomes e caminhos guardados na configuração; nenhum arquivo é tocado
function cleanBins(list) {
  if (!Array.isArray(list) || list.length > 300) return null;
  const out = [], ids = new Set();
  for (const b of list) {
    if (!b || typeof b.id !== "string" || !b.id || ids.has(b.id) || b.id.length > 40) return null;
    const name = String(b.name || "").trim().slice(0, 40); if (!name) return null;
    const paths = Array.isArray(b.paths) ? b.paths.filter((x, i, a) => typeof x === "string" && x && a.indexOf(x) === i).slice(0, 20000) : [];
    ids.add(b.id); out.push({ id: b.id, name, paths });
  }
  return out;
}
// pastas de presets (Biblioteca): só agrupam ids de presets, efeitos e transições; subpastas pelo "parent"
function cleanPbins(list) {
  if (!Array.isArray(list) || list.length > 500) return null;
  const out = [], ids = new Set();
  for (const b of list) {
    if (!b || typeof b.id !== "string" || !b.id || ids.has(b.id) || b.id.length > 40) return null;
    const name = String(b.name || "").trim().slice(0, 40); if (!name) return null;
    const items = Array.isArray(b.ids) ? b.ids.filter((x, i, a) => typeof x === "string" && /^(p:|[et]:)/.test(x) && a.indexOf(x) === i).slice(0, 20000) : [];
    const o = { id: b.id, name, parent: typeof b.parent === "string" ? b.parent : null, ids: items };
    // veio de uma pasta do Premiere: o caminho dela e os presets que já vieram (para não pôr de volta o que você tirou)
    if (typeof b.pm === "string" && b.pm.length < 600) { o.pm = b.pm; o.pmIds = Array.isArray(b.pmIds) ? b.pmIds.filter((x) => typeof x === "string").slice(0, 20000) : []; }
    ids.add(b.id); out.push(o);
  }
  // pai que não existe (ou que daria volta) sobe para o começo
  const byId = new Map(out.map((b) => [b.id, b]));
  for (const b of out) {
    if (b.parent && !byId.has(b.parent)) b.parent = null;
    let p = b.parent, n = 0; while (p && n < 60) { if (p === b.id) { b.parent = null; break; } p = byId.get(p) ? byId.get(p).parent : null; n++; }
  }
  return out;
}
ipcMain.handle("pickSounds", async () => {
  const r = await dialog.showOpenDialog(dash, { title: "Escolha o som", properties: ["openFile", "multiSelections"], filters: [{ name: "Áudio", extensions: [...sounds.EXT].map((x) => x.slice(1)) }] });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle("pickFolder", async () => {
  const r = await dialog.showOpenDialog(dash, { title: "Pasta de efeitos sonoros", properties: ["openDirectory"] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle("pickPresets", async () => {
  let start; try { start = path.dirname(lib.file || "") || app.getPath("documents"); } catch (e) {}
  const r = await dialog.showOpenDialog(dash, { title: "Arquivo de presets do Premiere", defaultPath: start, properties: ["openFile"], filters: [{ name: "Presets do Premiere", extensions: ["prfpset"] }] });
  return r.canceled ? null : r.filePaths[0];
});
// Recupera: salva na Área de Trabalho a cópia de antes do sumiço, pronta para Importar predefinições no Premiere.
// abre a pasta das cópias dos presets (só abre, não mexe em nada)
ipcMain.handle("presetBackupDir", () => { const f = latestBackup(); if (!f) return { ok: false, error: "Ainda não há cópia dos presets." }; shell.showItemInFolder(f); return { ok: true }; });
ipcMain.handle("restoreBackup", async () => {
  const list = (() => { try { return fs.readdirSync(BACKUP).filter((f) => f.endsWith(".prfpset.gz")).sort().reverse(); } catch (e) { return []; } })();
  if (!list.length) return { ok: false, error: "Ainda não há backup." };
  const labels = list.map((f) => f.slice(0, 16).replace(/^(\d{4})-(\d\d)-(\d\d)-(\d\d)-(\d\d)/, "$3/$2/$1 $4:$5"));
  const pick = await dialog.showMessageBox(dash, { type: "question", title: "Recuperar presets", message: "Qual cópia você quer recuperar?", detail: "A mais nova é a de cima. Se um preset sumiu, escolha uma de antes do sumiço.", buttons: labels.slice(0, 8).concat(["Cancelar"]), cancelId: Math.min(8, labels.length), noLink: true });
  if (pick.response >= Math.min(8, labels.length)) return { ok: false, cancel: true };
  // nunca escreve por cima de um arquivo que já existe na Área de Trabalho
  const base = path.join(app.getPath("desktop"), "Presets ForeverDeck " + labels[pick.response].replace(/[/:]/g, "-"));
  let out = base + ".prfpset"; for (let n = 2; fs.existsSync(out) && n < 100; n++) out = base + " (" + n + ").prfpset";
  if (fs.existsSync(out)) return { ok: false, error: "Já há cópias demais na Área de Trabalho." };
  fs.writeFileSync(out, require("zlib").gunzipSync(fs.readFileSync(path.join(BACKUP, list[pick.response]))));
  shell.showItemInFolder(out);
  return { ok: true, file: out };
});
// ---------- levar uma pasta de sons inteira para o Premiere (subpastas viram bins) ----------
let importing = null;
// alvo: { root, parts } = uma pasta do PC (com as subpastas) · { bin } = uma pasta do ForeverDeck (vira um bin com o nome dela)
// Só importa no projeto aberto: nenhum arquivo é copiado, movido ou apagado.
ipcMain.handle("importFolder", async (e, target) => {
  if (importing) return { ok: false, error: "Já estou importando." };
  if (!bridge.connected) return { ok: false, error: "Abra o painel do ForeverDeck no Premiere primeiro." };
  const folders = C.prefs.soundFolders, t = target && typeof target === "object" ? target : {};
  const groups = new Map();
  if (t.bin) {
    const b = (C.sbins || []).find((x) => x.id === t.bin); if (!b) return { ok: false, error: "Essa pasta não existe mais." };
    const files = b.paths.filter((p) => sfx.some((s) => s.path === p && !s.missing));
    if (files.length) groups.set("", { bins: [b.name], files });
  } else {
    const root = t.root && folders.includes(t.root) ? t.root : folders.length === 1 ? folders[0] : null;
    if (!root) return { ok: false, error: "Escolha uma pasta de sons primeiro." };
    const parts = Array.isArray(t.parts) ? t.parts : [];
    for (const s of sfx) if (s.root === root && parts.every((p, i) => s.folder[i] === p)) { const k = s.folder.join("/"); if (!groups.has(k)) groups.set(k, { bins: [path.basename(root)].concat(s.folder), files: [] }); groups.get(k).files.push(s.path); }
  }
  const total = [...groups.values()].reduce((a, g) => a + g.files.length, 0);
  if (!total) return { ok: false, error: "Essa pasta não tem sons." };
  importing = { done: 0, total }; push();
  let imported = 0, skipped = 0;
  try {
    for (const g of groups.values()) {
      for (let i = 0; i < g.files.length; i += 100) {
        const part = g.files.slice(i, i + 100);
        const r = await bridge.call("fd_importGroup", [JSON.stringify(g.bins), JSON.stringify(part)], 180000);
        if (!r || !r.ok) throw new Error((r && r.err) || "o Premiere não importou");
        imported += r.imported; skipped += r.skipped;
        importing.done += part.length; push();
      }
    }
    return { ok: true, msg: imported + " sons importados" + (skipped ? " · " + skipped + " já estavam no projeto" : "") };
  } catch (e) { return { ok: false, error: "Parei a importação: " + e.message }; }
  finally { importing = null; push(); }
});

// ---------- exportar e importar as configurações ----------
// Vai: favoritos, atalhos, sons e volumes, o que a busca aprendeu e as preferências.
// Fica de fora o que é só deste PC (arquivo de presets escolhido, posição da busca, método aprendido).
const LOCAL_PREFS = ["presetFile", "searchClick", "layout", "applyMethod", "skipVersion", "keepShots", "backupDir"];
function cfgPayload() {
  const prefs = Object.assign({}, C.prefs); for (const k of LOCAL_PREFS) delete prefs[k];
  return { foreverdeck: 1, version: app.getVersion(), at: new Date().toISOString(), prefs, favorites: C.favorites, hidden: C.hidden, uses: C.uses, learned: C.learned, slots: C.slots, keys: C.keys, items: C.items, soundMeta: C.soundMeta, sbins: C.sbins, pbins: C.pbins };
}
ipcMain.handle("config:export", async () => {
  const r = await dialog.showSaveDialog(dash, { title: "Exportar configurações", defaultPath: path.join(app.getPath("documents"), "ForeverDeck - configurações.json"), filters: [{ name: "Configurações do ForeverDeck", extensions: ["json"] }] });
  if (r.canceled || !r.filePath) return { ok: false };
  try { fs.writeFileSync(r.filePath, JSON.stringify(cfgPayload(), null, 1)); return { ok: true }; } catch (e) { return { ok: false, error: "Não consegui salvar: " + e.message }; }
});
ipcMain.handle("config:import", async () => {
  const r = await dialog.showOpenDialog(dash, { title: "Importar configurações", defaultPath: app.getPath("documents"), properties: ["openFile"], filters: [{ name: "Configurações do ForeverDeck", extensions: ["json"] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  return importFile(r.filePaths[0]);
});
async function importFile(file) {
  let d; try { d = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { return { ok: false, error: "Esse arquivo não é de configurações do ForeverDeck." }; }
  if (!d || d.foreverdeck !== 1) return { ok: false, error: "Esse arquivo não é de configurações do ForeverDeck." };
  const how = await dialog.showMessageBox(dash, { type: "question", title: "Importar configurações", message: "Como você quer importar?", detail: "Juntar: mantém o que você já tem e acrescenta o do arquivo.\nSubstituir: fica igual ao arquivo.\nAs configurações atuais ficam salvas antes, por segurança.", buttons: ["Juntar", "Substituir", "Cancelar"], cancelId: 2, noLink: true });
  if (how.response === 2) return { ok: false };
  try { fs.writeFileSync(path.join(DATA, "config-antes-de-importar.json"), JSON.stringify(C)); } catch (e) {}
  backupNow("antes de restaurar", true); // a cópia de hoje também guarda como estava antes
  const merge = how.response === 0, obj = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
  for (const k of ["favorites", "hidden", "uses", "learned", "slots", "keys", "items", "soundMeta"]) if (k !== "keys" || d.keys) C[k] = merge ? Object.assign({}, C[k], obj(d[k])) : Object.assign({}, obj(d[k]));
  const nb = cleanBins(d.sbins);
  if (nb) C.sbins = merge ? (C.sbins || []).concat(nb.filter((b) => !(C.sbins || []).some((x) => x.id === b.id))) : nb;
  const np = cleanPbins(d.pbins);
  if (np) C.pbins = merge ? (C.pbins || []).concat(np.filter((b) => !(C.pbins || []).some((x) => x.id === b.id))) : np;
  const prefs = obj(d.prefs); for (const k of LOCAL_PREFS) delete prefs[k];
  if (Array.isArray(prefs.looseSounds)) prefs.looseSounds = (merge ? C.prefs.looseSounds || [] : []).concat(prefs.looseSounds).filter((f, i, a) => typeof f === "string" && a.indexOf(f) === i);
  for (const k of Object.keys(prefs)) if (k in Config.DEFAULTS.prefs && k !== "startWithWindows") C.prefs[k] = prefs[k];
  if (Array.isArray(prefs.soundFolders)) C.prefs.soundFolders = (merge ? C.prefs.soundFolders.concat(prefs.soundFolders) : prefs.soundFolders).filter((f, i, a) => a.indexOf(f) === i && fs.existsSync(f));
  config.save(true); loadSounds(); push(); armKeys();
  const nFav = Object.keys(obj(d.favorites)).length, nSlot = Object.keys(obj(d.keys || d.slots)).length;
  bkFound = null; push();
  return { ok: true, msg: "Importado: " + nFav + " favoritos e " + nSlot + " atalhos" };
}

// ---------- cópia automática das configurações ----------
// Uma cópia por dia (só quando algo mudou) em Documentos › ForeverDeck › Cópias automáticas, ou na pasta que você escolher
// (Google Drive, OneDrive, pendrive...). Ficam as 60 mais recentes. Só os arquivos de cópia que o próprio app criou
// ("ForeverDeck AAAA-MM-DD.json") podem sair dessa pasta; nada mais é tocado. Sem áudio: só a lista do que você configurou.
const BK = require("./lib/backup").create({ payload: () => cfgPayload(), prefs: () => C.prefs, def: path.join(app.getPath("documents"), "ForeverDeck", "Cópias automáticas") });
let bkFound = null;
const bkDir = () => BK.dir();
function backupNow(why, force) { if (bkFound) return { ok: false, error: "Tem uma cópia para restaurar esperando: não salvo por cima dela." }; return BK.save(force); }
function bkState() { return Object.assign(BK.state(), { found: bkFound }); }
function bkStart() {
  // PC novo (ou ForeverDeck reinstalado sem configuração): procura uma cópia e oferece restaurar, sem mexer em nada sozinho
  if (config.fresh || !BK.has(cfgPayload())) bkFound = BK.findOld();
  setTimeout(() => backupNow("início"), 60000);
  setInterval(() => backupNow("a cada 10 minutos"), 10 * 60000);
}
ipcMain.handle("backup", async (e, what) => {
  if (what === "now") { const r = backupNow("agora", true); push(); return r.ok ? { ok: true, msg: "Cópia salva" } : { ok: false, error: r.error || "Nada para copiar ainda." }; }
  if (what === "open") { const d = bkDir(); try { fs.mkdirSync(d, { recursive: true }); } catch (x) {} shell.openPath(d); return { ok: true }; }
  if (what === "dir") {
    const r = await dialog.showOpenDialog(dash, { title: "Pasta das cópias automáticas", defaultPath: bkDir(), properties: ["openDirectory", "createDirectory"] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    C.prefs.backupDir = r.filePaths[0]; BK.reset(); config.save(true); const b = backupNow("pasta nova", true); push();
    return { ok: true, msg: b.ok ? "As cópias vão para essa pasta agora" : b.error || "Pasta trocada" };
  }
  if (what === "dirdef") { C.prefs.backupDir = ""; BK.reset(); config.save(true); backupNow("pasta padrão", true); push(); return { ok: true, msg: "As cópias voltaram para Documentos › ForeverDeck" }; }
  if (what === "restore") {
    const r = await dialog.showOpenDialog(dash, { title: "Restaurar uma cópia", defaultPath: bkDir(), properties: ["openFile"], filters: [{ name: "Cópias do ForeverDeck", extensions: ["json"] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    return importFile(r.filePaths[0]);
  }
  if (what === "found") { if (!bkFound) return { ok: false }; return importFile(bkFound.file); }
  if (what === "notnow") { if (bkFound) BK.keep(bkFound.file); bkFound = null; push(); return { ok: true }; }
  return { ok: false };
});

// ---------- diagnóstico ----------
// Um arquivo de texto com o que o ForeverDeck viu e fez por último, para mandar para quem ajuda.
// Sem seus arquivos e sem dados pessoais: o nome de usuário do Windows e o nome do projeto saem do texto.
ipcMain.handle("diag:make", async () => {
  const os = require("os"), home = os.homedir(), user = (() => { try { return os.userInfo().username; } catch (e) { return ""; } })();
  const proj = (bridge.info && bridge.info.project) || "";
  const clean = (t) => { let x = String(t); if (home) x = x.split(home).join("%USERPROFILE%"); if (user && user.length > 2) x = x.split(user).join("<usuário>"); if (proj && proj.length > 2) x = x.split(proj).join("<projeto>"); return x; };
  const L = [], add = (k, v) => L.push(k + ": " + (typeof v === "string" ? v : JSON.stringify(v)));
  const pm = await helper.cmd("premiere").catch(() => null);
  add("ForeverDeck", app.getVersion()); add("Windows", os.release() + " " + os.arch()); add("Memória", Math.round(os.totalmem() / 1073741824) + " GB");
  add("Gerado em", new Date().toLocaleString("pt-BR"));
  add("Painel no Premiere", bridge.connected ? "conectado" : "desconectado"); add("Premiere", (bridge.info && (bridge.info.premiere || bridge.info.version)) || "?");
  add("Ajudante", helper.available ? "ok" : "não encontrado");
  add("Janela do Premiere", pm && pm.found ? pm.w + "x" + pm.h + " em " + pm.x + "," + pm.y : "não achei");
  try { add("Monitores", screen.getAllDisplays().map((d) => d.size.width + "x" + d.size.height + " escala " + Math.round(d.scaleFactor * 100) + "%")); } catch (e) {}
  add("Atalhos do Premiere (Shift+3/5/7)", pmKeys);
  add("Presets", lib.presets.length + " · pastas " + lib.folders.length + " · " + (lib.how || "") + (lib.error ? " · erro: " + lib.error : ""));
  add("Efeitos e transições lidos", fxLib ? Object.keys(fxLib).filter((k) => Array.isArray(fxLib[k])).map((k) => k + " " + fxLib[k].length).join(", ") : "nenhum");
  add("Sons", sfx.length + " · pastas " + C.prefs.soundFolders.length + " (" + C.prefs.soundFolders.filter((f) => fs.existsSync(f)).length + " existem)");
  add("Teclas", Object.keys(C.keys || {}).length); add("Favoritos", Object.keys(C.favorites || {}).length);
  const P = Object.assign({}, C.prefs); delete P.soundFolders; delete P.presetFile; delete P.backupDir; add("Preferências", P);
  add("Atualização", updater.state); add("Cópias automáticas", Object.assign(bkState(), { found: !!bkFound }));
  L.push("", "== Últimas aplicações ==");
  for (const l of lastLog) L.push(new Date(l.at).toLocaleString("pt-BR") + " · " + (l.ok ? "OK" : "FALHOU") + " · " + l.msg + (l.detail ? " [" + l.detail + "]" : "") + (l.ms ? " · " + (l.ms / 1000).toFixed(1).replace(".", ",") + " s" : ""));
  L.push("", "== Passos das últimas falhas ==");
  const sd = path.join(DATA, "diagnostico");
  let dirs = []; try { dirs = fs.readdirSync(sd).filter((f) => fs.statSync(path.join(sd, f)).isDirectory()).sort().reverse().slice(0, 8); } catch (e) {}
  for (const d of dirs) { try { L.push("-- " + d, fs.readFileSync(path.join(sd, d, "passos.json"), "utf8").slice(0, 20000)); } catch (e) {} }
  const stamp = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace("T", " ").replace(":", "h");
  const r = await dialog.showSaveDialog(dash, { title: "Salvar diagnóstico", defaultPath: path.join(app.getPath("desktop"), "ForeverDeck diagnóstico " + stamp + ".txt"), filters: [{ name: "Texto", extensions: ["txt"] }] });
  if (r.canceled || !r.filePath) return { ok: false };
  try { fs.writeFileSync(r.filePath, clean(L.join("\r\n"))); shell.showItemInFolder(r.filePath); return { ok: true, msg: "Diagnóstico salvo. Mande esse arquivo para quem te ajuda." }; }
  catch (e) { return { ok: false, error: "Não consegui salvar: " + e.message }; }
});
// ---------- trazer favoritos e atalhos do Preset Pilot (só lê o arquivo dele, nunca altera) ----------
const PP_FILE = path.join(app.getPath("appData"), "com.cygnusfx.presetpilot", "settings.json");
function readPresetPilot() {
  let d; try { d = JSON.parse(fs.readFileSync(PP_FILE, "utf8")); } catch (e) { return null; }
  return require("./lib/presetpilot").match(d, lib.presets);
}
ipcMain.handle("pp:import", () => importPresetPilot());
ipcMain.handle("pp:no", () => { C.ppDeclined = Date.now(); config.save(true); push(); return true; });
function importPresetPilot() {
  const r = readPresetPilot();
  if (!r) return { ok: false, error: "Não achei o Preset Pilot neste PC." };
  let nf = 0, ns = 0;
  for (const id of r.fav) if (C.favorites[id] == null) { C.favorites[id] = Object.keys(C.favorites).length + 1; nf++; }
  // cada preset que tinha tecla no Preset Pilot ganha a mesma tecla no ForeverDeck (se ela estiver livre)
  for (const k of r.keys) {
    C.items[k.id] = Object.assign(C.items[k.id] || {}, { oldKey: k.key });
    const key = K.normalize(k.key);
    if (!key || C.keys[key] || Object.values(C.keys).includes(k.id)) continue;
    C.keys[key] = k.id; ns++;
  }
  armKeys();
  C.ppImported = Date.now();
  config.save(true); push();
  return { ok: true, msg: nf + " favoritos e " + ns + " atalhos trazidos do Preset Pilot" + (r.missing.length ? " · " + r.missing.length + " não existem mais no Premiere" : ""), missing: r.missing };
}
// pasta: abre o Explorador já dentro dela; arquivo: abre a pasta dele com o arquivo marcado (nunca abre o arquivo)
ipcMain.handle("reveal", (e, p) => { if (!p || !fs.existsSync(p)) return; let dir = false; try { dir = fs.statSync(p).isDirectory(); } catch (x) {} if (dir) shell.openPath(p); else shell.showItemInFolder(p); });
ipcMain.handle("reload", () => { loadPresets(true); loadSounds(); push(); return true; });
// Arrastar da aba Sons: o Premiere importa o arquivo sozinho (entra em 0 dB). Para o som entrar no volume
// escolhido, o app anota os clipes desse som antes (ao apertar o mouse na linha) e, depois de soltar,
// aplica o volume só no clipe novo.
const dragSnap = new Map(); // arquivo -> { at, p: Promise<{ ids, items }|null> }
ipcMain.on("dragprep", (e, file) => {
  if (!sfx.some((s) => s.path === file) || !bridge.connected) return;
  dragSnap.set(file, { at: Date.now(), p: bridge.call("fd_clipsOf", [file]).then((r) => (r && r.ok ? { ids: r.ids, items: r.items } : null)).catch(() => null) });
});
ipcMain.on("drag", (e, file, more) => {
  if (!sfx.some((s) => s.path === file) || !fs.existsSync(file)) return;
  // vários selecionados: vão todos juntos (cada um ganha o próprio volume e corte)
  const files = [file].concat(Array.isArray(more) ? more.filter((f, i, a) => f !== file && a.indexOf(f) === i && sfx.some((s) => s.path === f && !s.missing)).slice(0, 60) : []);
  const snaps = files.map((f) => { const x = dragSnap.get(f); dragSnap.delete(f); return x; });
  const icon = nativeImage.createFromPath(ICON_PNG).resize({ width: 32 });
  e.sender.startDrag(files.length > 1 ? { file, files, icon } : { file, icon });
  for (const f of files) { const id = "s:" + f, u = C.uses[id] || { n: 0 }; u.n++; u.last = Date.now(); C.uses[id] = u; }
  config.save(); push();
  files.forEach((f, i) => { const snap = snaps[i]; if (snap && Date.now() - snap.at < 20000) dragFix(f, snap.p); });
});
// Depois de soltar o som na timeline: só o clipe novo recebe o volume e o corte (início/fim) do som.
async function dragFix(file, idsP) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const sa = soundArgs(file), db = Math.abs(sa.db) > 0.01 ? sa.db : "";
  const before = await Promise.race([idsP, sleep(4000).then(() => null)]);
  if (before === null) return; // sem a foto de antes, não mexe em nada
  // 1) o item novo vai para a bin ForeverDeck SFX (só se a foto de antes tem a lista de itens: versão nova do painel)
  let binned = typeof before.items !== "string", moved = false;
  // 2) volume, corte e fades só no clipe novo
  let fixed = db === "" && !sa.start && !sa.end && !sa.fi && !sa.fo;
  for (const wait of [600, 1200, 2500, 5000]) {
    if (binned && fixed) return;
    await sleep(wait);
    if (!binned) {
      let r = null; try { r = await bridge.call("fd_binNew", [file, before.items]); } catch (x) { binned = true; }
      if (!r || !r.ok || r.n > 0) binned = true;
      if (r && r.ok && r.n > 0 && r.moved !== 0) moved = true; // sem a resposta nova do painel: conta como mudou (não agrupa)
    }
    if (!fixed) {
      let r = null; try { r = await bridge.call("fd_fixNew", [file, before.ids, db, sa.start, sa.end, sa.fi, sa.fo]); } catch (x) { fixed = true; continue; }
      if (!r || !r.ok) { fixed = true; if (r && r.err) { const f = friendly(r.err); note({ ok: false, at: Date.now(), msg: "Som arrastado: " + f.msg, detail: f.detail || undefined }); } continue; }
      if (r.n) {
        fixed = true;
        // o som caiu na timeline, mas o arrasto deixa o ForeverDeck como janela ativa: o Premiere volta para a frente
        // (só se o ForeverDeck ainda está na frente), para o Ctrl+Z seguinte ir para o Premiere
        if (dash && !dash.isDestroyed() && dash.isFocused()) { try { const pm = await helper.cmd("premiere"); if (pm.found) await helper.cmd("focus", { hwnd: pm.hwnd }); } catch (x) {} }
        const parts = [];
        if (db !== "") parts.push((Math.round(db * 10) / 10).toString().replace(".", ",") + " dB");
        if (sa.start || sa.end) parts.push(r.trimmed ? "cortado" : "sem o corte (não consegui cortar este clipe)");
        note({ ok: !(sa.start || sa.end) || !!r.trimmed, at: Date.now(), msg: (soundOf(file) || { name: "Som" }).name + " arrastado para a " + r.track + (parts.length ? " · " + parts.join(" · ") : "") });
        // cortado: o próximo Ctrl+Z tira o som inteiro de uma vez (só quando dá para contar os passos com certeza:
        // um som só, sem fade, e sem a mudança de bin do mesmo arrasto, que ainda não sabemos se entra no histórico)
        if (r.trimmed && r.steps > 0 && r.many === 1 && !moved) {
          let u = { undo: false, redo: false }; try { u = kys.undoCheck(lib.file); } catch (e) {}
          if (u.undo) helper.cmd("undoGroup", { n: r.steps, ms: 120000, redo: u.redo ? 1 : 0 }).catch(() => {});
        }
      }
    }
  }
}
ipcMain.on("win", (e, what) => { const w = BrowserWindow.fromWebContents(e.sender); if (!w) return; if (what === "min") w.minimize(); if (what === "close") w.close(); if (what === "hide") w.hide(); });

// ---------- janelas ----------
// soltar um arquivo (um som, por exemplo) dentro da janela não pode trocar a tela do app pelo arquivo
function noNavigate(w) {
  w.webContents.on("will-navigate", (e) => e.preventDefault());
  w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
}
function winOpts(extra) {
  return Object.assign({ backgroundColor: "#0f1115", icon: fs.existsSync(ICON) ? ICON : ICON_PNG, autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, spellcheck: false, devTools: !app.isPackaged } }, extra);
}
function showDash() {
  updater.soon();
  if (dash && !dash.isDestroyed()) { if (dash.isMinimized()) dash.restore(); dash.show(); dash.focus(); return; }
  // abre onde você deixou da última vez (no segundo monitor, estreita, etc.), se aquele monitor ainda existir
  const B = C.dashBounds, onScreen = B && screen.getAllDisplays().some((d) => { const a = d.workArea; return B.x + 80 > a.x && B.x < a.x + a.width - 80 && B.y >= a.y - 10 && B.y < a.y + a.height - 60; });
  dash = new BrowserWindow(winOpts(Object.assign({ width: 1280, height: 800 }, onScreen ? { x: B.x, y: B.y, width: B.width, height: B.height } : {}, { minWidth: 360, minHeight: 360, frame: false, show: false, title: "ForeverDeck" })));
  noNavigate(dash);
  dash.loadFile(path.join(__dirname, "renderer", "dashboard.html"));
  dash.once("ready-to-show", () => { if (onScreen && B.max) dash.maximize(); dash.show(); });
  dash.on("focus", () => { updater.soon(); checkLoose().catch(() => {}); });
  let bt = null;
  const keep = () => { clearTimeout(bt); bt = setTimeout(() => { if (!dash || dash.isDestroyed() || dash.isMinimized()) return; C.dashBounds = Object.assign(dash.isMaximized() ? (C.dashBounds || dash.getNormalBounds()) : dash.getBounds(), { max: dash.isMaximized() }); config.save(); }, 400); };
  dash.on("move", keep); dash.on("resize", keep);
  dash.on("closed", () => { dash = null; }); // fechou = sai da memória; o app continua na bandeja
  dash.on("minimize", () => { if (C.prefs.minToTray !== false && tray) setTimeout(() => { if (dash && !dash.isDestroyed()) dash.hide(); }, 10); });
}
function premiereRectDip(pm) {
  try { return screen.screenToDipRect(null, { x: pm.x, y: pm.y, width: pm.w, height: pm.h }); } catch (e) { return null; }
}
async function showPalette() {
  if (!palette || palette.isDestroyed()) {
    palette = new BrowserWindow(winOpts({ width: 700, height: 600, frame: false, transparent: true, backgroundColor: "#00000000", resizable: false, show: false, skipTaskbar: true, alwaysOnTop: true, title: "ForeverDeck Busca" }));
    noNavigate(palette);
    palette.loadFile(path.join(__dirname, "renderer", "palette.html"));
    palette.on("blur", () => { if (palette && palette.isVisible()) { palette.webContents.send("palette:hide"); setTimeout(() => palette && palette.hide(), 140); } });
    palette.on("hide", () => { clearTimeout(paletteIdle); paletteIdle = setTimeout(() => { if (palette && !palette.isDestroyed() && !palette.isVisible()) { palette.destroy(); palette = null; } }, 10 * 60e3); });
    palette.on("show", () => clearTimeout(paletteIdle));
    await new Promise((r) => palette.webContents.once("did-finish-load", r));
  }
  let rect = null;
  try { const pm = await helper.cmd("premiere"); if (pm.found) rect = premiereRectDip(pm); } catch (e) {}
  const d = rect ? screen.getDisplayMatching(rect) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const area = rect || d.workArea;
  const [w] = palette.getSize();
  palette.setPosition(Math.round(area.x + (area.width - w) / 2), Math.round(area.y + Math.max(60, area.height * 0.14)));
  try { palette.setOpacity(1); } catch (e) {}
  palette.show(); palette.focus();
  palette.webContents.send("state", state());
  palette.webContents.send("palette:show");
  await focusPalette();
}
// O Windows não deixa um app em segundo plano pegar o teclado do Premiere sozinho: o ajudante passa o foco
// e o app confere se a barra ficou mesmo com o teclado (senão o que você digita iria para o Premiere).
function hwndOf(w) { const b = w.getNativeWindowHandle(); return (b.length >= 8 ? b.readBigUInt64LE(0) : BigInt(b.readUInt32LE(0))).toString(); }
async function focusPalette() {
  if (!palette || palette.isDestroyed()) return;
  for (let i = 0; i < 3; i++) {
    try {
      const fg = await helper.cmd("fg");
      if (fg.hwnd === hwndOf(palette)) { palette.webContents.focus(); return; }
      await helper.cmd("focus", { hwnd: hwndOf(palette) });
    } catch (e) { return; }
    palette.focus(); palette.webContents.focus();
    await new Promise((r) => setTimeout(r, 40));
  }
}
// A busca some da tela na hora (opacidade 0 antes de esconder): o Windows anima o sumiço de uma janela, e se a
// busca ainda aparece por cima do painel Effects quando o ajudante tira a foto dos painéis, ele não acha as abas
// e procura os painéis de novo (cerca de 1,4 segundo a mais que pela tecla).
async function hidePaletteNow() {
  if (!palette || palette.isDestroyed()) return;
  try { palette.setOpacity(0); } catch (e) {}
  palette.hide();
  await new Promise((r) => setTimeout(r, 40));
}
ipcMain.handle("palette:run", async (e, id, opts) => {
  await hidePaletteNow();
  try { const pm = await helper.cmd("premiere"); if (pm.found) await helper.cmd("focus", { hwnd: pm.hwnd }); } catch (x) {}
  return run(id, opts);
});
// Fechou com Esc: devolve o foco ao Premiere (senão o Windows deixa a tela sem dono e o próximo Shift+Espaço
// não chega a ser visto como "Premiere na frente")
ipcMain.on("palette:close", async () => {
  if (palette) palette.hide();
  try { const pm = await helper.cmd("premiere"); if (pm.found) await helper.cmd("focus", { hwnd: pm.hwnd }); } catch (x) {}
});

// ---------- teclas dos presets ----------
// O ajudante vigia só as teclas escolhidas, só com o Premiere na frente e fora de campos de texto (ver Helper.cs).
let ppRunning = false, ppWarned = false, keyBusy = false;
const KEYLOG = () => path.join(DATA, "diagnostico", "teclas.log");
function keyLog(line) {
  try {
    fs.mkdirSync(path.dirname(KEYLOG()), { recursive: true });
    try { if (fs.statSync(KEYLOG()).size > 200000) fs.renameSync(KEYLOG(), KEYLOG() + ".old"); } catch (e) {}
    fs.appendFileSync(KEYLOG(), new Date().toISOString() + " " + line + "\n");
  } catch (e) {}
}
let keysLayout = "", textAsk = 0, typedTold = 0;
async function armKeys() {
  if (!helper.available || helper.stopped) return;
  const list = Object.keys(C.keys).filter((k) => C.keys[k]).map((k) => K.toVk(k)).filter(Boolean);
  try { const L = C.prefs.layout || {}; keysLayout = JSON.stringify(L);
    await helper.cmd("hotkeys", { list, on: C.prefs.keysPaused ? 0 : 1, fx: L.fx, ec: L.ec, tl: L.tl, win: L.win }); } catch (e) {}
}
helper.on("spawn", () => armKeys());
helper.on("dead", () => { if (!helper.stopped && Object.keys(C.keys).length) setTimeout(() => armKeys(), 1500); });
helper.on("event", async (m) => {
  const combo = K.fromVk(m.vk, m.mods);
  // duplo clique (ou clique com a ferramenta Type): o ajudante quer saber se é um texto, para os números só digitarem
  if (m.ev === "isText") {
    textAsk = m.n; let text = true, no = 0; const t0 = Date.now();
    while (bridge.connected && textAsk === m.n) {
      let old = false;
      const r = await bridge.call("fd_isText", [], 3000).catch((e) => { old = /EvalScript/i.test(e.message); return null; });
      if (r && r.ok && r.text) break;
      if (old || (r && r.ok && ++no >= (m.wait ? 5 : 2))) { text = false; break; } // respondeu que não é texto (ou o painel ainda é o da versão anterior)
      // sem resposta: o ajudante segue só digitando enquanto espera; se não responder mais, trata como texto (Esc ou um clique na timeline libera)
      if (Date.now() - t0 > 10000) break;
      await new Promise((r2) => setTimeout(r2, r ? 80 : 400));
    }
    if (textAsk !== m.n) return; // já houve outro clique
    helper.cmd("isText", { n: m.n, text: text ? 1 : 0 }).catch(() => {});
    return;
  }
  if (m.ev === "field") { keyLog("digitação: " + m.what + " (" + m.why + ")"); return; }
  if (m.ev === "pass") {
    keyLog(combo + " passou para o Premiere: " + m.why);
    // de vez em quando explica por que a tecla não aplicou (sem repetir a cada número digitado)
    if (/^(campo do Properties|escrevendo)/.test(m.why) && C.keys[combo] && Date.now() - typedTold > 10 * 60e3) { typedTold = Date.now(); note({ ok: true, at: Date.now(), msg: "A tecla " + combo + " só digitou, porque tinha um campo ou texto aberto. Para voltar a aplicar: Esc." }); }
    return;
  }
  if (m.ev === "group") {
    keyLog("Ctrl+Z junto: " + m.what + " (" + m.why + ")");
    if (m.what === "cancel") note({ ok: true, at: Date.now(), msg: "O próximo Ctrl+Z vai desfazer um passo por vez (" + m.why + " antes dele)." });
    return;
  }
  if (m.ev === "skip") { keyLog(combo + " ignorada: outro preset estava entrando"); return; }
  if (m.ev !== "hotkey") return;
  const id = C.keys[combo];
  keyLog(combo + " -> " + (id || "nada"));
  if (!id) return;
  if (ppRunning && !ppWarned) { ppWarned = true; note({ ok: false, at: Date.now(), msg: "O Preset Pilot está aberto: feche ele para as teclas não aplicarem duas vezes." }); }
  if (id === "busca") { showPalette(); return; }
  if (keyBusy) return; // um de cada vez
  keyBusy = true;
  try { const target = id === "repetir" ? C.last : id; if (target) await run(target); } finally { keyBusy = false; if (JSON.stringify(C.prefs.layout || {}) !== keysLayout) armKeys(); }
});
async function checkPP() {
  try { const r = await helper.cmd("running", { names: "preset-pilot" }); const on = !!(r.found && r.found.length); if (on !== ppRunning) { ppRunning = on; if (!on) ppWarned = false; push(); } } catch (e) {}
}

// ---------- bandeja ----------
function updateTray() {
  if (!tray) return;
  tray.setToolTip("ForeverDeck · " + (bridge.connected ? "Premiere conectado" : "abra o painel no Premiere") + (C.prefs.keysPaused ? " · atalhos pausados" : ""));
}
function createTray() {
  try { tray = new Tray(nativeImage.createFromPath(fs.existsSync(ICON) ? ICON : ICON_PNG)); } catch (e) { tray = null; return; }
  const menu = Menu.buildFromTemplate([
    { label: "Abrir o ForeverDeck", click: () => showDash() },
    { label: "Busca rápida", click: () => showPalette() },
    { type: "separator" },
    { label: "Pausar atalhos", type: "checkbox", checked: !!C.prefs.keysPaused, click: (mi) => { C.prefs.keysPaused = mi.checked; config.save(); armKeys(); push(); updateTray(); } },
    { type: "separator" },
    { label: "Sair", click: () => { app.isQuitting = true; app.quit(); } }
  ]);
  tray.on("click", () => showDash());
  tray.on("right-click", () => tray.popUpContextMenu(menu));
  updateTray();
}

app.on("second-instance", () => showDash());
app.on("window-all-closed", (e) => { /* fica na bandeja */ });
app.whenReady().then(() => {
  // primeira vez: não há novidades a mostrar (os primeiros passos aparecem). Quem já usava antes desta tela vê as da versão nova.
  if (!C.prefs.seenVersion) { C.prefs.seenVersion = C.prefs.onboarded ? "0.1.9" : app.getVersion(); config.save(); }
  Menu.setApplicationMenu(null);
  applier = new Applier({ helper, bridge, config, screen, shotsDir: path.join(DATA, "diagnostico"), log: () => {} });
  bridge.on("error", (e) => note({ ok: false, at: Date.now(), msg: "A porta do ForeverDeck está ocupada (" + e.code + "). Outro ForeverDeck aberto?" }));
  bridge.start();
  loadPresets(); loadSounds();
  // Preset Pilot neste PC: o app pergunta antes de trazer as teclas (nos primeiros passos); nunca traz sozinho
  createTray();
  armKeys(); checkPP(); setInterval(checkPP, 30000);
  bkStart();
  updater.start();
  // escondido só quando abre junto com o Windows; instalar, atualizar ou abrir pelo atalho sempre mostra a janela
  const hidden = process.argv.includes("--hidden") || app.getLoginItemSettings().wasOpenedAtLogin;
  if (!hidden) showDash();
});
app.on("will-quit", () => { helper.stop(); config.save(true); try { backupNow("ao fechar"); } catch (e) {} });
