"use strict";
// Testes que rodam sem Premiere: leitura de presets, linhas do painel Effects, sons e configurações.
const assert = require("assert");
const path = require("path");
const fs = require("fs");
const os = require("os");
const app = path.join(__dirname, "..", "app", "lib");
const presets = require(path.join(app, "presets"));
const { visibleRows } = require(path.join(app, "apply"));
const sounds = require(path.join(app, "sounds"));
const Config = require(path.join(app, "config"));
let n = 0; const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

const lib = presets.load(path.join(__dirname, "fixtures", "presets.prfpset"));
t("lê presets e pastas", () => {
  assert.strictEqual(lib.presets.length, 3);
  assert.deepStrictEqual(lib.folders.map((f) => f.name), ["Textos"]);
  const z = lib.presets.find((p) => p.name === "Zoom Teste 120");
  assert.strictEqual(z.keyframes, 3); assert.strictEqual(z.vendor, "Nativo"); assert.strictEqual(z.effects[0].name, "Transform");
  assert.strictEqual(lib.presets.find((p) => p.name === "Tremor Teste").vendor, "Sapphire");
  assert.deepStrictEqual(lib.presets.find((p) => p.name === "Zoom Texto").folder, ["Textos"]);
  assert.ok(lib.presets.every((p) => p.id.startsWith("p:")));
});
t("linhas do painel Effects (pastas primeiro)", () => {
  const rows = visibleRows(lib, "zoom");
  assert.deepStrictEqual(rows.map((r) => r.name), ["Presets", "Textos", "Zoom Texto", "Zoom Teste 120"]);
  assert.deepStrictEqual(visibleRows(lib, "tremor").map((r) => r.name), ["Presets", "Tremor Teste"]);
  assert.deepStrictEqual(visibleRows(lib, "nada disso"), []);
});
t("sons: varre pastas e reaproveita a análise", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fd-"));
  fs.mkdirSync(path.join(dir, "Impactos"));
  fs.writeFileSync(path.join(dir, "Impactos", "hit.wav"), "x");
  fs.writeFileSync(path.join(dir, "leia.txt"), "x");
  const list = sounds.scan([dir]);
  assert.strictEqual(list.length, 1); assert.deepStrictEqual(list[0].folder, ["Impactos"]);
  const f = list[0].path;
  const cache = { [f]: { size: list[0].size, mtime: list[0].mtime, startMs: 40, durMs: 500, status: "trim" }, "C:/sumiu.wav": { size: 1, mtime: 1 } };
  // análise antiga (sem o volume medido): o corte continua valendo e ele mede de novo
  let r = sounds.merge(list, cache);
  assert.deepStrictEqual(Object.keys(r.fresh), [f]); assert.deepStrictEqual(r.pending, [f]);
  assert.strictEqual(list[0].startMs, 40);
  // com o volume medido: nada para analisar
  cache[f].lvl = -12; cache[f].av = 2;
  r = sounds.merge(list, cache);
  assert.deepStrictEqual(r.pending, []); assert.strictEqual(list[0].lvl, -12);
});
t("sons soltos do Explorador: só o caminho, com aviso se o arquivo sumir", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fd-")), sub = path.join(dir, "pack"); fs.mkdirSync(sub);
  const a = path.join(dir, "Pop.wav"), b = path.join(sub, "Boom.mp3"), txt = path.join(dir, "leia.txt");
  for (const f of [a, b, txt]) fs.writeFileSync(f, "x");
  assert.deepStrictEqual(sounds.fromDrop([a, sub, txt, "relativo.wav", path.join(dir, "nao-existe.wav")], 100), [a, b]);
  let L = sounds.loose([a, a, b, txt], [{ path: b.toUpperCase() }]);
  assert.strictEqual(L.length, 1); assert.strictEqual(L[0].id, "s:" + a); assert.strictEqual(L[0].missing, false);
  const cache = { [a]: { size: L[0].size, mtime: L[0].mtime, startMs: 5, durMs: 100, status: "trim", lvl: -9, av: 2 } };
  assert.deepStrictEqual(sounds.merge(L, cache).pending, []);
  fs.renameSync(a, path.join(dir, "outro.wav"));
  L = sounds.loose([a], []); assert.strictEqual(L[0].missing, true);
  const r = sounds.merge(L, cache); assert.deepStrictEqual(r.pending, []); assert.ok(r.fresh[a]); // a análise espera o arquivo voltar
  assert.ok(fs.existsSync(path.join(dir, "outro.wav")) && fs.existsSync(b)); // nada foi mexido
});
t("digitando no Properties ou num texto: a tecla nunca aplica preset", () => {
  const cs = fs.readFileSync(path.join(__dirname, "..", "helper", "Helper.cs"), "utf8"), mj = fs.readFileSync(path.join(__dirname, "..", "app", "main.js"), "utf8");
  assert.ok(/string why = Field\.Busy\(e\.vk, e\.mods\) \?\? Writing\(\);/.test(cs)); // as duas conferências, sempre antes de aplicar
  assert.ok(/ms\.extra != W\.Mark\) Field\.Mouse/.test(cs)); // cliques do próprio app não contam
  assert.ok(/if \(open > 0\) return/.test(cs) && /if \(ask != 0\) return/.test(cs)); // na dúvida, digita
  assert.ok(/Field\.Reset\(\); Macro\.Run\(r, o\)/.test(cs)); // clique feito durante a aplicação continua valendo
  assert.ok(/EvalScript/.test(mj)); // painel antigo: fica como era
  const vm = require("vm"), ctx = { app: { project: {} } }; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "panel", "jsx", "host.jsx"), "utf8"), ctx);
  const clip = (...m) => ({ mediaType: "Video", components: Object.assign(m.map((x) => ({ matchName: x })), { numItems: m.length }) });
  const ask = (...sel) => { ctx.app.project.activeSequence = { getSelection: () => sel }; return JSON.parse(ctx.fd_isText()).text; };
  assert.strictEqual(ask(clip("AE.ADBE Opacity", "AE.ADBE Motion", "AE.ADBE Text")), true);
  assert.strictEqual(ask(clip("AE.ADBE Opacity", "AE.ADBE Motion", "AE.ADBE Texturize")), false);
  assert.strictEqual(ask({ mediaType: "Audio", components: { numItems: 0 } }), false); assert.strictEqual(ask(), false);
});
t("busca: nomes com números ficam em sequência", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "app", "renderer", "common.js"), "utf8");
  const FD = new Function(src.slice(0, src.indexOf("FD.play = {")) + ";return FD;")();
  const seq = (L) => FD.seq(L, (x) => x);
  assert.deepStrictEqual(seq(["KillFeed 260 -> 300", "Zoom", "KillFeed 180 -> 260"]), ["KillFeed 180 -> 260", "KillFeed 260 -> 300", "Zoom"]);
  assert.deepStrictEqual(seq(["Pop 10", "Pop 2", "Pop", "Whoosh 1"]), ["Pop", "Pop 2", "Pop 10", "Whoosh 1"]);
  assert.deepStrictEqual(seq(["120", "80"]), ["120", "80"]); // só número: não é sequência
});
t("preset de áudio: o Premiere guarda 3 versões (mono/estéreo/5.1) e mostra 1", () => {
  const comp = (id, ch, nm) => '\n\t<AudioFilterComponent ObjectID="' + id + '" ClassID="x" Version="4">\n\t\t<AudioComponent Version="3"><ChannelType>' + ch + '</ChannelType><Component Version="7"><DisplayName>' + nm + '</DisplayName><Params Version="1"></Params></Component></AudioComponent>\n\t</AudioFilterComponent>';
  const fp = (id, c, mn) => '\n\t<FilterPreset ObjectID="' + id + '" ClassID="x" Version="3">\n\t\t<FilterMatchName>' + mn + '</FilterMatchName><Component ObjectRef="' + c + '"/>\n\t</FilterPreset>';
  const xml = '<x>' +
    '\n\t<BinTreeItem ObjectID="1" ClassID="x" Version="1">\n\t\t<Name>Root</Name><Items Version="1"><Item Index="0" ObjectRef="2"/></Items>\n\t</BinTreeItem>' +
    '\n\t<BinTreeItem ObjectID="2" ClassID="x" Version="1">\n\t\t<Name>Presets</Name><Items Version="1"><Item Index="0" ObjectRef="3"/><Item Index="1" ObjectRef="30"/></Items>\n\t</BinTreeItem>' +
    '\n\t<TreeItem ObjectID="3" ClassID="x" Version="3">\n\t\t<Name>Abafado</Name><Data ObjectRef="4"/>\n\t</TreeItem>' +
    '\n\t<FilterPresetItem ObjectID="4" ClassID="x" Version="2">\n\t\t<FilterPreset Index="0" ObjectRef="10"/><FilterPreset Index="1" ObjectRef="12"/><FilterPreset Index="2" ObjectRef="14"/>\n\t</FilterPresetItem>' +
    fp(10, 11, "Internal Lowpass Stereo") + comp(11, 1, "Lowpass") + fp(12, 13, "Internal Lowpass") + comp(13, 0, "Lowpass") + fp(14, 15, "Internal Lowpass") + comp(15, 2, "Lowpass") +
    // dois Lowpass de verdade no mesmo formato continuam dois
    '\n\t<TreeItem ObjectID="30" ClassID="x" Version="3">\n\t\t<Name>Duplo</Name><Data ObjectRef="31"/>\n\t</TreeItem>' +
    '\n\t<FilterPresetItem ObjectID="31" ClassID="x" Version="2">\n\t\t<FilterPreset Index="0" ObjectRef="32"/><FilterPreset Index="1" ObjectRef="34"/>\n\t</FilterPresetItem>' +
    fp(32, 33, "Internal Lowpass Stereo") + comp(33, 1, "Lowpass") + fp(34, 35, "Internal Lowpass Stereo") + comp(35, 1, "Lowpass") +
    "\n</x>";
  const r = presets.parse(xml);
  const ab = r.presets.find((p) => p.name === "Abafado"), du = r.presets.find((p) => p.name === "Duplo");
  assert.deepStrictEqual(ab.effects.map((e) => e.name), ["Lowpass"]); assert.strictEqual(ab.audio, true);
  assert.deepStrictEqual(du.effects.map((e) => e.name), ["Lowpass", "Lowpass"]);
});
t("som na faixa certa: logo abaixo do áudio do vídeo na agulha", () => {
  const vm = require("vm"), ctx = { app: {} }; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "panel", "jsx", "host.jsx"), "utf8"), ctx);
  ctx.fd_sfxIds = () => ({});
  const clip = (s, e, id) => ({ start: { seconds: s }, end: { seconds: e }, projectItem: { nodeId: id } });
  const tracks = (arr) => Object.assign(arr.map((c) => ({ clips: Object.assign(c.slice(), { numItems: c.length }), isLocked: () => false })), { numTracks: arr.length });
  const seq = (v, a) => ({ videoTracks: tracks(v), audioTracks: tracks(a), getSettings: () => ({ videoFrameRate: { seconds: 1 / 60 } }) });
  const pick = (s) => "A" + (ctx.fd_pickTrack(s, 39.1, 1.1, "auto") + 1);
  const V = [[clip(30, 50, "vid")]], va = () => [clip(30, 50, "vid")];
  assert.strictEqual(pick(seq(V, [va(), va(), va(), [], [], [], [], [clip(100, 200, "musica")], []])), "A4"); // música longe não empurra
  assert.strictEqual(pick(seq(V, [va(), va(), va(), [clip(38.5, 39.5, "sfx")], [], []])), "A5"); // A4 ocupada naquele trecho
  assert.strictEqual(pick(seq(V, [va(), va(), va(), [clip(10, 12, "sfx")], [], [], [], [clip(0, 200, "musica")]])), "A4");
  assert.strictEqual(pick(seq(V, [[], [clip(0, 100, "musica")], []])), "A3"); // vídeo sem áudio: abaixo da música
  // vários sons de uma vez: a leitura única dá a mesma faixa que o jeito de antes
  const snapPick = (s) => "A" + (ctx.fd_snapPick(s, ctx.fd_snap(s), 39.1, 1.1, "auto") + 1);
  for (const A of [[va(), va(), va(), [], [], [], [], [clip(100, 200, "musica")], []], [va(), va(), va(), [clip(38.5, 39.5, "sfx")], [], []], [va(), va(), va(), [clip(10, 12, "sfx")], [], [], [], [clip(0, 200, "musica")]], [[], [clip(0, 100, "musica")], []]])
    assert.strictEqual(snapPick(seq(V, A.map((x) => x.slice()))), pick(seq(V, A.map((x) => x.slice()))));
  // o som posto entra na leitura: o próximo no mesmo ponto vai para a faixa de baixo; num ponto longe, volta para a mesma
  const s1 = seq(V, [va(), va(), va(), [], [], []]), S = ctx.fd_snap(s1);
  const i1 = ctx.fd_snapPick(s1, S, 39.1, 1.1, "auto"); S.a[i1].L.push({ s: 39.1, e: 40.2, c: null, sfx: true });
  assert.strictEqual(i1, 3); assert.strictEqual(ctx.fd_snapPick(s1, S, 39.5, 1.1, "auto"), 4);
  assert.strictEqual(ctx.fd_snapPick(s1, S, 45, 1.1, "auto"), 3);
});
t("configurações: padrões seguros", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fd-"));
  const c = Config.create(dir);
  assert.strictEqual(c.data.prefs.startWithWindows, false);
  assert.strictEqual(c.data.prefs.target, "auto");
  assert.strictEqual(c.data.prefs.audioTrack, "auto");
  // configurações da versão antiga viram o automático
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), "fd-"));
  fs.writeFileSync(path.join(d2, "config.json"), JSON.stringify({ prefs: { target: "cut", videoTrack: "2", audioTrack: 2, globalPalette: true }, items: { a: { target: "sel", sounds: [] } } }));
  const c2 = Config.create(d2);
  assert.strictEqual(c2.data.prefs.target, "auto"); assert.strictEqual(c2.data.prefs.audioTrack, "auto");
  assert.ok(!("videoTrack" in c2.data.prefs) && !("globalPalette" in c2.data.prefs) && !("target" in c2.data.items.a));
  assert.strictEqual(c.data.prefs.volumeDb, -6);
  assert.strictEqual(c.data.prefs.trimSilence, true);
});
t("seções dos favoritos viram pastas de presets (uma vez só)", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "fd-"));
  fs.writeFileSync(path.join(d, "config.json"), JSON.stringify({ items: { "p:1": { section: "Kill" }, "p:2": { section: "Kill" }, "e:v:Blur": { section: "Texto" }, "p:3": {} } }));
  const c = Config.create(d);
  assert.deepStrictEqual(c.data.pbins.map((b) => [b.name, b.parent, b.ids.join(",")]), [["Kill", null, "p:1,p:2"], ["Texto", null, "e:v:Blur"]]);
  assert.strictEqual(c.data.items["p:1"].section, "Kill"); // nada é apagado
  c.data.pbins = []; c.save(true);
  assert.deepStrictEqual(Config.create(d).data.pbins, []); // já migrado: não volta
  assert.deepStrictEqual(Config.create(fs.mkdtempSync(path.join(os.tmpdir(), "fd-"))).data.pbins, []);
});
t("acha os presets em qualquer pasta Documentos (OneDrive, Beta, várias versões)", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "fd-docs-"));
  const mk = (rel) => { const f = path.join(root, rel, presets.PRESET_FILE); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, "<x/>"); return f; };
  mk("OneDrive/Documentos/Adobe/Premiere Pro/24.0/Profile-davi");
  const novo = mk("OneDrive/Documentos/Adobe/Premiere Pro/25.0/Profile-davi");
  mk("OneDrive/Documentos/Adobe/Premiere Pro (Beta)/9.0/Profile-davi");
  const found = presets.findPresetFiles([path.join(root, "OneDrive", "Documentos")]);
  assert.strictEqual(found.length, 3);
  assert.strictEqual(found[0].file, novo);
  const longe = mk("D/Edição/coisas/Premiere Pro/26.0/Profile-x");
  mk("D/.escondido/Premiere Pro/1.0/Profile-y");
  const deep = presets.deepSearch(path.join(root, "D"));
  assert.deepStrictEqual(deep.map((d) => d.file), [longe]);
});
t("Preset Pilot: traz favoritos e teclas pelo nome, mesmo tipo", () => {
  const pp = require(path.join(app, "presetpilot"));
  const d = { presets: [
    { name: "zoom teste 120", kind: "preset", favorite: true, trigger: { alt: true, key: "1" } },
    { name: "Tremor Teste", kind: "preset", favorite: false, trigger: { key: "5" } },
    { name: "Cross Dissolve", kind: "transition", favorite: true },
    { name: "Gaussian Blur", kind: "videoEffect", favorite: true },
    { name: "Sumiu", kind: "preset", favorite: true },
    { name: "Nada", kind: "preset", favorite: false, trigger: null }
  ] };
  const r = pp.match(d, lib.presets);
  const z = lib.presets.find((p) => p.name === "Zoom Teste 120").id, tr = lib.presets.find((p) => p.name === "Tremor Teste").id;
  assert.deepStrictEqual(r.fav, [z, "t:v:Cross Dissolve", "e:v:Gaussian Blur"]);
  assert.deepStrictEqual(r.keys.map((k) => [k.id, k.key]), [[tr, "5"], [z, "Alt+1"]]);
  assert.deepStrictEqual(r.missing, ["Sumiu"]);
});
t("atualizações: compara versões", () => {
  const { newer } = require(path.join(app, "updater"));
  assert.ok(newer("v0.1.3", "0.1.2") && newer("0.2.0", "0.1.9") && newer("1.0.0", "0.9.9"));
  assert.ok(!newer("v0.1.2", "0.1.2") && !newer("0.1.1", "0.1.2"));
});
t("teclas: nomes, códigos do Windows, migração e aviso do que a tecla fazia no Premiere", () => {
  const K = require(path.join(app, "keys"));
  assert.strictEqual(K.normalize("alt + 2"), "Alt+2");
  assert.strictEqual(K.normalize("Shift+Space"), "Shift+Espaço");
  assert.strictEqual(K.normalize("shift+ctrl+k"), "Ctrl+Shift+K");
  assert.strictEqual(K.normalize("Backspace"), "");
  assert.strictEqual(K.normalize("Delete"), "");
  assert.deepStrictEqual(K.toVk("Alt+2"), [0x32, K.ALT]);
  assert.deepStrictEqual(K.toVk("Shift+Espaço"), [0x20, K.SHIFT]);
  assert.strictEqual(K.fromVk(0x30, 0), "0");
  assert.strictEqual(K.fromVk(0x74, K.CTRL), "Ctrl+F5");
  // config antiga (ForeverDeck 01..20 com a tecla do Preset Pilot anotada) vira tecla de verdade; a busca ganha Shift+Espaço
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fdk-"));
  fs.writeFileSync(path.join(dir, "config.json"), JSON.stringify({ slots: { 1: "p:a", 2: "p:b", 3: "p:c" }, items: { "p:a": { oldKey: "2" }, "p:b": { oldKey: "Alt+1" }, "p:c": {} } }));
  const c = Config.create(dir).data;
  assert.deepStrictEqual(c.keys, { "2": "p:a", "Alt+1": "p:b", "Shift+Espaço": "busca" });
  assert.ok(!Object.values(c.keys).includes("p:c"));
  // nunca inventa tecla: a 1 fica de fora
  assert.ok(!c.keys["1"]);
  const kys = require(path.join(app, "kys"));
  const sample = '<item.1 Version="1"><virtualkey>2147483698</virtualkey><modifier.ctrl>false</modifier.ctrl><modifier.alt>false</modifier.alt><modifier.shift>false</modifier.shift><commandname>cmd.multicam.choosenocut.camera2</commandname></item.1>' +
    '<item.2 Version="1"><virtualkey>1</virtualkey><modifier.ctrl>false</modifier.ctrl><modifier.alt>false</modifier.alt><modifier.shift>true</modifier.shift><commandname>cmd.transport.play.fat</commandname></item.2>' +
    '<item.3 Version="1"><commandname>cmd.search.openintimeline</commandname></item.3>';
  const l = kys.parse(sample);
  assert.deepStrictEqual(l.map((x) => x.combo), ["2", "Shift+Espaço"]);
  assert.strictEqual(kys.pretty(l[0].cmd), "Câmera 2 do multicam");
});
// ---------- aplicar: o app prepara e chama uma macro só no ajudante ----------
const { Applier } = require(path.join(app, "apply"));
function fakeRun(scn) {
  const sent = [];
  const helper = { cmd: async (c, a) => {
    a = a || {}; sent.push({ c, a });
    if (c === "cursor") return { x: 5, y: 5 };
    if (c === "premiere") return { found: true, hwnd: "1", x: 0, y: 0, w: 1920, h: 1080 };
    if (c === "macro") return scn.macro ? scn.macro(a) : { ok: true, ms: 300, steps: [], fx: [630, 84, 919, 620], ec: [12, 84, 625, 622], syo: 52 };
    return {};
  } };
  let calls = 0;
  const bridge = { call: async function (fn) {
    if (fn === "fd_target") return scn.noTarget ? { ok: false, err: "Não há clipe na agulha." } : { ok: true, name: "c", track: "V1", comps: 2, keys: 0, sig: "a", start: 1, count: scn.count || 1 };
    if (fn === "fd_pickOne") { calls = 0; scn.picks = (scn.picks || []).concat([arguments[1][0]]); return { ok: true, name: "c", comps: 2, keys: 0, sig: "a", start: 1 + arguments[1][0] * 5 }; }
    if (fn === "fd_reselect") { scn.reselected = true; return { ok: true }; }
    if (fn === "fd_sigsAll") { if (!scn.sigs) return { ok: false }; scn.sigCalls = (scn.sigCalls || 0) + 1; return scn.sigs(scn.sigCalls); }
    calls++; const ch = typeof scn.changes === "function" ? scn.changes(calls) : scn.changes; return { ok: true, comps: 2, keys: ch ? 3 : 0, sig: ch ? "b" : "a" };
  } };
  const config = { data: { prefs: JSON.parse(JSON.stringify(Config.DEFAULTS.prefs)) }, saved: 0, save() { this.saved++; } };
  const ap = new Applier({ helper, bridge, config, screen: { getDisplayNearestPoint: () => ({ scaleFactor: 1 }), screenToDipPoint: (p) => p }, shotsDir: fs.mkdtempSync(path.join(os.tmpdir(), "fd-shots-")) });
  return { ap, sent, config };
}
const preset = lib.presets.find((p) => p.name === "Zoom Teste 120");
const pr = [];
pr.push((async () => {
  // vários clipes selecionados: um por vez (o Effect Controls só mostra um), e a seleção volta inteira
  const scn = { changes: true, count: 3 }, r = fakeRun(scn);
  const res = await r.ap.apply(preset, lib, {});
  assert.strictEqual(r.sent.filter((x) => x.c === "macro").length, 3);
  assert.deepStrictEqual(scn.picks, [0, 1, 2]); assert.ok(scn.reselected);
  assert.deepStrictEqual(res.starts, [1, 6, 11]); assert.ok(!res.warn);
})());
pr.push((async () => {
  // vários clipes, jeito rápido: uma macro "sel" e o Premiere aplica em todos; 1 passo no histórico
  const tl = { ok: true, ms: 300, steps: [], fx: [630, 84, 919, 620], ec: [12, 84, 625, 622], syo: 52, tl: [58, 631, 1846, 1006] };
  const scn = { count: 2, changes: true, macro: () => tl, sigs: (n) => ({ ok: true, list: n === 1 ? ["2:0:a", "2:0:a"] : ["3:0:b", "3:0:b"], starts: [1, 6], others: 4 }) }, r = fakeRun(scn);
  await r.ap.apply(preset, lib, {}); // 1ª vez: aprende a timeline (tl) do jeito seguro
  scn.sigCalls = 0; scn.picks = []; r.sent.length = 0;
  const res = await r.ap.apply(preset, lib, {});
  const ms = r.sent.filter((x) => x.c === "macro");
  assert.strictEqual(ms.length, 1); assert.strictEqual(ms[0].a.mode, "sel"); assert.strictEqual(ms[0].a.selN, 2);
  assert.ok(res.fast); assert.strictEqual(res.hist, 1); assert.deepStrictEqual(res.starts, [1, 6]); assert.deepStrictEqual(scn.picks, []);
  // só um mudou: o outro vai do jeito seguro
  const s2 = { count: 2, changes: true, macro: () => tl, sigs: (n) => ({ ok: true, list: n === 1 ? ["2:0:a", "2:0:a"] : ["3:0:b", "2:0:a"], starts: [1, 6], others: 4 }) }, r2 = fakeRun(s2);
  await r2.ap.apply(preset, lib, {}); s2.sigCalls = 0; s2.picks = [];
  const res2 = await r2.ap.apply(preset, lib, {});
  assert.deepStrictEqual(s2.picks, [1]); assert.strictEqual(res2.hist, 2);
  // caiu num clipe fora da seleção: desfaz (Ctrl+Z) e para, sem aplicar de novo
  const s3 = { count: 2, changes: true, macro: () => tl, sigs: (n) => ({ ok: true, list: ["2:0:a", "2:0:a"], starts: [1, 6], others: n === 1 ? 4 : 5 }) }, r3 = fakeRun(s3);
  await r3.ap.apply(preset, lib, {}); s3.sigCalls = 0; s3.picks = []; r3.sent.length = 0;
  await assert.rejects(r3.ap.apply(preset, lib, {}), /desfiz/);
  assert.ok(r3.sent.some((x) => x.c === "keys" && x.a.combo === "ctrl+z")); assert.deepStrictEqual(s3.picks, []);
  // não achou clipe selecionado na tela: volta para um por vez
  const s4 = { count: 2, changes: true, macro: (a) => a.mode === "sel" ? { ok: false, stage: "sel", error: "sel", steps: [] } : tl, sigs: () => ({ ok: true, list: ["2:0:a", "2:0:a"], starts: [1, 6], others: 4 }) }, r4 = fakeRun(s4);
  await r4.ap.apply(preset, lib, {}); s4.picks = [];
  const res4 = await r4.ap.apply(preset, lib, {});
  assert.deepStrictEqual(s4.picks, [0, 1]); assert.ok(!res4.fast); assert.strictEqual(res4.hist, 2);
  console.log("ok - vários clipes: jeito rápido, parcial, clipe errado desfeito, volta para um por vez");
  n++;
})());
pr.push((async () => {
  // preset arrastado do ForeverDeck e solto na timeline: macro no ponto, sem mexer na seleção, e confere o clipe
  const tl = { ok: true, ms: 300, steps: [], fx: [630, 84, 919, 620], ec: [12, 84, 625, 622], syo: 52, tl: [58, 631, 1846, 1006] };
  const scn = { macro: () => tl }, r = fakeRun(scn);
  let polls = 0;
  const call0 = r.ap.bridge.call;
  r.ap.bridge.call = async function (fn) {
    if (fn === "fd_drop0") { scn.d0 = true; return { ok: true, n: 9 }; }
    if (fn === "fd_drop1") { polls++; return { ok: true, list: polls < 2 ? [] : [{ name: "clip 2", start: 6, audio: false, track: "V1" }, { name: "clip 2", start: 6, audio: true, track: "A1" }] }; }
    if (fn === "fd_target") throw new Error("não deveria escolher alvo");
    return call0.apply(this, arguments);
  };
  const res = await r.ap.apply(preset, lib, { at: { x: 700, y: 800 } });
  const m = r.sent.filter((x) => x.c === "macro");
  assert.strictEqual(m.length, 1); assert.strictEqual(m[0].a.mode, "pt"); assert.strictEqual(m[0].a.tx, 700); assert.strictEqual(m[0].a.ty, 800); assert.strictEqual(m[0].a.inTl, 1);
  assert.ok(scn.d0 && res.drop); assert.strictEqual(res.hist, 1); assert.deepStrictEqual(res.starts, [6]); assert.strictEqual(res.target.name, "clip 2");
  // fora da timeline guardada: não aplica nada
  r.sent.length = 0;
  await assert.rejects(r.ap.apply(preset, lib, { at: { x: 700, y: 300 } }), /timeline/);
  assert.ok(!r.sent.some((x) => x.c === "macro"));
  // fora da janela do Premiere: também não
  await assert.rejects(r.ap.apply(preset, lib, { at: { x: 5000, y: 300 } }), /timeline/);
  // nada mudou: avisa e não diz que aplicou
  polls = -100;
  const res2 = await r.ap.apply(preset, lib, { at: { x: 700, y: 800 } });
  assert.ok(res2.unchanged && /confirmar/.test(res2.warn));
  console.log("ok - soltar preset num clipe da timeline: no ponto, conferido, nada fora da timeline");
  n++;
})());
pr.push((async () => {
  // som junto: entra logo depois da macro, ANTES da conferência do clipe; arrastado, o arquivo fica pronto antes da macro
  const order = [], r = fakeRun({ changes: true });
  const h0 = r.ap.helper.cmd; r.ap.helper.cmd = async (c, a) => { if (c === "macro") order.push("macro"); return h0(c, a); };
  const b0 = r.ap.bridge.call; r.ap.bridge.call = async function (fn) { if (fn === "fd_comps") order.push("confere"); return b0.apply(this, arguments); };
  await r.ap.apply(preset, lib, { prepare: async () => order.push("prepara"), early: async () => order.push("som") });
  assert.deepStrictEqual(order.slice(0, 4), ["prepara", "macro", "som", "confere"]);
  const o2 = [], r2 = fakeRun({ macro: () => ({ ok: true, ms: 300, steps: [], fx: [630, 84, 919, 620], ec: [12, 84, 625, 622], syo: 52, tl: [58, 631, 1846, 1006] }) });
  const h2 = r2.ap.helper.cmd; r2.ap.helper.cmd = async (c, a) => { if (c === "macro") o2.push("macro"); return h2(c, a); };
  const c2 = r2.ap.bridge.call; r2.ap.bridge.call = async function (fn) { if (fn === "fd_drop0") return { ok: true, n: 1 }; if (fn === "fd_drop1") return { ok: true, list: [{ name: "c", start: 2, audio: false, track: "V1" }] }; return c2.apply(this, arguments); };
  await r2.ap.apply(preset, lib, { at: { x: 700, y: 800 }, preload: async () => o2.push("arquivo"), early: async () => o2.push("som cedo") });
  assert.deepStrictEqual(o2, ["arquivo", "macro"], "arrastado: arquivo antes, som só depois de saber o clipe");
  // diagnóstico: só as 20 últimas pastas; outras coisas da pasta ficam
  const { pruneShots } = require("../app/lib/apply");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "fd-prune-"));
  for (let i = 0; i < 25; i++) { const f = path.join(d, "2026-12-20T10-00-" + String(i).padStart(2, "0") + "-000Z"); fs.mkdirSync(f); fs.writeFileSync(path.join(f, "passos.json"), "{}"); fs.writeFileSync(path.join(f, "tela.png"), "x"); }
  fs.writeFileSync(path.join(d, "teclas.log"), "x"); fs.mkdirSync(path.join(d, "minha pasta"));
  const k = path.join(d, "2026-12-20T10-00-00-000Z"); fs.writeFileSync(path.join(k, "outro.txt"), "x");
  pruneShots(d, 20);
  const left = fs.readdirSync(d).sort();
  assert.ok(left.includes("teclas.log") && left.includes("minha pasta") && fs.existsSync(path.join(k, "outro.txt")), "só apaga o que o app criou");
  assert.strictEqual(left.filter((x) => /Z$/.test(x)).length, 21); // 20 + a que tinha outro arquivo dentro
  console.log("ok - som logo depois do preset; arrastado, arquivo antes; diagnóstico com só as últimas 20");
  n++;
})());
pr.push((async () => {
  // transição arrastada e solta num corte: última linha da busca, confere qual entrou, desfaz se for outra
  const tl = { ok: true, ms: 300, steps: [], fx: [630, 84, 919, 620], ec: [12, 84, 625, 622], syo: 52, tl: [58, 631, 1846, 1006] };
  const mk = (scn) => { const r = fakeRun({ macro: (a) => Object.assign({}, tl, { batem: scn.batem || 1 }) }); const call0 = r.ap.bridge.call; r.ap.bridge.call = async function (fn) {
    if (fn === "fd_tr0") return { ok: true, n: 1, can: scn.can !== false };
    if (fn === "fd_tr1") {
      // depois do Ctrl+Z do app, a transição sai; na tentativa seguinte (nth), entra a da lista daquela tentativa
      const ms = r.sent.filter((x) => x.c === "macro"), lastM = r.sent.lastIndexOf(ms[ms.length - 1]);
      if (r.sent.slice(lastM).some((x) => x.c === "keys" && x.a.combo === "ctrl+z")) return { ok: true, fps: 60, list: [] };
      const nth = (ms[ms.length - 1].a.nth) || 0;
      return { ok: true, fps: 60, list: scn.tries ? scn.tries[nth] : scn.list };
    }
    if (fn === "fd_trFrames") { scn.framesCall = arguments[1]; return { ok: true, exact: true }; }
    return call0.apply(this, arguments); }; return r; };
  const tr = { id: "t:v:Cross Dissolve", name: "Cross Dissolve", audio: false };
  const s1 = { list: [{ name: "Cross Dissolve", start: 10, end: 10.5, audio: false, track: 1 }] }, r1 = mk(s1);
  const res = await r1.ap.apply(tr, lib, { at: { x: 700, y: 800 }, tr: { name: "Cross Dissolve", frames: 8 } });
  const m = r1.sent.filter((x) => x.c === "macro")[0];
  assert.strictEqual(m.a.idx, -1); assert.strictEqual(m.a.mode, "pt"); assert.strictEqual(m.a.name, "Cross Dissolve");
  assert.strictEqual(res.target.track, "V2"); assert.strictEqual(res.frames, 8); assert.deepStrictEqual(s1.framesCall, [false, 1, 10, 10.5, 8]);
  // entrou outra: Ctrl+Z e para
  const s2 = { list: [{ name: "Dip to Black", start: 10, end: 11, audio: false, track: 0 }] }, r2 = mk(s2);
  await assert.rejects(r2.ap.apply(tr, lib, { at: { x: 700, y: 800 }, tr: { name: "Cross Dissolve" } }), /desfiz/);
  assert.ok(r2.sent.some((x) => x.c === "keys" && x.a.combo === "ctrl+z"));
  assert.strictEqual(r2.sent.filter((x) => x.c === "macro").length, 1, "uma linha só: não tenta outra");
  // duas linhas com o mesmo nome: a 1ª era outra (desfaz), a 2ª é a certa
  const s4 = { batem: 2, tries: [[{ name: "Dip to Black", start: 10, end: 11, audio: false, track: 0 }], [{ name: "Cross Dissolve", start: 10, end: 10.5, audio: false, track: 0 }]] }, r4 = mk(s4);
  const res4 = await r4.ap.apply(tr, lib, { at: { x: 700, y: 800 }, tr: { name: "Cross Dissolve" } });
  const m4 = r4.sent.filter((x) => x.c === "macro");
  assert.ok(res4.ok); assert.strictEqual(m4.length, 2); assert.strictEqual(m4[0].a.nth, 0); assert.strictEqual(m4[1].a.nth, 1);
  // Premiere sem como conferir: não aplica
  const r3 = mk({ can: false, list: [] });
  await assert.rejects(r3.ap.apply(tr, lib, { at: { x: 700, y: 800 }, tr: { name: "Cross Dissolve" } }), /conferir/);
  assert.ok(!r3.sent.some((x) => x.c === "macro"));
  assert.strictEqual(m.a.minRows, 3); assert.strictEqual(m.a.exactRows, 3);
  console.log("ok - soltar transição num corte: última linha, conferida, outra é desfeita");
  n++;
})());
{
  // achar o clipe pela metade dá o mesmo que ler um por um, com buracos, clipes de 1 quadro e trilha fora de ordem
  const vm = require("vm"), ctx = vm.createContext({ app: { version: "26" }, $: {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "panel", "jsx", "host.jsx"), "utf8"), ctx);
  let reads = 0, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mk = (n) => { const c = { numItems: 0 }; let t = 0; for (let i = 0; i < n; i++) { t += rnd() < 0.3 ? Math.floor(rnd() * 90) / 60 : 0; const d = Math.max(1, Math.floor(rnd() * 200)) / 60, s = t, e = t + d; c[i] = { id: i, start: { get seconds() { reads++; return s; } }, end: { seconds: e } }; t = e; c.numItems++; } return { clips: c, end: t }; };
  for (const n of [0, 1, 2, 3, 50, 458]) {
    const tr = mk(n); if (n === 50) { const x = tr.clips[10]; tr.clips[10] = tr.clips[30]; tr.clips[30] = x; }
    for (let q = 0; q < 300; q++) {
      const at = q % 3 && n ? tr.clips[Math.floor(rnd() * n)].start.seconds + (q % 3 - 1) * 0.005 : rnd() * (tr.end + 1);
      for (const so of [true, false]) { if (n === 50) continue; assert.strictEqual(ctx.fd_clipAt(tr, at, 1 / 120, so), ctx.fd_clipScan(tr, at, 1 / 120, so), n + " clipes em " + at); }
    }
    if (n === 458) { reads = 0; ctx.fd_clipAt(tr, tr.end / 2, 1 / 120, true); assert.ok(reads < 15, "leu " + reads); }
  }
  console.log("ok - achar o clipe na agulha lê poucos clipes e dá o mesmo resultado");
  n++;
}
pr.push((async () => {
  // 1) caminho feliz: uma macro só, com a linha certa e o modo Effect Controls; posições guardadas
  const r = fakeRun({ changes: true });
  const ok = await r.ap.apply(preset, lib, {});
  const m = r.sent.filter((x) => x.c === "macro");
  assert.strictEqual(m.length, 1, "uma macro só");
  assert.strictEqual(m[0].a.mode, "ec"); assert.strictEqual(m[0].a.name, preset.name); assert.strictEqual(m[0].a.hwnd, "1");
  assert.strictEqual(m[0].a.idx, visibleRows(lib, preset.name).findIndex((x) => x.id === preset.id));
  assert.ok(ok.ok && !ok.warn, "deveria aplicar sem aviso: " + ok.warn);
  assert.deepStrictEqual(r.config.data.prefs.layout.fx, [630, 84, 919, 620]);
  assert.deepStrictEqual(r.config.data.prefs.searchClick, { x: 60, y: 52 });
  assert.ok(!r.sent.some((x) => ["keys", "text", "textBackspace", "click", "drag"].includes(x.c)), "o app não manda tecla nem clique solto");
  // 2) segunda vez: manda as posições guardadas para a macro não procurar de novo
  await r.ap.apply(preset, lib, {});
  const m2 = r.sent.filter((x) => x.c === "macro")[1];
  assert.deepStrictEqual(m2.a.fx, [630, 84, 919, 620]); assert.deepStrictEqual(m2.a.ec, [12, 84, 625, 622]); assert.strictEqual(m2.a.syo, 52);
  // 3) a macro parou (ex.: diálogo aberto): vira erro com a mensagem dela
  const r3 = fakeRun({ macro: () => ({ ok: false, stage: "start", error: "PAROU: tem uma janela aberta no Premiere (diálogo)", steps: [] }) });
  await assert.rejects(r3.ap.apply(preset, lib, {}), /diálogo/);
  // 4) sem Effect Controls: erro, e as posições guardadas continuam (um tropeço não pode obrigar a procurar tudo de novo)
  const r4 = fakeRun({ macro: () => ({ ok: false, stage: "ec", error: "O painel Effect Controls precisa estar aberto", steps: [] }) });
  r4.config.data.prefs.layout = { win: "1920x1080", fx: [1, 1, 2, 2], ec: [3, 3, 4, 4] };
  await assert.rejects(r4.ap.apply(preset, lib, {}), /Effect Controls/);
  assert.deepStrictEqual(r4.config.data.prefs.layout.fx, [1, 1, 2, 2]);
  // 5) clipe não mudou: aviso, não erro, e nada de tentar de novo
  const r5 = fakeRun({ changes: false });
  const ok5 = await r5.ap.apply(preset, lib, {});
  assert.ok(ok5.ok && /confirmar/.test(ok5.warn));
  assert.strictEqual(r5.sent.filter((x) => x.c === "macro").length, 1, "tentou de novo sozinho");
  // 6) sem clipe: para antes de mexer no Premiere
  const r6 = fakeRun({ noTarget: true });
  await assert.rejects(r6.ap.apply(preset, lib, {}), /clipe/);
  assert.ok(!r6.sent.some((x) => x.c === "macro" || x.c === "focus"));
  // 7) som não pode ser preparado: nenhuma macro
  const r7 = fakeRun({ changes: true });
  await assert.rejects(r7.ap.apply(preset, lib, { prepare: async () => { throw new Error("Não apliquei nada: faixa"); } }), /Não apliquei nada/);
  assert.ok(!r7.sent.some((x) => x.c === "macro"));
  // 8) tamanho da janela mudou: não usa as posições guardadas
  const r8 = fakeRun({ changes: true });
  r8.config.data.prefs.layout = { win: "1280x720", fx: [1, 1, 2, 2], ec: [3, 3, 4, 4] };
  await r8.ap.apply(preset, lib, {});
  assert.ok(!r8.sent.find((x) => x.c === "macro").a.fx);
  console.log("ok - aplicar: uma macro só, posições guardadas, para em diálogo/sem Effect Controls/sem clipe");
  n++;
})());
// o ajudante: trava e macro no código (Backspace/Delete bloqueados, trava em todo comando de entrada)
(() => {
  const cs = fs.readFileSync(path.join(__dirname, "..", "helper", "Helper.cs"), "utf8");
  assert.ok(/tecla bloqueada por segurança/.test(cs));
  for (const c of ["keys", "text", "textBackspace", "click", "drag"]) assert.ok(new RegExp('case "' + c + '": Guarded\\(').test(cs), c + " sem trava");
  const mac = cs.slice(cs.indexOf("static class Macro"));
  assert.ok(!/count:\s*2|MouseBtn\(0x02\); Program\.MouseBtn\(0x04\); Program\.MouseBtn\(0x02\)/.test(mac), "duplo clique na macro");
  // toda tecla da macro tem a trava (G) pouco antes, no mesmo trecho
  const re = /Program\.(Keys|TypeText|TextBackspace)\(/g; let mm, nk = 0;
  while ((mm = re.exec(mac))) { nk++; const before = mac.slice(Math.max(0, mm.index - 160), mm.index); assert.ok(/\bG\(/.test(before), "tecla na macro sem trava logo antes: " + mac.slice(mm.index, mm.index + 40)); }
  assert.ok(nk >= 5);
  // tecla de painel (Shift+número) só pelo PanelKey, que confere que não há campo de texto em foco
  assert.ok(!/Program\.Keys\("shift\+[0-9]"\)/.test(mac), "Shift+número sem conferir campo de texto");
  assert.ok(/if \(Caret\(\)\) throw new Stop/.test(mac));
  console.log("ok - ajudante: trava antes de cada tecla da macro, sem duplo clique");
  n++;
})();
// atalhos dos painéis: lê o conjunto ativo das preferências e confere Shift+3/5/7 só no contexto global
(() => {
  const os = require("os"), kys = require("../app/lib/kys");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fdk-")); fs.mkdirSync(path.join(dir, "Win"));
  const pf = path.join(dir, "Effect Presets and Custom Items.prfpset"); fs.writeFileSync(pf, "");
  const it = (n, vk, cmd, sh) => '<item.' + n + ' Version="1">\n<virtualkey>' + (2147483648 + vk.charCodeAt(0)) + '</virtualkey>\n<modifier.ctrl>false</modifier.ctrl>\n<modifier.alt>false</modifier.alt>\n<modifier.shift>' + (sh === false ? "false" : "true") + '</modifier.shift>\n<commandname>' + cmd + '</commandname>\n</item.' + n + '>';
  const kfile = (g, other) => '<?xml version="1.0"?><PremiereData><shortcuts Version="5"><context.timeline Version="1">' + (other || "") + '</context.timeline><context.global Version="1">' + g + "</context.global></shortcuts></PremiereData>";
  fs.writeFileSync(path.join(dir, "Adobe Premiere Pro Prefs"), "<x><FE.Prefs.Shortcuts.Filename>[Custom].kys</FE.Prefs.Shortcuts.Filename></x>");
  fs.writeFileSync(path.join(dir, "Win", "[Custom].kys"), kfile(it(1, "3", "uif.window.Timelines") + it(2, "5", "uif.window.Effect Controls") + it(3, "7", "uif.window.Effects")));
  let r = kys.panelCheck(pf); assert.ok(r.known && r.ok, "padrão deveria passar");
  // Shift+7 em outro comando; o Shift+7 do Effects só num contexto que não é o global não vale
  fs.writeFileSync(path.join(dir, "Win", "[Custom].kys"), kfile(it(1, "3", "uif.window.Timelines") + it(2, "5", "uif.window.Effect Controls") + it(3, "7", "uif.window.Media Browser") + it(4, "8", "uif.window.Effects"), it(9, "7", "uif.window.Effects")));
  r = kys.panelCheck(pf); assert.ok(r.known && !r.ok);
  const e7 = r.rows.find((x) => x.combo === "Shift+7"); assert.ok(!e7.ok && /Media Browser/.test(e7.why), e7.why);
  assert.ok(r.rows.find((x) => x.combo === "Shift+3").ok);
  // outro arquivo mais novo na pasta não engana: vale o que as preferências dizem
  fs.writeFileSync(path.join(dir, "Win", "outro.kys"), kfile(""));
  assert.ok(!kys.panelCheck(pf).ok);
  // conjunto embutido padrão (sem arquivo) passa; sem arquivo de presets não dá para saber
  fs.writeFileSync(path.join(dir, "Adobe Premiere Pro Prefs"), "<x><FE.Prefs.Shortcuts.Filename>Adobe Premiere Pro Default.kys</FE.Prefs.Shortcuts.Filename></x>");
  assert.ok(kys.panelCheck(pf).ok);
  assert.ok(!kys.panelCheck("").known);
  // Ctrl+Z / Ctrl+Shift+Z: só agrupa quando são mesmo Desfazer e Refazer
  const ck = (n, cmd, sh) => it(n, "z", cmd, sh).replace("<modifier.ctrl>false", "<modifier.ctrl>true");
  assert.deepStrictEqual(kys.undoCheck(pf), { undo: true, redo: true }, "conjunto padrão embutido");
  fs.writeFileSync(path.join(dir, "Adobe Premiere Pro Prefs"), "<x><FE.Prefs.Shortcuts.Filename>[Custom].kys</FE.Prefs.Shortcuts.Filename></x>");
  fs.writeFileSync(path.join(dir, "Win", "[Custom].kys"), kfile(ck(1, "cmd.edit.undo", false) + ck(2, "cmd.edit.redo")));
  assert.deepStrictEqual(kys.undoCheck(pf), { undo: true, redo: true });
  fs.writeFileSync(path.join(dir, "Win", "[Custom].kys"), kfile(ck(1, "cmd.edit.undo", false) + ck(2, "cmd.sequence.razorateditline")));
  assert.deepStrictEqual(kys.undoCheck(pf), { undo: true, redo: false }, "Ctrl+Shift+Z com outra função: não refaz agrupado");
  fs.writeFileSync(path.join(dir, "Win", "[Custom].kys"), kfile(ck(2, "cmd.edit.redo")));
  assert.deepStrictEqual(kys.undoCheck(pf), { undo: false, redo: true }, "sem Ctrl+Z = Desfazer: não agrupa nada");
  assert.deepStrictEqual(kys.undoCheck(""), { undo: false, redo: false });
  console.log("ok - atalhos dos painéis: Shift+3/5/7 conferidos no conjunto ativo do Premiere");
  n++;
})();
t("cópia automática: uma por dia, nunca vazia, nunca por cima da achada, só apaga as próprias", () => {
  const B = require(path.join(app, "backup"));
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "fdbk-")), def = path.join(base, "Cópias");
  const P = { backupAuto: true, backupDir: "" };
  let cfg = { foreverdeck: 1, at: "x", prefs: {}, keys: { "Shift+Espaço": "busca" }, favorites: {}, items: {}, sbins: [], pbins: [] };
  let day = new Date(2026, 11, 20, 12);
  const bk = B.create({ payload: () => Object.assign({}, cfg, { at: new Date().toISOString() }), prefs: () => P, def, now: () => day });
  assert.ok(!bk.save().ok, "configuração vazia (PC novo) não vira cópia");
  assert.ok(!fs.existsSync(def));
  cfg.keys = { "1": "p:x", "Shift+Espaço": "busca" };
  const r1 = bk.save(); assert.ok(r1.ok && /ForeverDeck 2026-12-20\.json$/.test(r1.file));
  assert.ok(bk.save().same, "nada mudou: não escreve de novo");
  // outro arquivo qualquer na pasta: nunca é tocado
  fs.writeFileSync(path.join(def, "minhas notas.txt"), "oi"); fs.writeFileSync(path.join(def, "ForeverDeck velho.json"), "{}");
  for (let i = 1; i <= 70; i++) { day = new Date(2026, 11, 20 + i, 12); cfg.favorites = { ["p:" + i]: i }; assert.ok(bk.save().ok); }
  const left = fs.readdirSync(def);
  assert.strictEqual(left.filter((f) => B.RE.test(f)).length, 60, "ficam as 60 mais recentes");
  assert.ok(left.includes("minhas notas.txt") && left.includes("ForeverDeck velho.json"), "só apaga as cópias que o app criou");
  assert.ok(!left.includes("ForeverDeck 2026-12-20.json") && left.includes("ForeverDeck 2027-02-28.json"));
  // PC novo: acha a mais nova com algo dentro; "Agora não" protege ela (a de hoje vai com outro nome)
  const f = bk.findOld(); assert.ok(f && /2027-02-28/.test(f.file) && f.favs === 1 && f.keys === 1);
  bk.keep(f.file); bk.reset(); cfg.favorites = { "p:novo": 1 };
  const r2 = bk.save(); assert.ok(/2027-02-28 b\.json$/.test(r2.file), r2.file);
  assert.ok(JSON.parse(fs.readFileSync(f.file, "utf8")).favorites["p:70"], "a cópia achada ficou intacta");
  // desligado: só salva quando pedido
  P.backupAuto = false; cfg.favorites = { "p:outro": 1 }; assert.ok(!bk.save().ok); assert.ok(bk.save(true).ok);
  fs.rmSync(base, { recursive: true, force: true });
});
pr.push((async () => {
  // efeito arrastado: confere só o que entrou agora (o clipe já tinha o mesmo efeito antes)
  const tl = { ok: true, ms: 300, steps: [], fx: [630, 84, 919, 620], ec: [12, 84, 625, 622], syo: 52, tl: [58, 631, 1846, 1006], batem: 1 };
  const base = ["Motion", "Opacity", "Time Remapping", "Gaussian Blur"];
  const mk = (after) => { const r = fakeRun({ macro: () => tl }); const c0 = r.ap.bridge.call; r.ap.bridge.call = async function (fn) {
    if (fn === "fd_drop0") return { ok: true, n: 1 };
    if (fn === "fd_drop1") { const undone = r.sent.some((x) => x.c === "keys" && x.a.combo === "ctrl+z"); return { ok: true, list: undone ? [] : [{ name: "c", start: 2, audio: false, track: "V1", fx: base.concat(after), n0: 4 }] }; }
    return c0.apply(this, arguments); }; return r; };
  const fx = { id: "e:v:Gaussian Blur", name: "Gaussian Blur", audio: false };
  const r1 = mk(["Lumetri Color"]);
  await assert.rejects(r1.ap.apply(fx, lib, { at: { x: 700, y: 800 }, fx: { name: "Gaussian Blur" } }), /Entrou outro efeito \(Lumetri Color\), então desfiz/);
  const r2 = mk(["Gaussian Blur"]);
  const ok2 = await r2.ap.apply(fx, lib, { at: { x: 700, y: 800 }, fx: { name: "Gaussian Blur" } });
  assert.ok(ok2.ok && !r2.sent.some((x) => x.c === "keys" && x.a.combo === "ctrl+z"));
  console.log("ok - efeito arrastado: confere só o que entrou agora, mesmo com o mesmo efeito já no clipe");
  n++;
})());
t("mensagens de erro simples, sem perder a técnica", () => {
  const { friendly } = require("../app/lib/friendly");
  const a = friendly("nenhum clipe selecionado à vista na timeline");
  assert.ok(/Role a Timeline/.test(a.msg) && a.detail === "nenhum clipe selecionado à vista na timeline");
  const b = friendly("Apliquei em 2 de 5 clipes e parei: Object reference not set to an instance of an object.");
  assert.ok(/^Apliquei em 2 de 5 clipes e parei: algo deu errado/.test(b.msg) && /Object reference/.test(b.detail));
  const c = "Não apliquei nada: o atalho Shift+5 do Premiere não está no padrão. Veja em Primeiros passos › Atalhos do Premiere.";
  assert.deepStrictEqual(friendly(c), { msg: c, detail: "" });
  const d = "Solte o preset em cima de um clipe na timeline do Premiere. Não apliquei nada.";
  assert.strictEqual(friendly(d).msg, d);
  assert.ok(/Tente de novo/.test(friendly("").msg));
});
Promise.all(pr).then(() => console.log(n + " testes passaram")).catch((e) => { console.error("FALHOU:", e.stack); process.exit(1); });
