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
  r.lvl = lvl;
  return r;
  function cut() {
  if (!peaks.length) return { startMs: 0, durMs, status: "clean" };
  const loud = Math.max(...peaks);
  if (db(loud) < -50) return { startMs: 0, durMs, status: "check" }; // arquivo quase mudo: não mexe
  // chiado de fundo: o pico do trecho mais baixo do começo
  const head = peaks.slice(0, Math.min(peaks.length, 25));
  const floor = Math.max(...head.slice(0, Math.max(1, Math.min(head.length, 5))));
  const thr = Math.max(-62, Math.min(-48, db(floor) + 6)); // "silêncio de verdade" fica bem abaixo disso
  let k = peaks.findIndex((p) => db(p) > thr);
  if (k < 0) k = 0;
  const startMs = k * 2;
  if (startMs < 6) return { startMs: 0, durMs, status: "clean" };
  // o que vem antes do primeiro som tem que ser silêncio de verdade (nada acima de -66 dB além do chiado)
  const before = peaks.slice(0, k);
  const beforeMax = before.length ? db(Math.max(...before)) : -120;
  // começo baixinho de propósito (riser, reverse): o som cresce devagar depois do ponto achado
  const next = peaks.slice(k, k + 60).map(db);
  const slowRise = next.length > 20 && Math.max(...next.slice(0, 20)) < db(loud) - 30;
  if (slowRise || beforeMax > thr - 3) return { startMs: 0, durMs, status: "check" };
  return { startMs: Math.max(0, startMs - MARGIN_MS), durMs, status: "trim" };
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
