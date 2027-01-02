// ForeverDeck - by revmpt. A barra de pesquisa (Shift + Espaço no Premiere).
let S = null;
const st = { q: "", f: "all", act: 0, list: [], keep: false }; // keep: depois de favoritar, a lista não muda de lugar até digitar de novo
const $ = (id) => document.getElementById(id);
const E = FD.esc;
const ORDER = ["all", "preset", "som", "efeito", "transicao"];
const LABEL = { all: "Tudo", preset: "Presets", som: "Sons", efeito: "Efeitos", transicao: "Transições" };
const TARGET = { auto: "Aplica nos clipes selecionados, ou no que começa no corte da agulha", mouse: "Aplica no clipe sob o mouse" };

function items() {
  const out = [];
  for (const p of S.lib.presets) if (!S.hidden[p.id]) {
    const it = S.items[p.id], snd = it && it.sounds && it.sounds.length ? it.sounds[0].path.split(/[\\/]/).pop() : "";
    out.push({ id: p.id, t: "preset", n: p.name, meta: "Preset · " + FD.fxLine(p) + (snd ? " · + " + snd : ""), slot: Object.keys(S.keys || {}).find((k) => S.keys[k] === p.id) || "" });
  }
  for (const s of S.sounds) if (!S.hidden[s.id] && !s.missing) out.push({ id: s.id, t: "som", n: s.name, meta: "Som · " + (s.folder.join(" › ") || "raiz") + (s.durMs ? " · " + (s.durMs / 1000).toFixed(1).replace(".", ",") + " s" : "") + (s.status === "trim" && !s.noTrim && S.prefs.trimSilence ? " · começa no som" : ""), slot: "" });
  for (const e of S.effects) if (!S.hidden[e.id]) {
    const fr = S.items[e.id] && +S.items[e.id].frames;
    out.push({ id: e.id, t: e.t, n: e.name, meta: (e.t === "transicao" ? "Transição de " + (e.kind === "a" ? "áudio" : "vídeo") + " · no corte" + (fr ? " · " + fr + " frames" : "") : "Efeito de " + (e.kind === "a" ? "áudio" : "vídeo") + " · valores padrão"), slot: Object.keys(S.keys || {}).find((k) => S.keys[k] === e.id) || "" });
  }
  return out;
}
// pontuação do texto: começo do nome > começo de palavra > no meio > letras em ordem (erros de digitação leves)
function score(name, q) {
  if (!q) return 1;
  const k = FD.sk(name), i = FD.hitAt(name, q);
  if (i === 0) return 4;
  if (i === 1e6) return 2.5; // achou por palavras soltas ou tudo junto
  if (i > 0) return /\s/.test(k[i - 1]) ? 3 : 2;
  let j = 0; for (const ch of k) { if (ch === q[j]) j++; if (j === q.length) return 0.6; }
  return 0;
}
function groupOf(x) { return x.kh ? -1 : x.like ? 3 : x.weak ? 2 : x.fav ? 0 : x.freq > 0.05 || x.learn ? 1 : 2; }
function compute() {
  if (st.keep && st.list.length) { st.list.forEach((x) => { x.fav = S.favorites[x.id] != null; }); return; }
  const q = FD.skQ(st.q);
  const learned = S.learned[q.slice(0, 12)] || {};
  let L = items().filter((x) => st.f === "all" || x.t === st.f).map((x) => {
    const u = S.uses[x.id] || { n: 0, last: 0 };
    const days = u.last ? (Date.now() - u.last) / 864e5 : 999;
    const kh = q && x.slot && FD.keyHit(x.slot, st.q) ? 1 : 0;
    let sc = kh ? 5 : score(x.n, q), like = false;
    if (sc < 2 && !kh && q && x.t === "som" && FD.like(x.n, q)) { sc = Math.max(sc, 0.5); like = true; } // parecido: "woosh" → "whoosh", "vento" → "swoosh"
    return Object.assign(x, { kh, like, sc, fav: S.favorites[x.id] != null, favOrder: S.favorites[x.id] || 0, freq: u.n ? u.n * Math.pow(0.5, days / 14) : 0, uses: u.n, learn: learned[x.id] || 0 });
  }).filter((x) => x.sc > 0);
  if (!q) L = L.filter((x) => x.fav || x.uses > 0);
  // com algum nome que tem mesmo o texto digitado, as letras soltas em ordem (erro de digitação) vão para o fim,
  // mesmo sendo favorito ou muito usado: "onda" não pode trazer "Tiltado Shake(usar na camada…)" antes de "Onda"
  const real = L.some((x) => x.sc >= 2);
  L.forEach((x) => { x.weak = real && x.sc < 2; });
  const grp = groupOf;
  L.sort((a, b) => grp(a) - grp(b) || (a.weak ? 1 : 0) - (b.weak ? 1 : 0) || b.learn - a.learn || (a.fav && b.fav ? a.favOrder - b.favOrder : 0) || b.freq - a.freq || b.sc - a.sc || FD.cmp(a.n, b.n));
  // mesmo nome com números diferentes: a sequência sobe junta, na ordem dos números. Com número digitado, o que bate melhor vem antes.
  // Cada tipo na sua (preset, som...), e quem foi achado pela tecla fica sozinho no topo.
  L.forEach((x) => { x.g = groupOf(x); });
  const byNum = /\d/.test(q) ? (a, b) => b.sc - a.sc : null, keyed = L.filter((x) => x.kh), types = new Map();
  L = L.filter((x) => !x.kh); L.forEach((x, i) => { x.ix = i; if (!types.has(x.t)) types.set(x.t, []); types.get(x.t).push(x); });
  const blocks = [];
  types.forEach((T) => {
    let cur = null, key = null;
    for (const x of FD.seq(T, (y) => y.n, byNum)) { const k = FD.seqKey(x.n); if (k !== key) { cur = []; blocks.push(cur); key = k; } cur.push(x); }
  });
  blocks.forEach((B) => { B.ix = Math.min(...B.map((x) => x.ix)); const g = Math.min(...B.map((x) => x.g)); if (q.trim()) B.forEach((x) => { x.g = g; }); });
  blocks.sort((a, b) => a.ix - b.ix);
  if (q.trim()) L = keyed.concat(...blocks); // sem nada digitado: só favoritos e mais usados, sem puxar a sequência
  else L = keyed.concat(L);
  st.list = L.slice(0, 40); // a seção fica guardada: favoritar não muda o item de lugar
  st.act = Math.min(st.act, Math.max(0, st.list.length - 1));
}
function render(anim) {
  if (!S) return;
  FD.usePrefs(S);
  compute();
  $("filters").innerHTML = ORDER.map((f) => '<button class="f' + (st.f === f ? " on" : "") + '" data-f="' + f + '">' + LABEL[f] + "</button>").join("");
  const q = FD.skQ(st.q);
  let last = null, html = "", i = 0;
  const heads = { "-1": "Pela tecla", 0: "Favoritos", 1: "Mais usados", 2: "Outros resultados", 3: "Parecidos" };
  for (const x of st.list) {
    const g = x.g != null ? x.g : groupOf(x);
    if (g !== last) { html += '<div class="h' + (g >= 2 ? " o" : "") + '">' + heads[g] + "</div>"; last = g; }
    const at0 = q ? FD.hitAt(x.n, q) : -1, at = at0 === 1e6 || FD.sk(x.n).length !== x.n.length ? -1 : at0;
    const name = at >= 0 ? E(x.n.slice(0, at)) + "<b>" + E(x.n.slice(at, at + q.length)) + "</b>" + E(x.n.slice(at + q.length)) : E(x.n);
    html += '<button class="it' + (i === st.act ? " on" : "") + '" data-i="' + i + '" style="animation-delay:' + (anim ? Math.min(i, 10) * 18 : 0) + "ms;" + (anim ? "" : "animation:none") + '">' +
      (x.t === "preset" ? "" : '<span class="ic ' + x.t + '">' + FD.svg(x.t === "som" ? FD.icon.sons : x.t === "transicao" ? FD.icon.trans : FD.icon.efeito, 17) + "</span>") +
      '<span class="tx"><span>' + name + "</span><small>" + E(x.meta) + "</small></span>" +
      (!x.fav && x.uses ? '<span class="bd">' + x.uses + "×</span>" : "") +
      '<span class="fv' + (x.fav ? " on" : "") + (x.pop ? " pop" : "") + '" data-fv="' + i + '" role="button" title="' + (x.fav ? "Tirar dos favoritos" : "Favoritar") + '" aria-label="' + (x.fav ? "Tirar dos favoritos" : "Favoritar") + '">' + FD.svg(FD.icon.star, 16, 'fill="' + (x.fav ? "currentColor" : "none") + '"') + "</span>" +
      (x.slot ? '<span class="kc' + (x.kh ? " hit" : "") + '">' + FD.kbd(x.slot) + "</span>" : "") + "</button>";
    i++;
  }
  $("res").innerHTML = html || '<div class="none">' + (q ? "Nada encontrado para “" + E(st.q) + "”" : "Favorite presets ou use alguns: eles aparecem aqui sem digitar nada.") + "</div>";
  $("where").textContent = TARGET[S.prefs.target] || "";
  const on = $("res").querySelector(".it.on"); if (on) on.scrollIntoView({ block: "nearest" });
}
function choose(i, noSound) {
  const x = st.list[i]; if (!x) return;
  if (x.t === "som") { const s = S.sounds.find((y) => y.id === x.id); if (s && FD.player) FD.player.pause(); }
  close(() => window.fd.paletteRun(x.id, { noSound: !!noSound, query: FD.skQ(st.q) }));
}
function close(after) {
  hovOff();
  if (FD.player) { FD.player.pause(); FD.player = null; }
  $("pal").className = "pal out";
  setTimeout(() => { if (after) after(); else window.fd.paletteClose(); }, 110);
}
function previewActive() {
  const x = st.list[st.act];
  if (!x || x.t !== "som") { if (FD.player) { FD.player.pause(); FD.player = null; } return; }
  const s = S.sounds.find((y) => y.id === x.id); if (!s) return;
  const t = FD.trimOf(s, S.soundMeta[s.path], S.prefs);
  FD.preview(s.path, t.start, (S.soundMeta[s.path] && S.soundMeta[s.path].volumeDb != null) ? S.soundMeta[s.path].volumeDb : S.prefs.volumeDb, t.end);
}
$("q").addEventListener("input", (e) => { hovOff(); st.q = e.target.value; st.act = 0; st.keep = false; render(true); });
$("q").addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); hovOff(); HOV.wheel = 0; st.act = Math.min(st.act + 1, st.list.length - 1); render(false); previewActive(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); hovOff(); HOV.wheel = 0; st.act = Math.max(st.act - 1, 0); render(false); previewActive(); }
  else if (e.key === "Enter") { e.preventDefault(); choose(st.act, e.shiftKey); }
  else if (e.key === "Tab") { e.preventDefault(); st.f = ORDER[(ORDER.indexOf(st.f) + (e.shiftKey ? ORDER.length - 1 : 1)) % ORDER.length]; st.act = 0; st.keep = false; render(true); }
  else if (e.key === "Escape") { e.preventDefault(); if (st.q) { st.q = ""; e.target.value = ""; st.act = 0; st.keep = false; render(true); } else close(); }
});
$("res").addEventListener("click", (e) => {
  const f = e.target.closest("[data-fv]");
  if (f) { // estrela: favorita ou tira, sem aplicar nada
    e.preventDefault(); e.stopPropagation();
    const x = st.list[+f.dataset.fv]; if (!x) return;
    const on = S.favorites[x.id] == null;
    if (on) S.favorites[x.id] = Date.now(); else delete S.favorites[x.id];
    st.keep = true; st.list.forEach((y) => { y.pop = false; }); x.pop = on; render(false); x.pop = false;
    window.fd.set("fav", x.id, on); $("q").focus(); return;
  }
  const b = e.target.closest(".it"); if (b) choose(+b.dataset.i, e.shiftKey);
});
// passar o mouse num som toca a prévia (com uma pausinha, para não disparar tudo ao cruzar a lista).
// Só com o mouse andando de verdade: a lista mudar embaixo dele, ao digitar, não toca nada.
const HOV = { x: null, y: null, cx: 0, cy: 0, id: null, t: 0, wheel: 0, ws: 0 };
function hovOff() { clearTimeout(HOV.t); clearTimeout(HOV.ws); HOV.id = null; }
$("res").addEventListener("mousemove", (e) => {
  const first = HOV.x == null, moved = !first && (e.screenX !== HOV.x || e.screenY !== HOV.y); HOV.x = e.screenX; HOV.y = e.screenY; HOV.cx = e.clientX; HOV.cy = e.clientY;
  const b = e.target.closest(".it"), x = b && st.list[+b.dataset.i]; if (!moved || !x || x.id === HOV.id) return;
  hovOff(); HOV.id = x.id;
  HOV.t = setTimeout(() => { const now = st.list[st.act]; if (HOV.id === x.id && now && now.id === x.id) previewActive(); }, 110);
});
// rodinha: quando a lista para, toca o som que ficou embaixo do mouse (as setas também rolam a lista, mas aí quem toca é a seta)
$("res").addEventListener("wheel", (e) => { HOV.wheel = Date.now(); HOV.cx = e.clientX; HOV.cy = e.clientY; }, { passive: true });
$("res").addEventListener("scroll", () => {
  if (Date.now() - HOV.wheel > 400) return; HOV.wheel = Date.now(); clearTimeout(HOV.ws);
  HOV.ws = setTimeout(() => {
    const el = document.elementFromPoint(HOV.cx, HOV.cy), b = el && el.closest("#res .it"), x = b && st.list[+b.dataset.i]; if (!x || x.id === HOV.id) return;
    hovOff(); HOV.id = x.id; st.act = +b.dataset.i;
    document.querySelectorAll(".it.on").forEach((o) => o.classList.remove("on")); b.classList.add("on"); previewActive();
  }, 110);
}, true);
$("res").addEventListener("mouseleave", () => { const s = HOV.id; hovOff(); if (s && FD.player) { FD.player.pause(); FD.player = null; } });
$("res").addEventListener("mousemove", (e) => { const b = e.target.closest(".it"); if (b && +b.dataset.i !== st.act) { st.act = +b.dataset.i; document.querySelectorAll(".it.on").forEach((x) => x.classList.remove("on")); b.classList.add("on"); } });
$("filters").addEventListener("click", (e) => { const b = e.target.closest(".f"); if (b) { st.f = b.dataset.f; st.act = 0; st.keep = false; render(true); $("q").focus(); } });
window.fd.onState((s) => { S = s; render(false); });
window.fd.onPalette((what) => {
  if (what === "show") { hovOff(); HOV.x = null; st.q = ""; st.act = 0; st.keep = false; $("q").value = ""; $("pal").className = "pal"; render(true); requestAnimationFrame(() => { $("pal").className = "pal show"; $("q").focus(); }); }
  else $("pal").className = "pal out";
});
window.fd.state().then((s) => { S = s; render(true); });
