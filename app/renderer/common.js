// ForeverDeck - by revmpt. Funções que a dashboard e a busca dividem.
const FD = {};
FD.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
FD.norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// busca ampla: hífen, ponto, sublinhado e outros sinais contam como espaço ("de novo nao" acha "de-novo-nao"),
// as palavras podem vir em qualquer ordem e também vale tudo junto ("denovonao")
FD.sk = (s) => FD.norm(s).replace(/[^\p{L}\p{N}]/gu, " "); // troca 1 por 1: as posições continuam as mesmas
FD.skQ = (q) => FD.sk(q).replace(/\s+/g, " ").trim();
// -1 = não achou; 0+ = posição do texto digitado como está; 1e6 = achou por palavras ou tudo junto
FD.hitAt = (text, q) => {
  if (!q) return 0;
  const k = FD.sk(text), i = k.indexOf(q); if (i >= 0) return i;
  const w = q.split(" "); if (w.length > 1 && w.every((x) => k.indexOf(x) >= 0)) return 1e6;
  const kc = k.replace(/\s+/g, ""), qc = q.replace(/\s+/g, ""); if (qc.length >= 3 && kc.indexOf(qc) >= 0) return 1e6;
  return -1;
};
FD.hit = (text, q) => FD.hitAt(text, q) >= 0;
// ---------- parecidos: erro de digitação e famílias de sons ----------
// "woosh" acha "whoosh" (uma letra de diferença) e "vento" acha "swoosh" (mesma família). Os exatos vêm sempre antes.
FD.families = [
  ["whoosh", "woosh", "swoosh", "swish", "swoop", "swipe", "vento", "wind", "air", "sopro", "passagem", "passando", "fly", "flyby", "zip"],
  ["impact", "impacto", "hit", "punch", "soco", "boom", "pancada", "slam", "thud", "bang", "smash", "kick", "batida", "stomp", "bonk", "tapa", "slap", "crash", "fight"],
  ["riser", "rise", "build", "buildup", "uplifter", "uplift", "subida"],
  ["suspense", "tense", "tension", "tensao", "tenso", "terror", "horror", "doom"],
  ["downer", "drop", "fall", "queda", "descida", "caindo", "cair", "downlifter"],
  ["pop", "click", "clique", "clic", "tap", "bloop", "bubble", "bolha", "plop", "tick", "poof"],
  ["glitch", "distortion", "distorcao", "static", "estatica", "chiado", "noise", "ruido", "arranhado", "scratch"],
  ["transition", "transicao", "whoosh", "swoosh", "woosh", "swipe"],
  ["explosion", "explosao", "explode", "blast", "boom", "bomba", "kaboom"],
  ["laugh", "risada", "risos", "rir", "rindo", "haha", "kkk", "lol"],
  ["shot", "tiro", "gun", "arma", "gunshot", "disparo", "rifle", "pistol", "pistola"],
  ["bell", "sino", "ding", "chime", "bong"],
  ["notification", "notificacao", "alert", "alerta", "alarm", "alarme", "warning", "danger", "aviso"],
  ["beep", "bip", "bleep", "censura", "censor", "peep"],
  ["camera", "shutter", "foto", "flash"],
  ["jump", "pulo", "pular", "spring", "sprung", "boing", "mola"],
  ["slip", "escorregar", "escorregao", "slide", "sliding"],
  ["eat", "eating", "bite", "comer", "comendo", "mordida", "nom"],
  ["typing", "digitando", "teclado", "keyboard"],
  ["walk", "walking", "running", "run", "passos", "andando", "correndo", "footstep", "footsteps"],
  ["fail", "wrong", "errado", "erro", "error", "nope"],
  ["correct", "certo", "acerto", "win", "checkpoint", "vitoria"],
  ["sad", "triste", "tristeza", "depression", "depressao", "chorando", "choro", "cry", "crying"],
  ["scream", "grito", "gritando", "ahhh", "ahh", "yell"],
  ["death", "morte", "morrendo", "died", "dead"],
  ["awkward", "constrangedor", "silencio", "vergonha", "grilo", "cricket"],
  ["money", "dinheiro", "coin", "moeda", "cash"],
  ["page", "pagina", "papel", "paper"],
  ["snore", "ronco", "roncando", "dormir", "dormindo", "sleep", "mimir"],
  ["duck", "pato"], ["dog", "cachorro", "lobo", "wolf"], ["cat", "gato"], ["horse", "cavalo"], ["dolphin", "golfinho"], ["monkey", "macaco"], ["bird", "passaro", "cuckoo"],
  ["phone", "telefone", "celular", "ligacao"],
  ["water", "agua", "splash", "splat"],
  ["guitar", "guitarra", "violao"], ["trumpet", "trompete", "corneta", "gaita"],
  ["shine", "sparkle", "brilho", "twinkle", "gleam", "magic", "magia"],
  ["fart", "peido", "pum"]
];
const FAM = new Map(); FD.families.forEach((f, i) => f.forEach((w) => { if (!FAM.has(w)) FAM.set(w, []); FAM.get(w).push(i); }));
// diferença entre duas palavras (letra a mais, a menos, trocada ou duas invertidas), parando cedo
function editDist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let pp = null, p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i]; let best = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, pp[j - 2] + 1);
      c.push(v); if (v < best) best = v;
    }
    if (best > max) return max + 1;
    pp = p; p = c;
  }
  return p[b.length];
}
const tol = (w) => (w.length < 5 ? 0 : w.length < 8 ? 1 : 2); // palavras curtas: só exato, para não vir qualquer coisa
const near = (a, b) => a === b || (tol(a) > 0 && Math.min(a.length, b.length) >= 4 && editDist(a, b, tol(a)) <= tol(a));
const WORDS = new Map();
function wordsOf(text) {
  let w = WORDS.get(text); if (w) return w;
  w = FD.sk(text).replace(/(\p{L})(\p{N})|(\p{N})(\p{L})/gu, "$1$3 $2$4").split(/\s+/).filter(Boolean);
  WORDS.set(text, w); if (WORDS.size > 6000) WORDS.delete(WORDS.keys().next().value);
  return w;
}
const FAMC = new Map();
function famsOf(w) { // famílias de uma palavra, aceitando erro de digitação ("wosh" → vento); guardado na memória
  if (FAM.has(w)) return FAM.get(w);
  if (FAMC.has(w)) return FAMC.get(w);
  const r = famsOf0(w); FAMC.set(w, r); if (FAMC.size > 20000) FAMC.clear();
  return r;
}
function famsOf0(w) {
  if (tol(w) === 0) return null;
  const out = []; FAM.forEach((f, k) => { if (k.length >= 4 && k[0] === w[0] && near(w, k)) f.forEach((i) => { if (out.indexOf(i) < 0) out.push(i); }); });
  return out.length ? out : null;
}
// parecido, mas não exato: cada palavra digitada aparece com erro pequeno ou tem uma palavra da mesma família
FD.like = (text, q) => {
  if (!q || FD.hit(text, q)) return false;
  const tw = wordsOf(text);
  return q.split(" ").every((w) => {
    if (tw.some((x) => x.indexOf(w) >= 0)) return true;
    if (tol(w) && tw.some((x) => near(w, x) || (w.length >= 6 && x.length > w.length && near(w, x.slice(0, w.length))))) return true;
    const f = famsOf(w); if (!f) return false;
    return tw.some((x) => { const g = FAM.get(x) || (x.length >= 5 ? famsOf(x) : null); return !!g && g.some((i) => f.indexOf(i) >= 0); });
  });
};
// Sequência: "KillFeed 180 -> 260" e "KillFeed 260 -> 300" são o mesmo nome com números diferentes. Ficam juntos e em ordem
// de número; o lugar da sequência na lista é o do primeiro dela (favorito, mais usado...). A lista chega já ordenada.
FD.seqKey = (n) => { const k = FD.sk(n).replace(/\p{N}+/gu, " ").replace(/\s+/g, " ").trim(); return k.length > 1 ? k : FD.norm(n) + "\u0001"; };
FD.seq = (L, name, within) => {
  const g = new Map();
  for (const x of L) { const k = FD.seqKey(name(x)); if (g.has(k)) g.get(k).push(x); else g.set(k, [x]); }
  const out = [];
  g.forEach((v) => { if (v.length > 1) v.sort((a, b) => (within ? within(a, b) : 0) || FD.cmp(name(a), name(b))); for (const x of v) out.push(x); });
  return out;
};
// a busca também acha pela tecla do atalho: "4" acha a tecla 4, "alt 3" ou "alt+3" acha Alt+3
FD.keyQ = (q) => FD.norm(String(q || "")).replace(/[\s+]+/g, "");
FD.keyHit = (combo, q) => { const k = FD.keyQ(q); return !!combo && !!k && k.length <= 14 && FD.keyQ(combo) === k; };
FD.cmp = (a, b) => a.localeCompare(b, "pt", { numeric: true, sensitivity: "base" });
FD.fxLine = (p) => {
  if (!p.effects.length) return "Sem efeitos";
  const u = []; for (const e of p.effects) if (u.indexOf(e.name) < 0) u.push(e.name);
  return u.join(" + ") + (p.keyframes ? " · " + p.keyframes + " keyframes" : "");
};
FD.tagOf = (p) => (p.audio ? "Áudio" : p.vendor);
FD.db = (v) => (v > 0 ? "+" : "") + String(v).replace(".", ",") + " dB";
FD.fileUrl = (p) => "file:///" + p.replace(/\\/g, "/").split("/").map(encodeURIComponent).join("/").replace(/^([A-Za-z])%3A/, "$1:");
FD.icon = {
  lib: "M4 5h6v14H4zM14 5l5 1.3-3.4 13L12 18.2z",
  sons: "M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2",
  keys: "M3 7h18v10H3zM7 11h1M11 11h2M16 11h1M7 14h10",
  cfg: "M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4",
  efeito: "M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z",
  trans: "M4 6h7v12H4zM13 6h7v12h-7zM11 12h2",
  star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
  play: "M7 4.5v15l12-7.5z",
  binMine: "M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5zM12 10.4l2.4 2.4-2.4 2.4-2.4-2.4z"
};
FD.svg = (d, size, extra) => '<svg aria-hidden="true" width="' + (size || 18) + '" height="' + (size || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ' + (extra || "") + '><path d="' + d + '"/></svg>';
// forma de onda calculada na hora (só na memória, nunca no disco)
FD.waves = new Map();
FD.waveDone = new Map(); // já calculadas: entram direto no HTML, sem piscar
FD.waveReady = (file, n) => FD.waveDone.get(file + "|" + n) || null;
FD.actx = null;
FD.wave = async (file, n) => {
  const key = file + "|" + n;
  if (FD.waves.has(key)) return FD.waves.get(key);
  const p = (async () => {
    const data = await window.fd.readFile(file);
    FD.actx = FD.actx || new OfflineAudioContext(1, 1, 44100);
    const buf = await FD.actx.decodeAudioData(data);
    const d = buf.getChannelData(0), step = Math.max(1, Math.floor(d.length / n)), out = [];
    let max = 0;
    for (let i = 0; i < n; i++) { let m = 0; for (let j = i * step, e = Math.min(d.length, j + step); j < e; j++) { const v = Math.abs(d[j]); if (v > m) m = v; } out.push(m); if (m > max) max = m; }
    const w = { bars: out.map((v) => (max ? v / max : 0)), dur: buf.duration * 1000 };
    FD.waveDone.set(key, w); if (FD.waveDone.size > 300) FD.waveDone.delete(FD.waveDone.keys().next().value);
    return w;
  })();
  FD.waves.set(key, p);
  if (FD.waves.size > 300) FD.waves.delete(FD.waves.keys().next().value);
  return p;
};
// Onda contínua e espelhada (SVG). Duas camadas: a base e a "tocada" (colorida até a agulha, via --p).
// O silêncio do começo que vai ser cortado fica apagadinho, com uma linha fina onde o som começa.
FD.wavePath = (bars) => {
  const n = bars.length, sm = bars.map((v, i) => (bars[i - 1] == null ? v : bars[i - 1]) * 0.25 + v * 0.5 + (bars[i + 1] == null ? v : bars[i + 1]) * 0.25);
  const y = (v, up) => (50 + (up ? -1 : 1) * Math.max(1.6, v * 46)).toFixed(1);
  let d = "M0 50";
  for (let i = 0; i < n; i++) d += "L" + (i + 0.5).toFixed(1) + " " + y(sm[i], true);
  d += "L" + n + " 50";
  for (let i = n - 1; i >= 0; i--) d += "L" + (i + 0.5).toFixed(1) + " " + y(sm[i], false);
  return d + "Z";
};
FD.waveHtml = (w, startMs, cls, endMs) => {
  if (!w) return "";
  const n = w.bars.length, d = FD.wavePath(w.bars), pc = (ms) => (ms && w.dur ? Math.max(0, Math.min(100, (ms / w.dur) * 100)) : 0);
  const cut = pc(startMs), end = pc(endMs);
  const svg = (k) => '<svg class="' + k + '" viewBox="0 0 ' + n + ' 100" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + '"/></svg>';
  return '<div class="wv' + (cls ? " " + cls : "") + '">' + svg("wb") + svg("wp") +
    (cut ? '<span class="sil" style="width:' + cut.toFixed(2) + '%"></span>' : "") +
    (end && end < 100 ? '<span class="sil e" style="left:' + end.toFixed(2) + '%"></span>' : "") + '<span class="ph"></span></div>';
};
// Início e fim de um som (o mesmo cálculo do app): automático, sem corte ou manual
FD.trimMode = (meta) => (meta && meta.trim) || (meta && meta.noTrim ? "off" : "auto");
FD.trimOf = (s, meta, prefs) => {
  const m = FD.trimMode(meta);
  if (m === "off") return { mode: m, start: 0, end: 0 };
  if (m === "manual") {
    const a = Math.max(0, +meta.inMs || 0); let b = +meta.outMs || 0;
    if (s.durMs && b >= s.durMs - 5) b = 0;
    return { mode: m, start: s.durMs && a >= s.durMs - 20 ? 0 : a, end: b > a + 20 ? b : 0 };
  }
  return { mode: m, start: prefs.trimSilence && s.status === "trim" ? s.startMs || 0 : 0, end: 0 };
};
FD.fadesOf = (meta) => ({ fi: Math.max(0, +(meta && meta.fadeInMs) || 0), fo: Math.max(0, +(meta && meta.fadeOutMs) || 0) });

// ---------- reprodução ----------
// Um som por vez. A agulha e o anel do botão andam junto com o som; clicar na onda pula para o ponto.
FD.play = { a: null, file: "", raf: 0 };
FD.player = null;
function fdVol(db) { return Math.max(0, Math.min(1, Math.pow(10, (db || 0) / 20))); }
// volume de reprodução (só o que se ouve no app) e prévia sem susto: abaixa na prévia os sons muito altos.
// Nada disso muda o volume do som que vai para o Premiere.
FD.pv = { vol: 1, calm: true, lvl: {} };
const CALM_DB = -16; // um som mais forte que isso toca mais baixo na prévia (só abaixa, nunca aumenta)
FD.usePrefs = (S) => {
  if (!S || !S.prefs) return;
  FD.pv.vol = S.prefs.playVolume != null ? S.prefs.playVolume : 1; FD.pv.calm = S.prefs.calmPreview !== false;
  const m = {}, f = {}, du = {};
  for (const s of S.sounds || []) {
    if (s.lvl != null) m[s.path] = s.lvl;
    if (s.durMs) du[s.path] = s.durMs;
    const meta = S.soundMeta && S.soundMeta[s.path], fd = FD.fadesOf(meta);
    if (fd.fi || fd.fo) { const t = FD.trimOf(s, meta, S.prefs); f[s.path] = { fi: fd.fi / 1000, fo: fd.fo / 1000, a: t.start / 1000, b: t.end / 1000 }; }
  }
  FD.pv.lvl = m; FD.pv.fade = f; FD.pv.dur = du;
};
// fade da prévia (o mesmo que vai para o Premiere): 0..1 conforme o ponto do som
FD.fadeGain = (file, t, dur) => {
  const f = FD.pv.fade && FD.pv.fade[file]; if (!f) return 1;
  const b = f.b || dur || 0; let g = 1;
  if (f.fi > 0 && t < f.a + f.fi) g = Math.min(g, Math.max(0, (t - f.a) / f.fi));
  if (f.fo > 0 && b && t > b - f.fo) g = Math.min(g, Math.max(0, (b - t) / f.fo));
  return g;
};
FD.calmDb = (file) => { const l = FD.pv.lvl[file]; return FD.pv.calm && l != null && l > CALM_DB ? CALM_DB - l : 0; };
FD.vol = (file, db) => Math.max(0, Math.min(1, fdVol((db || 0) + FD.calmDb(file)) * FD.pv.vol));
FD.applyVol = () => { const P = FD.play; if (!P.a) return; const t = P.a.currentTime || 0; if (P.pre && t >= (P.lo || 0) - 0.02) P.pre = false; P.a.volume = P.pre ? 0 : FD.vol(P.file, P.db) * FD.fadeGain(P.file, t, P.a.duration || 0); };
// O som toca só dentro do trecho marcado (início e fim): P.lo e P.end, em segundos. FD.loop repete o trecho.
FD.loop = false;

// ---------- prévia exata (sons de até 15 s) ----------
// Toca o áudio já decodificado na memória: começa e termina exatamente no ponto do corte, sem pular e sem
// perder o comecinho (fone Bluetooth "acordando"). Tem a mesma cara de um <audio> para o resto do app.
// Nada vai para o disco. Sons longos, ou se algo falhar, usam o tocador comum.
const WA_MAX_MS = 15000, WA_KEEP = 3, WA_SLEEP_MS = 120000;
FD.wa = { ctx: null, bufs: new Map(), off: new Set(), sleep: 0 };
function waCtx() {
  const W = FD.wa;
  if (!W.ctx) { try { W.ctx = new AudioContext({ latencyHint: "interactive" }); } catch (e) { return null; } }
  const woke = W.ctx.state !== "running"; if (woke) W.ctx.resume().catch(() => {});
  clearTimeout(W.sleep); W.sleep = setTimeout(() => { const P = FD.play; if (W.ctx && !(P.a && !P.a.paused)) W.ctx.suspend().catch(() => {}); }, WA_SLEEP_MS);
  return W.ctx;
}
FD.waWarm = () => { if (FD.wa.ctx || FD.waUsed) waCtx(); }; // mouse em cima de um som: acorda o áudio antes do clique
function waBuf(file) {
  const W = FD.wa;
  if (W.bufs.has(file)) { const b = W.bufs.get(file); W.bufs.delete(file); W.bufs.set(file, b); return b; }
  const ctx = waCtx(); if (!ctx) return Promise.reject(new Error("sem áudio"));
  const p = window.fd.readFile(file).then((d) => ctx.decodeAudioData(d));
  W.bufs.set(file, p); while (W.bufs.size > WA_KEEP) W.bufs.delete(W.bufs.keys().next().value);
  p.catch(() => W.bufs.delete(file));
  return p;
}
FD.useWa = (file) => { const d = FD.pv.dur && FD.pv.dur[file]; return !!(d && d <= WA_MAX_MS && window.AudioContext && window.fd && window.fd.readFile && !FD.wa.off.has(file)); };
class WaPlayer {
  constructor(file) {
    this.file = file; this.paused = true; this.ended = false; this.duration = NaN; this._off = 0; this._t0 = 0; this._src = null; this._vol = 1; this._ev = {}; this._want = false;
    FD.waUsed = true;
    this._ctx = waCtx();
    waBuf(file).then((b) => { this.buf = b; this.duration = b.duration; this._emit("loadedmetadata"); if (this._want && !this.paused) this._go(); },
      () => { FD.wa.off.add(file); this._emit("error"); });
  }
  addEventListener(k, f, o) { (this._ev[k] = this._ev[k] || []).push({ f, once: !!(o && o.once) }); }
  removeEventListener(k, f) { if (this._ev[k]) this._ev[k] = this._ev[k].filter((x) => x.f !== f); }
  _emit(k) { const L = this._ev[k]; if (!L) return; this._ev[k] = L.filter((x) => !x.once); L.forEach((x) => { try { x.f.call(this); } catch (e) {} }); }
  _lat() { const c = this._ctx; return c ? (c.outputLatency || c.baseLatency || 0) : 0; }
  get currentTime() {
    if (this.paused || !this._src || !this._ctx) return this._off;
    return Math.min(this.duration || 0, this._off + Math.max(0, this._ctx.currentTime - this._t0 - this._lat())); // o ponto que você está ouvindo
  }
  set currentTime(v) {
    const playing = !this.paused && this._src; this._stopSrc();
    this._off = Math.max(0, Math.min(isNaN(this.duration) ? v : this.duration, +v || 0)); this.ended = false;
    if (playing) this._go();
    setTimeout(() => this._emit("seeked"), 0);
  }
  get volume() { return this._vol; }
  set volume(v) { v = Math.max(0, Math.min(1, +v || 0)); if (v === this._vol) return; this._vol = v; if (this._g && this._ctx) this._g.gain.setValueAtTime(v, this._ctx.currentTime); }
  play() {
    this.paused = false; this.ended = false;
    if (!this.buf) { this._want = true; return Promise.resolve(); }
    this._go(); return Promise.resolve();
  }
  pause() { if (this.paused) return; this._off = this.currentTime; this._stopSrc(); this.paused = true; }
  _stopSrc() { const s = this._src; this._src = null; if (s) { try { s.onended = null; s.stop(); } catch (e) {} } }
  _go() {
    const ctx = waCtx(); if (!ctx || !this.buf) return;
    this._ctx = ctx; this._stopSrc();
    if (this._off >= this.buf.duration - 0.001) this._off = 0;
    const P = FD.play, end = P.a === this && P.end > this._off ? Math.min(P.end, this.buf.duration) : this.buf.duration;
    const src = ctx.createBufferSource(), g = this._g = ctx.createGain();
    src.buffer = this.buf; g.gain.value = this._vol; src.connect(g); g.connect(ctx.destination);
    // acabou de acordar o áudio: começa um instante depois, para o comecinho não se perder
    const lead = ctx.state === "running" ? 0.005 : 0.15, when = ctx.currentTime + lead;
    src.start(when, this._off, Math.max(0.001, end - this._off));
    this._src = src; this._t0 = when;
    src.onended = () => { if (this._src !== src) return; this._off = end; this._src = null; this.paused = true; if (end >= this.buf.duration - 0.001) this.ended = true; this._emit("ended"); };
    setTimeout(() => { if (this._src === src) this._emit("playing"); }, Math.max(0, (lead + this._lat()) * 1000));
  }
}
FD.newPlayer = (file) => {
  if (FD.useWa(file)) {
    const a = new WaPlayer(file);
    // não deu para abrir assim: volta para o tocador comum, do mesmo ponto
    a.addEventListener("error", () => { const P = FD.play; if (P.a === a) { const was = !a.paused; FD.start(file, a._off, P.db, P.end); if (!was && P.a) P.a.pause(); } });
    return a;
  }
  return new Audio(FD.fileUrl(file));
};
const PRE_ROLL = 0.2; // segundos tocados mudos antes do corte (só no tocador comum)
const inside = (P, t) => !(t < (P.lo || 0) - 0.03 || (P.end && t >= P.end - 0.01));
FD.start = (file, sec, db, endSec) => {
  const P = FD.play;
  if (P.a) { P.a.pause(); P.a = null; }
  P.lo = sec || 0;
  P.end = endSec > sec ? endSec : 0;
  const a = FD.newPlayer(file), wa = a instanceof WaPlayer;
  P.db = db; a.volume = sec > 0 && !wa ? 0 : FD.vol(file, db) * FD.fadeGain(file, sec || 0, 0);
  a.addEventListener("ended", () => { if (P.a !== a) return; if (FD.loop) { a.currentTime = P.lo || 0; a.play().catch(() => {}); return; } P.a = null; FD.sync(); });
  a.addEventListener("playing", () => FD.sync());
  // com corte no começo: começa um pouco antes do corte, MUDO, e só solta o volume no ponto do corte.
  // O áudio do Windows leva um instante para "acordar" quando um som começa; sem isso, os sons bem curtos
  // (um pop) acabavam dentro desse instante e ficavam mudos.
  P.pre = sec > 0 && !wa;
  if (wa) a.currentTime = sec || 0; // o tocador exato começa direto no ponto do corte (o play vai logo abaixo)
  else if (sec > 0) {
    let go = false; const play = () => { if (go || P.a !== a) return; go = true; a.play().catch(() => {}); FD.sync(); };
    a.preload = "auto";
    a.addEventListener("loadedmetadata", () => {
      if (P.a !== a) return;
      const from = Math.max(0, Math.min(sec, a.duration) - PRE_ROLL);
      if (from <= 0) { a.currentTime = 0; play(); return; }
      a.addEventListener("seeked", play, { once: true }); setTimeout(play, 400); // se o "pronto" não vier, toca mesmo assim
      a.currentTime = from;
    }, { once: true });
  } else a.play().catch(() => {});
  P.a = a; P.file = file; FD.player = a;
  if (wa) a.play();
  if (FD.onPlay) FD.onPlay(file);
  FD.sync();
};
FD.preview = (file, startMs, db, endMs) => FD.start(file, (startMs || 0) / 1000, db, (endMs || 0) / 1000); // a busca usa assim
FD.toggle = (file, startMs, db, endMs) => {
  const P = FD.play;
  if (P.a && P.file === file) {
    if (P.a.paused) {
      // continua da agulha se ela está dentro do trecho; se está fora, começa no início do trecho
      P.lo = (startMs || 0) / 1000; P.end = endMs > startMs ? endMs / 1000 : 0; P.db = db;
      if (!inside(P, P.a.currentTime)) P.a.currentTime = P.lo;
      if (FD.onPlay) FD.onPlay(file);
      P.a.play().catch(() => {});
    } else P.a.pause();
    FD.sync(); return;
  }
  FD.start(file, (startMs || 0) / 1000, db, (endMs || 0) / 1000);
};
FD.stop = () => { const P = FD.play; if (P.a) { P.a.pause(); P.a = null; FD.player = null; FD.sync(); } };
// Põe a agulha num ponto sem tocar (clicar ou arrastar na onda). Se estava tocando, pausa.
FD.cue = (file, frac, db, startMs, endMs) => {
  const P = FD.play;
  if (P.a && P.file === file && P.a.duration) { if (!P.a.paused) P.a.pause(); P.a.currentTime = frac * P.a.duration; FD.sync(); return Promise.resolve(); }
  if (P.a) { P.a.pause(); P.a = null; }
  const a = FD.newPlayer(file);
  P.a = a; P.file = file; FD.player = a; P.db = db; P.pre = false; P.lo = (startMs || 0) / 1000; P.end = endMs > startMs ? endMs / 1000 : 0;
  a.addEventListener("ended", () => { if (P.a !== a) return; if (FD.loop) { a.currentTime = P.lo || 0; a.play().catch(() => {}); return; } P.a = null; FD.sync(); });
  a.addEventListener("playing", () => FD.sync());
  return new Promise((r) => a.addEventListener("loadedmetadata", () => { if (P.a === a) { a.currentTime = frac * a.duration; FD.sync(); } r(); }, { once: true }));
};
// Arrastar a agulha: toca pedacinhos curtos do som no ponto dela, como no Premiere. Mouse parado = silêncio.
// Usa um tocador à parte, para não mexer na agulha nem no trecho marcado.
const GRAIN = 0.09, GRAIN_GAP = 65; // duração de cada pedacinho (segundos) e intervalo entre eles (ms)
FD.scr = { file: "", sec: 0, db: 0, at: 0, t: 0, src: null, el: null, off: 0 };
function grainOff() {
  const R = FD.scr; clearTimeout(R.off);
  if (R.src) { try { R.src.stop(); } catch (e) {} R.src = null; }
  if (R.el) R.el.pause();
}
function grain() {
  const R = FD.scr, file = R.file, sec = R.sec; R.at = Date.now(); R.t = 0;
  const vol = FD.vol(file, R.db);
  if (FD.useWa(file)) {
    waBuf(file).then((b) => {
      if (R.file !== file || sec >= b.duration) return;
      const ctx = waCtx(); if (!ctx) return;
      const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + 0.005, d = Math.min(GRAIN, b.duration - sec), f = Math.min(0.025, d / 3);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + f); g.gain.setValueAtTime(vol, t + d - f); g.gain.linearRampToValueAtTime(0, t + d); // entra e sai macio: sem estalo
      src.buffer = b; src.connect(g); g.connect(ctx.destination); src.start(t, sec, d); R.src = src; R.n = (R.n || 0) + 1;
    }).catch(() => {});
    return;
  }
  if (!R.el || R.elFile !== file) { if (R.el) R.el.pause(); R.el = new Audio(FD.fileUrl(file)); R.el.preload = "auto"; R.elFile = file; }
  const el = R.el; el.volume = vol; el.currentTime = sec; el.play().catch(() => {}); R.n = (R.n || 0) + 1;
  clearTimeout(R.off); R.off = setTimeout(() => el.pause(), GRAIN * 1000 + 40);
}
FD.scrub = (file, sec, db) => {
  const R = FD.scr; R.file = file; R.sec = Math.max(0, sec); R.db = db;
  if (R.t) return; // já tem um marcado: ele usa o ponto mais novo
  R.t = setTimeout(grain, Math.max(0, GRAIN_GAP - (Date.now() - R.at)));
};
FD.scrubEnd = () => { const R = FD.scr; clearTimeout(R.t); R.t = 0; R.file = ""; grainOff(); R.el = null; };
// o trecho mudou (agulhas, I/O, modo): vale na hora para o som que está tocando
FD.region = (file, startMs, endMs) => {
  const P = FD.play; if (!P.a || P.file !== file) return;
  P.lo = (startMs || 0) / 1000; P.end = endMs > startMs ? endMs / 1000 : 0;
  if (!P.a.paused && !inside(P, P.a.currentTime)) P.a.currentTime = P.lo;
  else if (!P.a.paused && P.a instanceof WaPlayer) P.a.currentTime = P.a.currentTime; // o fim mudou: refaz o fim programado
};
FD.setVolume = (file, db) => { if (FD.play.a && FD.play.file === file) { FD.play.db = db; FD.applyVol(); } };
FD.sync = () => {
  const A = FD.play.a;
  if (A && !A.paused) {
    if (FD.play.end && A.currentTime >= FD.play.end) { if (FD.loop) A.currentTime = FD.play.lo || 0; else { A.pause(); FD.play.a = null; FD.player = null; } } // chegou no fim do trecho
    else if (!FD.play.pre && A.currentTime < (FD.play.lo || 0) - 0.03) A.currentTime = FD.play.lo || 0; // antes do início do trecho
  }
  const P = FD.play, on = !!(P.a && !P.a.paused), ct = P.a ? (P.pre ? Math.max(P.a.currentTime, P.lo || 0) : P.a.currentTime) : 0, p = P.a && P.a.duration ? (ct / P.a.duration) * 100 : 0;
  if (on) FD.applyVol();
  document.querySelectorAll("[data-wave]").forEach((el) => {
    const me = !!(P.a && el.dataset.wave === P.file);
    el.classList.toggle("playing", me); el.classList.toggle("live", me && on);
    el.style.setProperty("--p", (me ? p : 0).toFixed(2) + "%");
  });
  document.querySelectorAll("[data-play]").forEach((el) => {
    const me = !!(P.a && el.dataset.play === P.file);
    el.classList.toggle("playing", me && on);
    el.style.setProperty("--p", (me ? p : 0).toFixed(2));
    const row = el.closest(".srow,.tile"); if (row) row.classList.toggle("live", me && on);
  });
  document.querySelectorAll(".wedit[data-edit]").forEach((el) => { const me = !!(P.a && el.dataset.edit === P.file); el.style.setProperty("--np", (me ? p : 0).toFixed(2) + "%"); el.classList.toggle("hasn", me); });
  if (on && FD.onTick) FD.onTick(P.file, P.a.currentTime * 1000);
  cancelAnimationFrame(P.raf);
  if (on) P.raf = requestAnimationFrame(FD.sync);
};
FD.playIcon = (size) => '<span class="ring"></span>' + FD.svg(FD.icon.play, size, 'class="i-play" fill="currentColor" stroke="none"') + FD.svg("M8 5v14M16 5v14", size, 'class="i-pause" stroke-width="3.2"');
// "Alt+2" -> <kbd>Alt</kbd>+<kbd>2</kbd>
FD.kbd = (combo) => String(combo || "").split("+").map((k) => "<kbd>" + FD.esc(k) + "</kbd>").join("+");
// tecla apertada (KeyboardEvent) -> "Alt+2", "Shift+Espaço"... ou "" se não dá para usar
FD.comboOf = (e) => {
  const c = e.code || "";
  let k = "";
  if (/^Digit[0-9]$/.test(c)) k = c.slice(5);
  else if (/^Key[A-Z]$/.test(c)) k = c.slice(3);
  else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(c)) k = c;
  else if (/^Numpad[0-9]$/.test(c)) k = "Num " + c.slice(6);
  else if (c === "Space") k = "Espaço";
  if (!k) return "";
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", k].filter(Boolean).join("+");
};

// mouse em cima de um som: acorda o áudio da prévia antes do clique (só depois da primeira prévia)
document.addEventListener("pointerover", (e) => { if (e.target && e.target.closest && e.target.closest("[data-play],[data-wave]")) FD.waWarm(); });
