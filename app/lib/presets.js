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
    const ch = comp ? first(comp.body, "ChannelType") : "";
    out.push({ name, match, keyframes: comp ? countKeyframes(objs, comp.body) : 0, ch });
  }
  return oneLayout(out);
}
// Preset de áudio: o Premiere salva o mesmo efeito 3 vezes (mono, estéreo e 5.1: ChannelType 0/1/2)
// e na hora de aplicar escolhe sozinho a versão do clipe. Mostra só as de um formato.
function oneLayout(list) {
  const lay = list.filter((e) => e.ch !== "" && e.ch != null);
  if (new Set(lay.map((e) => e.ch)).size < 2) return list.map(({ ch, ...e }) => e);
  const keep = lay[0].ch;
  return list.filter((e) => e.ch === "" || e.ch == null || e.ch === keep).map(({ ch, ...e }) => e);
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
const PRESET_FILE = "Effect Presets and Custom Items.prfpset";
const verNum = (v) => (String(v).match(/\d+/g) || []).map(Number);
function newestFirst(a, b) {
  const x = verNum(b.version), y = verNum(a.version);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return b.mtime - a.mtime;
}
function ls(dir) { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return []; } }

// Pastas "Documentos" possíveis: a real do Windows (vale com OneDrive e pasta movida), mais as comuns.
function docRoots(extra) {
  const home = os.homedir(), env = process.env, out = [];
  const add = (d) => { if (d && !out.some((x) => x.toLowerCase() === d.toLowerCase())) out.push(d); };
  (extra || []).forEach(add);
  for (const n of ["Documents", "Documentos", "Meus Documentos", "My Documents"]) add(path.join(home, n));
  const od = [env.OneDrive, env.OneDriveConsumer, env.OneDriveCommercial];
  for (const e of ls(home)) if (e.isDirectory() && /^OneDrive/i.test(e.name)) od.push(path.join(home, e.name));
  for (const d of od) if (d) for (const n of ["Documents", "Documentos"]) add(path.join(d, n));
  return out;
}

// Procura em <Documentos>\Adobe\Premiere Pro*\<versão>\Profile-*\ (também a versão Beta).
function inDocs(root, found) {
  const adobe = path.join(root, "Adobe");
  for (const app of ls(adobe)) {
    if (!app.isDirectory() || !/^Premiere Pro/i.test(app.name)) continue;
    for (const v of ls(path.join(adobe, app.name))) {
      if (!v.isDirectory()) continue;
      for (const pr of ls(path.join(adobe, app.name, v.name))) {
        if (!pr.isDirectory() || !/^Profile-/i.test(pr.name)) continue;
        add(found, path.join(adobe, app.name, v.name, pr.name, PRESET_FILE), v.name, pr.name);
      }
    }
  }
}
function add(found, f, version, profile) {
  try {
    const st = fs.statSync(f);
    if (st.isFile() && !found.some((x) => x.file.toLowerCase() === f.toLowerCase())) found.push({ file: f, version: version || "", profile: profile || "", mtime: st.mtimeMs });
  } catch (e) {}
}

// Último recurso: varre a pasta do usuário (com limite) atrás do arquivo, onde quer que esteja.
const SKIP = /^(\.|appdata$|node_modules$|\$recycle|windows$|program files|programdata$|steam|epic games|riot games)/i;
function deepSearch(start, limitDirs) {
  const found = [], stack = [[start, 0]];
  let seen = 0;
  while (stack.length && seen < (limitDirs || 40000)) {
    const [dir, depth] = stack.pop(); seen++;
    for (const e of ls(dir)) {
      if (e.isFile() && e.name.toLowerCase() === PRESET_FILE.toLowerCase()) {
        const parts = dir.split(/[\\/]/);
        add(found, path.join(dir, e.name), parts[parts.length - 2] || "", parts[parts.length - 1] || "");
      } else if (e.isDirectory() && depth < 8 && !SKIP.test(e.name)) stack.push([path.join(dir, e.name), depth + 1]);
    }
  }
  return found.sort(newestFirst);
}

function findPresetFiles(extraRoots) {
  const found = [];
  for (const r of docRoots(extraRoots)) inDocs(r, found);
  return found.sort(newestFirst);
}

function load(file) {
  const xml = fs.readFileSync(file, "utf8");
  return parse(xml);
}

module.exports = { parse, load, findPresetFiles, deepSearch, docRoots, PRESET_FILE };
