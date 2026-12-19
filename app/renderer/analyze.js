// Janela invisível que descobre onde cada som realmente começa. Regra: na dúvida, não corta.
const ctx = new OfflineAudioContext(1, 1, 44100);
const MARGIN_MS = 4;

function analyze(buf) {
  const sr = buf.sampleRate, n = buf.length, ch = buf.numberOfChannels;
  const win = Math.max(1, Math.round(sr * 0.002)); // janelas de 2 ms
  const peaks = [];
  for (let i = 0; i < n; i += win) {
    let p = 0;
    for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); const e = Math.min(n, i + win); for (let j = i; j < e; j++) { const v = Math.abs(d[j]); if (v > p) p = v; } }
    peaks.push(p);
  }
  const db = (v) => (v > 0 ? 20 * Math.log10(v) : -120);
  const durMs = Math.round((n / sr) * 1000);
  const lvl = level(buf);
  const r = cut();
  r.lvl = lvl; r.av = 2;
  return r;
  function cut() {
  if (!peaks.length) return { startMs: 0, durMs, status: "clean" };
  const L = peaks.map(db);
  const loud = Math.max(...L);
  if (loud < -50) return { startMs: 0, durMs, status: "check" }; // arquivo quase mudo: não mexe
  // 1º ponto em que o som aparece de verdade: 3 janelas seguidas acima do limite (um estalo solto não conta)
  const onset = (thr) => { for (let i = 0; i + 2 < L.length; i++) if (L[i] > thr && L[i + 1] > thr && L[i + 2] > thr) return i; return -1; };
  // limite rígido: 50 dB abaixo do pico (inaudível perto do som), nunca acima de -60 dB
  let thr = Math.min(-60, loud - 50), k = onset(thr), how = "silêncio";
  // chiado de fundo: o começo é um ruído parado (sem crescer) bem abaixo do som. Aí o limite sobe para logo acima dele.
  const head = L.slice(0, Math.min(L.length, 40)); // 80 ms
  const sorted = head.slice().sort((x, y) => x - y), med = sorted[Math.floor(sorted.length / 2)], top = sorted[Math.floor(sorted.length * 0.9)];
  const flat = top - med < 9 && med < loud - 35;
  if (flat && med > thr - 6) {
    const t2 = Math.min(loud - 30, med + 10), k2 = onset(t2);
    if (k2 > 0) { const pre = L.slice(0, k2), preTop = Math.max(...pre); if (preTop < t2 + 3 && preTop < loud - 30) { thr = t2; k = k2; how = "chiado"; } }
  }
  if (k < 0) k = 0;
  const startMs = k * 2;
  if (startMs < 6) return { startMs: 0, durMs, status: "clean" };
  // começo que cresce devagar (riser, reverse, "aiaiai"): corta só o silêncio antes e deixa mais folga
  const next = L.slice(k, k + 40);
  const slowRise = next.length > 20 && Math.max(...next.slice(0, 20)) < loud - 24;
  if (slowRise && how === "silêncio") {
    // som que nasce do nada: só corta o que é silêncio digital de verdade (60 dB abaixo, nunca acima de -72 dB)
    const k3 = onset(Math.min(-72, loud - 60));
    if (k3 * 2 < 6) return { startMs: 0, durMs, status: "clean" };
    return { startMs: Math.max(0, k3 * 2 - 20), durMs, status: "trim", how: "subida" };
  }
  return { startMs: Math.max(0, startMs - (slowRise ? 20 : MARGIN_MS)), durMs, status: "trim", how };
  }
}
// volume do som para a prévia: o trecho de 100 ms mais forte (média dos canais), em dB
function level(buf) {
  const sr = buf.sampleRate, n = buf.length, ch = buf.numberOfChannels, win = Math.max(1, Math.round(sr * 0.1));
  const data = []; for (let c = 0; c < ch; c++) data.push(buf.getChannelData(c));
  let best = 0;
  for (let i = 0; i < n; i += win) {
    const e = Math.min(n, i + win); let sum = 0;
    for (let c = 0; c < ch; c++) { const d = data[c]; for (let j = i; j < e; j += 2) sum += d[j] * d[j]; }
    const ms = sum / (Math.ceil((e - i) / 2) * ch); if (ms > best) best = ms;
  }
  return best > 0 ? Math.round(10 * Math.log10(best) * 10) / 10 : -120;
}

window.fd.onAnalyze(async (job) => {
  const results = {};
  for (const f of job.files) {
    try {
      const data = await window.fd.readFile(f);
      const buf = await ctx.decodeAudioData(data);
      results[f] = analyze(buf);
    } catch (e) { results[f] = { startMs: 0, durMs: 0, status: "error" }; }
  }
  window.fd.analyzed(results);
});
