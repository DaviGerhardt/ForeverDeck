// ForeverDeck - by revmpt. Funções que a dashboard e a busca dividem.
const FD = {};
FD.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
FD.norm = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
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
  play: "M7 4.5v15l12-7.5z"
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
FD.waveHtml = (w, startMs, cls) => {
  if (!w) return "";
  const n = w.bars.length, cut = startMs && w.dur ? Math.round((startMs / w.dur) * n) : 0;
  return w.bars.map((v, i) => '<i class="' + (i < cut ? "m" : cls || "") + '" style="height:' + Math.max(6, Math.round(v * 100)) + '%"></i>').join("") +
    (cut ? '<span class="cut" style="left:' + ((cut / n) * 100).toFixed(1) + '%"></span>' : "");
};
FD.player = null;
FD.preview = (file, startMs, db) => {
  if (FD.player) { FD.player.pause(); FD.player = null; }
  const a = new Audio(FD.fileUrl(file));
  a.currentTime = (startMs || 0) / 1000;
  a.volume = Math.max(0, Math.min(1, Math.pow(10, (db || 0) / 20)));
  a.play().catch(() => {});
  FD.player = a;
};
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
