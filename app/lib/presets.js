"use strict";
// Lê o arquivo de presets do Premiere ("Effect Presets and Custom Items.prfpset") e monta a árvore de pastas e presets.
const fs = require("fs");
const path = require("path");
const os = require("os");

const AUDIO_FX = ["Lowpass", "Highpass", "Flanger", "Hard Limiter", "Pitch Shifter", "Studio Reverb", "Reverb", "Delay", "Chorus", "DeNoise", "Parametric Equalizer", "Graphic Equalizer", "Dynamics", "Multiband Compressor", "Bass", "Treble", "Distortion"];

function decode(s) {
  return String(s || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/(&amp;)+/g, "&");
}

// cada objeto do arquivo fica numa linha que começa com um tab: <Tag ObjectID="n" ...> ... </Tag>
function splitObjects(xml) {
  const objs = new Map();
  const re = /\n\t<([A-Za-z]+) ObjectID="(\d+)"[^>]*>([\s\S]*?)\n\t<\/\1>/g;
  let m;
  while ((m = re.exec(xml))) objs.set(m[2], { tag: m[1], body: m[3] });
  return objs;
}
const first = (body, tag) => { const m = body.match(new RegExp("<" + tag + ">([^<]*)</" + tag + ">")); return m ? decode(m[1]) : ""; };
const refs = (body, tag) => { const out = []; const re = new RegExp("<" + tag + "[^>]*ObjectRef=\"(\\d+)\"", "g"); let m; while ((m = re.exec(body))) out.push(m[1]); return out; };

function countKeyframes(objs, compBody) {
  let n = 0;
  for (const r of refs(compBody, "Param")) {
    const o = objs.get(r); if (!o) continue;
    const k = o.body.match(/<Keyframes>([^<]*)<\/Keyframes>/);
    if (k && k[1].trim()) n += k[1].split(";").filter((x) => x.trim()).length;
  }
  return n;
}

function effectsOf(objs, item) {
  const dataRef = (item.body.match(/<Data ObjectRef="(\d+)"/) || [])[1];
  const fpi = dataRef && objs.get(dataRef);
  if (!fpi) return [];
  const out = [];
  for (const r of refs(fpi.body, "FilterPreset")) {
    const fp = objs.get(r); if (!fp || fp.tag !== "FilterPreset") continue;
    const match = first(fp.body, "FilterMatchName");
    const compRef = (fp.body.match(/<Component ObjectRef="(\d+)"/) || [])[1];
    const comp = compRef && objs.get(compRef);
    const name = comp ? first(comp.body, "DisplayName") || match : match;
    out.push({ name, match, keyframes: comp ? countKeyframes(objs, comp.body) : 0 });
  }
  return out;
}

function vendorOf(effects) {
  const n = effects.map((e) => e.match + " " + e.name).join(" ");
  if (/\bS_|Sapphire/.test(n)) return "Sapphire";
  if (/BCC/.test(n)) return "BCC";
  if (/Universe|RG Universe|\bUni\./i.test(n)) return "Universe";
  if (/Magic Bullet|Looks/i.test(n)) return "Magic Bullet";
  if (/Mettle|VR /.test(n)) return "Mettle";
  return "Nativo";
}
const isAudio = (effects) => effects.length > 0 && effects.every((e) => AUDIO_FX.some((a) => e.name.indexOf(a) === 0) || /^Internal /.test(e.match) || /^[0-9a-f]{8}-/.test(e.match));

function parse(xml) {
  const objs = splitObjects(xml);
  const presets = [];
  const folders = [];
  // a raiz "Root" contém a pasta "Presets" (ObjectRef do primeiro item)
  const rootBin = [...objs.values()].find((o) => o.tag === "BinTreeItem" && first(o.body, "Name") === "Root");
  function walk(binBody, trail, depth) {
    const itemsBlock = (binBody.match(/<Items Version="\d+">([\s\S]*?)<\/Items>/) || [])[1] || "";
    for (const r of refs(itemsBlock, "Item")) {
      const o = objs.get(r); if (!o) continue;
      const name = first(o.body, "Name");
      if (o.tag === "BinTreeItem") {
        folders.push({ name, path: trail.concat(name), depth });
        walk(o.body, trail.concat(name), depth + 1);
      } else {
        const effects = effectsOf(objs, o);
        const uid = (o.body.match(/<MZ\.EffectPresets\.PresetUID>([^<]+)</) || [])[1] || "";
        presets.push({
          id: "p:" + (uid || trail.concat(name).join("/")), uid, name, folder: trail, depth, effects,
          keyframes: effects.reduce((a, e) => a + e.keyframes, 0), vendor: vendorOf(effects), audio: isAudio(effects)
        });
      }
    }
  }
  if (rootBin) {
    const top = refs((rootBin.body.match(/<Items Version="\d+">([\s\S]*?)<\/Items>/) || [])[1] || "", "Item")[0];
    const presetsBin = objs.get(top);
    if (presetsBin) walk(presetsBin.body, [], 0);
  }
  return { presets, folders };
}

// procura o arquivo de presets da versão mais nova do Premiere
function findPresetFiles() {
  const docs = path.join(os.homedir(), "Documents", "Adobe", "Premiere Pro");
  const found = [];
  let vers = [];
  try { vers = fs.readdirSync(docs); } catch (e) { return found; }
  for (const v of vers) {
    let profs = [];
    try { profs = fs.readdirSync(path.join(docs, v)).filter((p) => /^Profile-/.test(p)); } catch (e) { continue; }
    for (const p of profs) {
      const f = path.join(docs, v, p, "Effect Presets and Custom Items.prfpset");
      try { const st = fs.statSync(f); found.push({ file: f, version: v, profile: p, mtime: st.mtimeMs }); } catch (e) {}
    }
  }
  const num = (v) => v.split(".").map((x) => parseInt(x, 10) || 0);
  found.sort((a, b) => { const x = num(b.version), y = num(a.version); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return b.mtime - a.mtime; });
  return found;
}

function load(file) {
  const xml = fs.readFileSync(file, "utf8");
  return parse(xml);
}

module.exports = { parse, load, findPresetFiles };
