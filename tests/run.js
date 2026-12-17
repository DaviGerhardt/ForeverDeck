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
  assert.strictEqual(c.data.prefs.target, "cut");
  assert.strictEqual(c.data.prefs.volumeDb, -6);
  assert.strictEqual(c.data.prefs.trimSilence, true);
});
console.log(n + " testes passaram");
