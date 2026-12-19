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
  const r = sounds.merge(list, cache);
  assert.deepStrictEqual(Object.keys(r.fresh), [f]); assert.deepStrictEqual(r.pending, []);
  assert.strictEqual(list[0].startMs, 40);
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
// ---------- simulação do Premiere: nenhuma tecla que apaga, nunca ----------
const { Applier } = require(path.join(app, "apply"));
function fakeRun(scn) {
  const sent = [];
  let focused = false, lastCombo = "", dragged = false;
  const helper = { cmd: async (c, a) => {
    a = a || {}; sent.push({ c, a });
    if (c === "keys") lastCombo = a.combo;
    if (c === "drag") dragged = true;
    if (c === "guard") return { why: (scn.dialog && scn.dialog({ dragged })) ? "tem uma janela aberta no Premiere (diálogo)" : null };
    if (c === "cursor") return { x: 5, y: 5 };
    if (c === "premiere") return { found: true, hwnd: "1", x: 0, y: 0, w: 1920, h: 1080 };
    if (c === "locate" && a.before === a.after) { if (lastCombo === "shift+5") return { panel: scn.noEc ? [100, 100, 500, 700] : [520, 100, 900, 700] }; return { panel: [100, 100, 500, 700] }; }
    if (c === "locate") return { panel: [100, 100, 500, 700], bands: [{ y0: 185, y1: 195, y: 190, x0: 110, x1: 300 }, { y0: 205, y1: 215, y: 210, x0: 120, x1: 300 }] };
    if (c === "click") { if (a.count === 1) focused = scn.focus(a); return {}; }
    if (c === "cmp") {
      if (a.key === "pre") return { n: focused ? 12 : 0, box: focused ? [0, 0, 30, 3] : null };
      if (a.key === "blink") return { n: 0 };
      if (a.key === "field") return { n: scn.textShows ? 80 : 0 };
      if (a.key === "clr") return { n: 40 };
    }
    return {};
  } };
  let calls = 0;
  const bridge = { call: async (fn) => { if (fn === "fd_target") return { ok: true, name: "c", track: "V1", comps: 2, keys: 0, sig: "a", start: 1 }; calls++; const ch = typeof scn.changes === "function" ? scn.changes(calls) : scn.changes; return { ok: true, comps: 2, keys: ch ? 3 : 0, sig: ch ? "b" : "a" }; } };
  const config = { data: { prefs: JSON.parse(JSON.stringify(Config.DEFAULTS.prefs)) }, save() {} };
  const ap = new Applier({ helper, bridge, config, screen: { getDisplayNearestPoint: () => ({ scaleFactor: 1 }), screenToDipPoint: (p) => p }, shotsDir: fs.mkdtempSync(path.join(os.tmpdir(), "fd-shots-")) });
  return { ap, sent, config };
}
function noDanger(sent) {
  for (const x of sent) if (x.c === "keys" && /backspace|delete|del\b/i.test(x.a.combo)) throw new Error("tecla perigosa mandada: " + x.a.combo);
}
// só depois de conferir o foco: o índice do último "foco conferido" tem que vir antes de cada ctrl+a/texto/backspace de texto
function orderOk(sent) {
  let lastFocus = -1;
  sent.forEach((x, i) => {
    if (x.c === "cmp" && (x.a.key === "pre")) lastFocus = i;
    if (["keys", "text", "textBackspace", "click", "drag"].includes(x.c)) assert.ok(x.a.guard, x.c + " sem a trava do Premiere");
    if (x.c === "click") assert.notStrictEqual(x.a.count, 2, "duplo clique mandado");
    if ((x.c === "keys" && /ctrl\+a/.test(x.a.combo)) || x.c === "text" || x.c === "textBackspace") assert.ok(lastFocus >= 0 && lastFocus < i, x.c + " antes de conferir o foco");
  });
}
const preset = lib.presets.find((p) => p.name === "Zoom Teste 120");
const pr = [];
pr.push((async () => {
  // 1) a busca nunca ganha foco: para sem digitar nada
  const r = fakeRun({ focus: () => false, textShows: false, changes: true });
  await assert.rejects(r.ap.apply(preset, lib, {}), /parei sem digitar/);
  noDanger(r.sent);
  assert.ok(!r.sent.some((x) => x.c === "text" || x.c === "textBackspace" || (x.c === "keys" && /ctrl/.test(x.a.combo))), "digitou sem foco");
  // 2) foco conferido, mas o texto não aparece na busca: para e não apaga
  const r2 = fakeRun({ focus: () => true, textShows: false, changes: true });
  await assert.rejects(r2.ap.apply(preset, lib, {}), /parei por segurança/);
  noDanger(r2.sent); orderOk(r2.sent);
  // 3) caminho feliz, preset que só mexe no Movimento: o "clipe mudou" vale como sucesso
  const r3 = fakeRun({ focus: () => true, textShows: true, changes: true });
  const ok3 = await r3.ap.apply(preset, lib, {});
  assert.ok(ok3.ok && !ok3.warn, "deveria aplicar sem aviso: " + ok3.warn);
  noDanger(r3.sent); orderOk(r3.sent);
  // 4) posição da busca diferente: acha sozinho e guarda
  const r4 = fakeRun({ focus: (a) => a.y === 100 + 46, textShows: true, changes: true });
  await r4.ap.apply(preset, lib, {});
  assert.deepStrictEqual(r4.config.data.prefs.searchClick, { x: 60, y: 46 });
  // 5) clipe não mudou: aviso, não erro
  const r5 = fakeRun({ focus: () => true, textShows: true, changes: false });
  const ok5 = await r5.ap.apply(preset, lib, {});
  assert.ok(ok5.ok && /confirmar/.test(ok5.warn));
  assert.strictEqual(r5.sent.filter((x) => x.c === "drag").length, 1, "tentou de novo de outro jeito sozinho");
  // 6) sempre arrasta para o Effect Controls (o painel da direita no teste), nunca duplo clique
  const r6 = fakeRun({ focus: () => true, textShows: true, changes: true });
  const ok6 = await r6.ap.apply(preset, lib, {});
  const d6 = r6.sent.find((x) => x.c === "drag");
  assert.ok(ok6.ok && d6 && d6.a.x2 >= 520 && d6.a.x2 <= 900, "não arrastou para o Effect Controls");
  noDanger(r6.sent); orderOk(r6.sent);
  // 9) diálogo já aberto no Premiere (ex.: Preset Properties): nenhuma tecla, nenhum clique
  const r9 = fakeRun({ focus: () => true, textShows: true, changes: true, dialog: () => true });
  await assert.rejects(r9.ap.apply(preset, lib, {}), /Parei sem mexer/);
  assert.ok(!r9.sent.some((x) => ["keys", "text", "textBackspace", "click", "drag"].includes(x.c)), "mexeu no Premiere com diálogo aberto");
  // 10) um diálogo aparece depois de soltar o preset: não limpa a busca (nada de Ctrl+A/apagar no diálogo)
  const r10 = fakeRun({ focus: () => true, textShows: true, changes: true, dialog: (st) => st.dragged });
  await assert.rejects(r10.ap.apply(preset, lib, {}), /Cancelar/);
  const di = r10.sent.findIndex((x) => x.c === "drag");
  assert.ok(!r10.sent.slice(di + 1).some((x) => ["keys", "text", "textBackspace", "click", "drag"].includes(x.c)), "mexeu depois do diálogo aparecer");
  // 11) Effect Controls fechado: para antes de clicar na busca ou digitar
  const r11 = fakeRun({ focus: () => true, textShows: true, changes: true, noEc: true });
  await assert.rejects(r11.ap.apply(preset, lib, {}), /Effect Controls/);
  assert.ok(!r11.sent.some((x) => ["text", "textBackspace", "click", "drag"].includes(x.c)), "seguiu sem o Effect Controls");
  // 7) som não pode ser preparado: para antes de tocar no Premiere (nenhum clique, nenhuma tecla)
  const r7 = fakeRun({ focus: () => true, textShows: true, changes: true });
  await assert.rejects(r7.ap.apply(preset, lib, { prepare: async () => { throw new Error("Não apliquei nada: faixa"); } }), /Não apliquei nada/);
  assert.ok(!r7.sent.some((x) => x.c === "click" || x.c === "keys" || x.c === "text" || x.c === "drag"), "mexeu no Premiere mesmo sem o som");
  // 8) som preparado antes do primeiro clique
  const r8 = fakeRun({ focus: () => true, textShows: true, changes: true }); let at = -1;
  await r8.ap.apply(preset, lib, { prepare: async () => { at = r8.sent.length; } });
  assert.ok(at >= 0 && !r8.sent.slice(0, at).some((x) => x.c === "click"));
  console.log("ok - simulação: nenhuma tecla que apaga, trava de diálogo, sem duplo clique, arrasta para o Effect Controls");
  n++;
})());
Promise.all(pr).then(() => console.log(n + " testes passaram")).catch((e) => { console.error("FALHOU:", e.message); process.exit(1); });
