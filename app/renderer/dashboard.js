// ForeverDeck - by revmpt. Dashboard: biblioteca, sons, atalhos e configurações.
let S = null;
const ui = { tab: "lib", sel: null, q: "", chip: "all", anim: true, capture: null };
const $ = (id) => document.getElementById(id);
const E = FD.esc;

function toast(msg, bad) { const t = $("toast"); t.innerHTML = '<div class="' + (bad ? "bad" : "") + '">' + E(msg) + "</div>"; }
function keyOf(id) { for (const k of Object.keys(S.keys || {})) if (S.keys[k] === id) return k; return ""; }
function nameOf(id) { if (id === "busca") return "Busca rápida"; if (id === "repetir") return "Repetir o último"; const p = presetById(id); if (p) return p.name; if (/^[et]:/.test(id)) return id.slice(4); if (id.startsWith("s:")) return id.slice(2).split(/[\\/]/).pop(); return id; }
// botão que grava a tecla: clica, aperta a tecla, pronto
function keyBtn(id) {
  const k = keyOf(id), cap = ui.capture === id;
  return '<button class="keybtn' + (cap ? " cap" : "") + '" data-capture="' + E(id) + '" aria-label="Escolher tecla">' + (cap ? "Aperte a tecla…" : k ? FD.kbd(k) : "Escolher tecla") + "</button>" +
    (k && !cap ? '<button class="mini" data-unkey="' + E(id) + '">Tirar</button>' : "");
}
function presetById(id) { return S.lib.presets.find((p) => p.id === id); }
// efeitos e transições do Premiere (nativos e de terceiros), na Biblioteca junto com os presets
function fxById(id) { return /^[et]:/.test(id || "") ? (S.effects || []).find((e) => e.id === id) : null; }
function fxSub(e) { return (e.t === "transicao" ? "Transição de " : "Efeito de ") + (e.kind === "a" ? "áudio" : "vídeo") + (e.t === "transicao" ? " · entra no corte" : " · valores padrão"); }
function soundByPath(p) { return S.sounds.find((s) => s.path === p); }
function sndDb(s) { const m = S.soundMeta[s.path]; return m && m.volumeDb != null ? m.volumeDb : S.prefs.volumeDb; }
const pad = (n) => String(n).padStart(2, "0");
// animação só quando você navega (trocar de aba, abrir pasta…); atualizações que chegam sozinhas não piscam a tela
const FA = () => (ui.anim ? " fade" : "");
// troca o HTML só quando mudou de verdade
const last = {};
function put(id, html) { if (last[id] === html) return false; last[id] = html; $(id).innerHTML = html; return true; }
// onda pronta entra direto no HTML (sem piscar vazia antes)
function waveNow(file, n, start, cls, end) { const w = FD.waveReady(file, n); return w ? FD.waveHtml(w, start, cls, end) : ""; }

// ---------- navegação ----------
function navHtml() {
  const tabs = [["lib", "Biblioteca", S.lib.presets.length], ["sons", "Sons", S.sounds.length], ["keys", "Atalhos", Object.keys(S.keys || {}).filter((k) => S.keys[k] !== "busca" && S.keys[k] !== "repetir").length], ["cfg", "Configurações", ""]];
  return tabs.map(([id, label, n]) => '<button class="nav' + (ui.tab === id ? " on" : "") + '" data-tab="' + id + '" title="' + label + '">' + FD.svg(FD.icon[id]) + "<span>" + label + '</span><span class="n">' + n + "</span></button>").join("") +
    '<div class="quick">Busca rápida no Premiere<span>' + (keyOf("busca") ? FD.kbd(keyOf("busca")) : "sem tecla") + "</span><small>" + (S.prefs.keysPaused ? "Atalhos pausados (bandeja)." : "Com o Premiere na frente. Digitando num campo, a tecla digita normal.") + "</small></div>";
}

// ---------- biblioteca ----------
// mesmo nome com números diferentes fica junto, na ordem dos números; com número digitado, o que bate melhor vem antes
function seqRows(L, kh, q) {
  const near = (x) => { const i = FD.hitAt(x.name, q); return i < 0 ? 2e6 : i >= 1e6 ? 1e6 : 0; };
  const byNum = /\d/.test(q) ? (a, b) => near(a) - near(b) : null;
  return L.filter(kh).concat(FD.seq(L.filter((x) => !kh(x)), (x) => x.name, byNum));
}
function libRows() {
  const q = FD.skQ(ui.q);
  const fxOnly = ui.chip === "efeito" || ui.chip === "transicao";
  // dentro de uma pasta (sem busca): só o que está nela; os filtros continuam valendo
  const pf = !q && ui.pdir ? pbinById(ui.pdir) : null, inF = pf ? new Set(pf.ids) : null;
  let L = fxOnly ? [] : S.lib.presets.slice();
  if (inF) L = L.filter((p) => inF.has(p.id));
  const kh = (p) => (q && FD.keyHit(keyOf(p.id), ui.q) ? 1 : 0); // o preset da tecla digitada vem primeiro
  if (q) L = L.filter((p) => kh(p) || FD.hit(p.name, q) || FD.hit(p.folder.join(" "), q));
  if (ui.chip === "fav") L = L.filter((p) => S.favorites[p.id] != null);
  if (ui.chip === "video") L = L.filter((p) => !p.audio);
  if (ui.chip === "audio") L = L.filter((p) => p.audio);
  if (ui.chip === "sfx") L = L.filter((p) => S.items[p.id] && S.items[p.id].sounds && S.items[p.id].sounds.length);
  if (ui.chip === "key") L = L.filter((p) => keyOf(p.id));
  const fav = (p) => (S.favorites[p.id] != null ? 1 : 0), use = (p) => (S.uses[p.id] ? S.uses[p.id].n : 0);
  L.sort((a, b) => kh(b) - kh(a) || fav(b) - fav(a) || use(b) - use(a) || FD.cmp(a.name, b.name));
  L = seqRows(L, kh, q);
  // efeitos e transições: no filtro deles, nos favoritos, nos com atalho e, em "Todos", quando você busca
  let F = (S.effects || []).filter((e) => !S.hidden[e.id]);
  if (inF) {
    F = F.filter((e) => inF.has(e.id));
    if (fxOnly) F = F.filter((e) => e.t === ui.chip);
    else if (ui.chip === "fav") F = F.filter((e) => S.favorites[e.id] != null);
    else if (ui.chip === "key") F = F.filter((e) => keyOf(e.id));
    else if (ui.chip === "video" || ui.chip === "audio") F = F.filter((e) => (e.kind === "a") === (ui.chip === "audio"));
    else if (ui.chip === "sfx") F = [];
  } else if (fxOnly) F = F.filter((e) => e.t === ui.chip);
  else if (ui.chip === "fav") F = F.filter((e) => S.favorites[e.id] != null);
  else if (ui.chip === "key") F = F.filter((e) => keyOf(e.id));
  else if (ui.chip !== "all" || !q) F = [];
  if (q) F = F.filter((e) => kh(e) || FD.hit(e.name, q));
  F.sort((a, b) => kh(b) - kh(a) || fav(b) - fav(a) || use(b) - use(a) || FD.cmp(a.name, b.name));
  F = seqRows(F, kh, q);
  L.fx = F;
  return L;
}
// pastas de presets: só agrupam aqui no ForeverDeck (presets, efeitos e transições), com subpastas.
// Nada muda no Premiere nem no arquivo de presets.
const pbins = () => (Array.isArray(S.pbins) ? S.pbins : []);
const pbinById = (id) => pbins().find((b) => b.id === id);
const pbinKids = (parent) => pbins().filter((b) => (b.parent || null) === (parent || null)).sort((x, y) => FD.cmp(x.name, y.name));
function pbinTrail(b) { const out = []; let x = b, n = 0; while (x && n++ < 60) { out.unshift(x); x = x.parent ? pbinById(x.parent) : null; } return out; }
const pbinLabel = (b) => pbinTrail(b).map((x) => x.name).join(" › ");
const pbinOk = (id) => !!(presetById(id) || fxById(id));
function pbinAll() { const out = []; const walk = (p) => { for (const b of pbinKids(p)) { out.push(b); walk(b.id); } }; walk(null); return out; }
async function savePbins(list) { S.pbins = list; render(true); const r = await window.fd.set("pbins", list); if (r === false) toast("Não consegui salvar as pastas.", true); }
function newPbin(name, parent, ids) {
  const v = String(name || "").trim().slice(0, 40); if (!v) return null;
  const b = { id: "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: v, parent: parent || null, ids: (ids || []).filter((x, i, a) => a.indexOf(x) === i) };
  savePbins(pbins().concat([b])); return b;
}
function putInPbin(id, ids) {
  const b = pbinById(id); if (!b) return;
  savePbins(pbins().map((x) => (x.id === id ? Object.assign({}, x, { ids: x.ids.concat(ids.filter((i) => x.ids.indexOf(i) < 0)) }) : x)));
  toast((ids.length === 1 ? nameOf(ids[0]) : ids.length + " itens") + " em " + b.name);
}
function takeFromPbin(id, ids) { savePbins(pbins().map((x) => (x.id === id ? Object.assign({}, x, { ids: x.ids.filter((i) => ids.indexOf(i) < 0) }) : x))); }
function togglePbin(id, item) { const b = pbinById(id); if (!b) return; if (b.ids.indexOf(item) >= 0) takeFromPbin(id, [item]); else putInPbin(id, [item]); }
// desfazer a pasta: só some o agrupamento; as subpastas sobem um nível (nada é perdido)
function undoPbin(id) { const b = pbinById(id); if (!b) return;
  // pasta que veio do Premiere: não oferece de novo
  if (b.pm) { const sk = (Array.isArray(S.prefs.pmSkip) ? S.prefs.pmSkip : []).concat([b.pm]); S.prefs.pmSkip = sk; window.fd.set("pref", "pmSkip", sk); } savePbins(pbins().filter((x) => x.id !== id).map((x) => (x.parent === id ? Object.assign({}, x, { parent: b.parent || null }) : x))); }
function pbinBox(id) {
  const L = pbinAll();
  return '<section class="sec"><h3>Pastas</h3><div class="row2 secs">' +
    L.map((b) => '<button class="chip' + (b.ids.indexOf(id) >= 0 ? " on" : "") + '" data-pbinset="' + E(b.id) + '">' + E(pbinLabel(b)) + "</button>").join("") +
    (ui.pbinNewD ? '<input id="pbinind" class="num" placeholder="Nome da pasta" maxlength="40" aria-label="Nome da pasta nova">' : '<button class="chip add" data-act="pbinnewd">+ Nova pasta</button>') +
    '</div><p class="hint" style="margin:0">Só agrupa aqui no ForeverDeck. Dá para arrastar o preset da lista para uma pasta.</p></section>';
}
// pastas iguais às do Premiere: cria (ou completa) as pastas com os presets de cada pasta do Premiere.
// Não duplica, respeita nome trocado, não põe de volta o que você tirou e não oferece de novo o que você desfez.
const PMSEP = "\u0002";
function pmPlan() {
  const list = pbins().map((b) => Object.assign({}, b, { ids: b.ids.slice(), pmIds: (b.pmIds || []).slice() }));
  const skip = new Set(Array.isArray(S.prefs.pmSkip) ? S.prefs.pmSkip : []);
  let nf = 0, ni = 0; const byPm = new Map(list.filter((b) => b.pm).map((b) => [b.pm, b]));
  const mkId = () => "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  for (const p of S.lib.presets) {
    if (!p.folder || !p.folder.length) continue;
    let parent = null, key = "", node = null, skipped = false;
    for (const name of p.folder) {
      key = key ? key + PMSEP + name : name;
      if (skip.has(key)) { skipped = true; break; }
      node = byPm.get(key) || list.find((b) => !b.pm && (b.parent || null) === parent && b.name === name);
      if (!node) { node = { id: mkId(), name: String(name).slice(0, 40), parent, ids: [], pm: key, pmIds: [] }; list.push(node); nf++; }
      else if (!node.pm) { node.pm = key; node.pmIds = node.ids.slice(); }
      byPm.set(key, node); parent = node.id;
    }
    if (skipped || !node) continue;
    if (node.pmIds.indexOf(p.id) < 0) { node.pmIds.push(p.id); if (node.ids.indexOf(p.id) < 0) { node.ids.push(p.id); ni++; } }
  }
  return { list, nf, ni, changed: nf > 0 || ni > 0 };
}
function pmTile() {
  const P = pmPlan(); if (!P.changed) return "";
  const what = P.nf ? P.nf + (P.nf === 1 ? " pasta" : " pastas") + " com " + P.ni + (P.ni === 1 ? " preset" : " presets") : P.ni + (P.ni === 1 ? " preset novo" : " presets novos");
  return '<button class="bin add pm' + (ui.pmAsk ? " ask" : "") + '" data-act="pmfolders" title="Cria no ForeverDeck as mesmas pastas dos seus presets no Premiere. Nada muda no Premiere">' + FD.svg(PCFOLD, 18) +
    "<span><b>" + (ui.pmAsk ? "Clique de novo" : pbins().some((b) => b.pm) ? "Atualizar do Premiere" : "Pastas do Premiere") + "</b><small>" + (ui.pmAsk ? "Cria " + what + "; nada muda no Premiere" : what) + "</small></span></button>";
}
function pbinTile(b, i) {
  if (ui.pbinRen === b.id) return '<div class="bin mine new"><span class="bico">' + FD.svg(FD.icon.binMine, 20) + '</span><input id="pbinren" maxlength="40" value="' + E(b.name) + '" aria-label="Novo nome da pasta"></div>';
  const n = b.ids.filter(pbinOk).length, k = pbinKids(b.id).length;
  return '<button class="bin mine' + (ui.anim ? " in" : "") + (ui.pbinDrop === b.id ? " drop" : "") + '" data-pdir="' + E(b.id) + '" data-pbin="' + E(b.id) + '" title="Pasta do ForeverDeck · só agrupa, nada muda no Premiere" style="animation-delay:' + Math.min(i, 18) * 22 + 'ms">' +
    '<span class="bico">' + FD.svg(FD.icon.binMine, 20) + "</span><span><b>" + E(b.name) + "</b><small>" + n + (n === 1 ? " item" : " itens") + (k ? " · " + k + (k === 1 ? " pasta" : " pastas") : "") + "</small></span></button>";
}
// quantos itens cada filtro mostra agora (com a busca, conta o que a busca achou)
function chipN(id) { const k = ui.chip; ui.chip = id; const L = libRows(); ui.chip = k; return L.length + (L.fx ? L.fx.length : 0); }
function libCount() {
  const fx = S.effects || [], n = (t) => fx.filter((e) => e.t === t).length, pl = (x, a, b) => x + " " + (x === 1 ? a : b);
  const parts = [pl(S.lib.presets.length, "preset", "presets")];
  if (fx.length) parts.push(pl(n("efeito"), "efeito", "efeitos"), pl(n("transicao"), "transição", "transições"));
  return parts.join(" · ") + " do Premiere" + (S.lib.version ? " " + E(S.lib.version) : "");
}
function viewLib() {
  const L = libRows();
  const F = L.fx || [];
  if (!ui.sel || !(L.some((p) => p.id === ui.sel) || F.some((e) => e.id === ui.sel))) ui.sel = L[0] ? L[0].id : F[0] ? F[0].id : null;
  const chips = [["all", "Todos"], ["fav", "Favoritos"], ["video", "Vídeo"], ["audio", "Áudio"], ["sfx", "Com som"], ["key", "Com atalho"], ["efeito", "Efeitos"], ["transicao", "Transições"]];
  const pRow = (p, i) => {
    const f = S.favorites[p.id] != null, sl = keyOf(p.id), it = S.items[p.id], snd = it && it.sounds && it.sounds.length;
    return '<div class="row' + (ui.anim ? " in" : "") + (ui.sel === p.id ? " on" : "") + (ui.lsel && ui.lsel.has(p.id) ? " ms" : "") + '" style="animation-delay:' + Math.min(i, 14) * 22 + 'ms">' +
      '<button class="star' + (f ? " on" : "") + '" data-fav="' + E(p.id) + '" aria-label="' + (f ? "Tirar dos favoritos" : "Favoritar") + '">' + FD.svg(FD.icon.star, 17, 'fill="' + (f ? "currentColor" : "none") + '"') + "</button>" +
      '<button class="pick" data-sel="' + E(p.id) + '"><span class="names"><b>' + E(p.name) + "</b><small>" + E((p.folder.length ? p.folder.join(" › ") + " · " : "") + FD.fxLine(p)) + "</small></span>" +
      (snd ? '<span style="color:var(--sfx)" title="Tem som junto">' + FD.svg(FD.icon.sons, 16) + "</span>" : "") +
      '<span class="tag ' + E(FD.tagOf(p)) + '">' + E(FD.tagOf(p)) + '</span><span class="keycell' + (sl && ui.q.trim() && FD.keyHit(sl, ui.q) ? " hit" : "") + '">' + (sl ? FD.kbd(sl) : "") + "</span></button></div>";
  };
  const fRow = (e, i) => {
    const f = S.favorites[e.id] != null, sl = keyOf(e.id);
    return '<div class="row' + (ui.anim ? " in" : "") + (ui.sel === e.id ? " on" : "") + (ui.lsel && ui.lsel.has(e.id) ? " ms" : "") + '" style="animation-delay:' + Math.min(i, 14) * 22 + 'ms">' +
      '<button class="star' + (f ? " on" : "") + '" data-fav="' + E(e.id) + '" aria-label="' + (f ? "Tirar dos favoritos" : "Favoritar") + '">' + FD.svg(FD.icon.star, 17, 'fill="' + (f ? "currentColor" : "none") + '"') + "</button>" +
      '<button class="pick" data-sel="' + E(e.id) + '"><span class="names"><b>' + E(e.name) + "</b><small>" + E(fxSub(e)) + "</small></span>" +
      '<span class="tag fx' + (e.t === "transicao" ? " tr" : "") + '">' + (e.t === "transicao" ? "Transição" : "Efeito") + '</span><span class="keycell' + (sl && ui.q.trim() && FD.keyHit(sl, ui.q) ? " hit" : "") + '">' + (sl ? FD.kbd(sl) : "") + "</span></button></div>";
  };
  const inOrder = !!(ui.pdir && !ui.q.trim() && pbinById(ui.pdir));
  let rows = inOrder ? (() => { const ord = pbinById(ui.pdir).ids, all = L.map((x) => ({ x, fx: false })).concat(F.map((x) => ({ x, fx: true })));
    all.sort((a, b) => ord.indexOf(a.x.id) - ord.indexOf(b.x.id)); return all.map((it, i) => (it.fx ? fRow(it.x, i) : pRow(it.x, i))).join(""); })() : L.map(pRow).join("") + (inOrder ? "" : (F.length && L.length ? '<div class="lsep">Efeitos e transições do Premiere</div>' : "") + F.slice(0, 600).map((e, j) => fRow(e, L.length + j)).join(""));
  const fxEmpty = (ui.chip === "efeito" || ui.chip === "transicao") && !(S.effects || []).length ? '<div class="empty">Abra o painel do ForeverDeck no Premiere: a lista de efeitos e transições vem de lá.</div>' : "";
  // pastas do ForeverDeck no topo (sem busca), como na aba Sons; "+ Nova pasta" no fim
  const searching = !!ui.q.trim(), here = ui.pdir ? pbinById(ui.pdir) : null;
  const tiles = searching ? "" : pbinKids(here ? here.id : null).map(pbinTile).join("") + (here ? "" : pmTile()) + (ui.pbinNew ? '<div class="bin mine new"><span class="bico">' + FD.svg(FD.icon.binMine, 20) + '</span><input id="pbinin" maxlength="40" placeholder="Nome da pasta" aria-label="Nome da pasta nova"></div>'
    : '<button class="bin add" data-act="pbinnew" title="Pasta do ForeverDeck: junta presets, efeitos e transições, sem mexer no Premiere">' + FD.svg("M12 5v14M5 12h14", 18) + "<span><b>" + (here ? "Nova subpasta" : "Nova pasta") + "</b><small>do ForeverDeck</small></span></button>");
  const pbar = here && !searching ? '<div class="sbar pbar"><nav class="crumbs" aria-label="Pasta atual"><button class="crumb" data-pdir="">Biblioteca</button>' +
    pbinTrail(here).map((b, i, a) => '<span class="sepr">›</span>' + (i === a.length - 1 ? '<span class="crumb on mine">' + FD.svg(FD.icon.binMine, 13) + E(b.name) + "</span>" : '<button class="crumb" data-pdir="' + E(b.id) + '">' + E(b.name) + "</button>")).join("") + "</nav></div>" : "";
  const inEmpty = here && !rows ? '<div class="empty">Pasta vazia. Arraste presets da lista para cá, ou clique com o botão direito num preset › Colocar na pasta.</div>' : "";
  const err = S.lib.error ? '<div class="empty">' + E(S.lib.error) + '<br><br><button class="btn" data-act="pickpresets">Escolher arquivo de presets</button></div>' : "";
  return '<div class="view' + FA() + '"><div class="head"><div class="title"><h1>Biblioteca</h1><span class="sub">' + libCount() + '</span><span class="grow"></span><button class="mini" data-act="reload">Ler de novo</button></div>' +
    '<label class="search">' + FD.svg("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5", 17) + '<input id="q" placeholder="Buscar presets, efeitos e transições…" value="' + E(ui.q) + '" aria-label="Buscar presets, efeitos e transições"></label>' +
    '<div class="chips">' + chips.map(([id, l]) => '<button class="chip' + (ui.chip === id ? " on" : "") + '" data-chip="' + id + '">' + l + '<span class="cn">' + chipN(id) + "</span></button>").join("") + "</div>" + pbar + "</div>" +
    '<div class="list scroll' + (ui.pslide ? " slide-" + ui.pslide : "") + '">' + (err || ((tiles ? '<div class="bins pbins">' + tiles + "</div>" : "") + (rows || inEmpty || fxEmpty || (here ? "" : '<div class="empty">Nada por aqui.</div>')))) + "</div></div>";
}
// duração da transição, em frames (cada transição guarda a sua)
const trFrames = (e) => (S.items[e.id] && +S.items[e.id].frames) || 0;
function trDur(e) {
  const f = trFrames(e), opts = [0, 4, 6, 8, 10, 15, 30];
  const b = (n) => '<button class="' + (f === n ? "on" : "") + '" data-trf="' + n + '">' + (n ? n : "Padrão") + "</button>";
  const custom = f && !opts.includes(f);
  return '<div class="sec2"><span class="lbl">Duração <small>frames</small></span></div><div class="trd"><div class="seg" role="group" aria-label="Duração em frames">' + opts.map(b).join("") + "</div>" +
    '<input class="num trn' + (custom ? " on" : "") + '" type="number" min="1" max="600" step="1" placeholder="outro" value="' + (custom ? f : "") + '" aria-label="Outra duração em frames"></div>';
}
function fxDetail(e) {
  const tr = e.t === "transicao";
  return '<div class="dwrap' + FA() + '"><div class="dh"><span style="display:flex;gap:6px"><span class="k">' + (tr ? "TRANSIÇÃO" : "EFEITO") + '</span><span class="tag fx' + (tr ? " tr" : "") + '">' + (e.kind === "a" ? "Áudio" : "Vídeo") + "</span></span><h2>" + E(e.name) + '</h2><span class="sub">' + E(fxSub(e)) + "</span></div>" +
    '<section class="sec"><h3>Tecla' + (Date.now() - (ui.savedAt || 0) < 1600 ? '<span class="saved">' + FD.svg("M5 12.5l4.5 4.5L19 7.5", 11) + "Salvo</span>" : "") + '</h3><div class="row2">' + keyBtn(e.id) + "</div>" +
    (tr ? trDur(e) : "") +
    '<p class="hint" style="margin:0">' + (tr ? "Entra no corte da agulha, ou em todos os cortes dos clipes selecionados" + (trFrames(e) ? ", com " + trFrames(e) + " frames." : ", com a duração padrão (1 s).") : "Entra nos clipes selecionados (ou no da agulha) com os valores padrão do Premiere. Para usar valores seus, salve um preset no Premiere.") + "</p>" +
    '<button class="btn" data-act="test">Aplicar agora no Premiere</button></section>' + pbinBox(e.id) + "</div>";
}
// duração do som como vai para o Premiere (depois do corte); a original aparece pequena só no painel do som
const durTxt = (ms) => (ms < 1000 ? (ms / 1000).toFixed(2) : (ms / 1000).toFixed(1)).replace(".", ",") + " s";
function sndLen(s) {
  if (!s.durMs) return null;
  const t = sndTrim(s), a = t.start || 0, b = t.end || s.durMs, cut = Math.max(0, b - a);
  return { cut, dur: s.durMs, trimmed: s.durMs - cut >= 50 };
}
const sndLenTxt = (s) => { const L = sndLen(s); return L ? durTxt(L.cut) : ""; };
function soundDetail(s) {
  const L = sndLen(s), dur = L ? '<span class="dlen">' + durTxt(L.cut) + (L.trimmed ? "<small>de " + durTxt(L.dur) + "</small>" : "") + "</span>" : "";
  return '<div class="dwrap' + FA() + '"><div class="dh"><span class="dhx"><span class="k">SOM</span><button class="dx" data-act="sclose" title="Fechar (Esc)" aria-label="Fechar o painel do som">' + FD.svg("M6 6l12 12M18 6L6 18", 15) + '</button></span><h2>' + E(s.name) + '</h2><span class="sub">' + E((s.folder.length ? s.folder.join(" › ") + " · " : "") + s.file) + "</span></div>" +
    '<div class="snd"><div class="sndh">' + sndPlayBtn(s, "play", 13) + dur + starBtn(s) + "</div>" + sndEditor(s, 160) + "</div>" +
    '<button class="btn" data-act="insertsound">Inserir na agulha</button>' +
    '<p class="hint">Ou arraste o som da lista para a timeline. <b>Espaço</b> toca e pausa · <b>↑ ↓</b> trocam de som · <b>← →</b> andam a agulha · <b>I</b> e <b>O</b> marcam início e fim · <b>Alt + rodinha</b> dá zoom na onda.</p></div>';
}
function detail() {
  if (ui.tab === "sons") { const s = ui.ssel && soundByPath(ui.ssel); return s ? soundDetail(s) : ""; }
  if (ui.tab === "lib" && fxById(ui.sel)) return fxDetail(fxById(ui.sel));
  const p = presetById(ui.sel);
  if (ui.tab !== "lib" || !p) return "";
  const it = S.items[p.id] || {}, sounds = it.sounds || [];
  const fx = (p.effects.length ? p.effects : [{ name: "Sem efeitos", keyframes: 0 }]).map((e) => "<div><span>" + E(e.name) + "</span><span>" + (e.keyframes ? e.keyframes + " keyframes" : "estático") + "</span></div>").join("");
  const snd = sounds.map((s, i) => {
    const meta = soundByPath(s.path) || { path: s.path, durMs: 0, status: "" }, t = FD.trimOf(meta, S.soundMeta[s.path], S.prefs), trim = t.start;
    const v = s.volumeDb != null ? s.volumeDb : S.prefs.volumeDb;
    return '<div class="snd"><div class="sndh"><button class="play" data-play="' + E(s.path) + '" data-start="' + trim + '" data-end="' + t.end + '" data-db="' + v + '" aria-label="Ouvir no volume escolhido">' + FD.playIcon(13) + "</button><b>" + E(s.path.split(/[\\/]/).pop()) + '</b><button class="x" data-unsound="' + i + '" aria-label="Remover som">' + FD.svg("M6 6l12 12M18 6L6 18", 14) + "</button></div>" +
      (soundByPath(s.path) && meta.durMs ? '<div class="sec2"><span class="lbl">Início e fim</span>' + sndModes(meta) + "</div>" + sndWave(meta, 160, true) :
        '<div class="wave" draggable="false" data-wave="' + E(s.path) + '" data-n="160" data-start="' + trim + '" data-end="' + t.end + '">' + waveNow(s.path, 160, trim, "", t.end) + "</div>") +
      (meta.durMs ? '<span class="trim">' + E(sndTrimText(meta)) + "</span>" : "") +
      '<label class="vol"><span><span>Volume</span><b>' + FD.db(v) + '</b></span><input type="range" min="-30" max="6" step="0.5" value="' + v + '" data-vol="' + i + '"></label>' +
      '<div class="kv"><span>Faixa</span><span><b>' + (S.prefs.audioTrack === "auto" ? "Automática" : "A" + S.prefs.audioTrack) + '</b> <span style="color:var(--muted)">· ' + (S.prefs.audioTrack === "auto" ? "abaixo do áudio do vídeo" : "desce se ocupada") + "</span></span></div></div>";
  }).join("");
  return '<div class="dwrap' + FA() + '"><div class="dh"><span style="display:flex;gap:6px"><span class="k">PRESET</span><span class="tag ' + E(FD.tagOf(p)) + '">' + E(FD.tagOf(p)) + "</span></span><h2>" + E(p.name) + '</h2><span class="sub">Presets › ' + E(p.folder.concat(p.name).join(" › ")) + '</span></div><div class="fx">' + fx + "</div>" +
    '<section class="sec"><h3>Tecla</h3><div class="row2">' + keyBtn(p.id) + "</div>" +
    '<p class="hint" style="margin:0">Funciona com o Premiere na frente. Digitando num campo, a tecla digita normal.</p>' +
    '<button class="btn" data-act="test">Aplicar agora no Premiere</button></section>' +
    pbinBox(p.id) +
    '<section class="sec"><h3>Som junto' + (Date.now() - (ui.savedAt || 0) < 1600 ? '<span class="saved">' + FD.svg("M5 12.5l4.5 4.5L19 7.5", 11) + "Salvo</span>" : "") + "</h3>" + snd + '<button class="btn ghost" data-act="addsound">' + (sounds.length ? "Adicionar variação (sorteada a cada uso)" : "Anexar som") + "</button></section></div>";
}

// ---------- sons ----------
// Navega como os bins do Projeto do Premiere: pastas e subpastas, com o caminho no topo para voltar.
const SEP = "\u0001";
// pastas do ForeverDeck: só agrupam sons (guardadas na configuração, nunca mexem no disco)
const sbins = () => (Array.isArray(S.sbins) ? S.sbins : []);
const binById = (id) => sbins().find((b) => b.id === id);
const binSounds = (b) => (b ? b.paths.map(soundByPath).filter(Boolean) : []);
async function saveBins(list) { S.sbins = list; render(true); const r = await window.fd.set("sbins", list); if (r === false) toast("Não consegui salvar as pastas.", true); }
function newBin(name, paths) {
  const v = String(name || "").trim().slice(0, 40); if (!v) return null;
  const b = { id: "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: v, paths: (paths || []).filter((x, i, a) => a.indexOf(x) === i) };
  saveBins(sbins().concat([b])); return b;
}
function putInBin(id, paths) {
  const L = sbins().map((b) => (b.id === id ? { id: b.id, name: b.name, paths: b.paths.concat(paths.filter((p) => b.paths.indexOf(p) < 0)) } : b));
  const b = L.find((x) => x.id === id); if (!b) return;
  saveBins(L); toast((paths.length === 1 ? "1 som" : paths.length + " sons") + " em " + b.name);
}
function takeFromBin(id, paths) { saveBins(sbins().map((b) => (b.id === id ? { id: b.id, name: b.name, paths: b.paths.filter((p) => paths.indexOf(p) < 0) } : b))); }
// ordem própria numa pasta do PC: guardada só no ForeverDeck (os arquivos não mudam de nome nem de lugar)
const ordKey = (d) => d.root + "\u0001" + d.parts.join("\u0001");
const pcOrd = (d) => { const o = S.prefs.soundOrder; return o && Array.isArray(o[ordKey(d)]) ? o[ordKey(d)] : null; };
function pcSorted(d, L) {
  const o = pcOrd(d); if (!o) return L;
  const ix = new Map(o.map((p, i) => [p, i])), k = (s, i) => (ix.has(s.path) ? ix.get(s.path) : 1e6 + i); // sons novos vão para o fim
  return L.map((s, i) => [s, k(s, i)]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
}
function savePcOrd(d, paths) {
  const o = Object.assign({}, S.prefs.soundOrder || {});
  if (paths) o[ordKey(d)] = paths; else delete o[ordKey(d)];
  S.prefs.soundOrder = o; render(true); window.fd.set("pref", "soundOrder", o);
}
function sndDir() {
  const roots = S.prefs.soundFolders;
  let d = ui.sdir;
  if (d && d.recent) return recentSounds().length ? d : null;
  if (d && d.bin) return binById(d.bin) ? d : null;
  if (d && !roots.includes(d.root)) d = null;
  if (!d && roots.length === 1) d = { root: roots[0], parts: [] };
  return d;
}
const PCFOLD = "M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z";
const baseName = (f) => String(f).split(/[\\/]/).filter(Boolean).pop() || f;
function sndTrim(s) { return FD.trimOf(s, S.soundMeta[s.path], S.prefs); }
const isFav = (s) => S.favorites[s.id] != null;
// favoritos primeiro, depois os mais usados, depois em ordem de nome
// (sons com o mesmo nome e números diferentes ficam juntos, na ordem dos números)
function sndSort(L, q) { const u = (s) => (S.uses[s.id] && S.uses[s.id].n) || 0; return seqRows(L.slice().sort((a, b) => (isFav(b) - isFav(a)) || (u(b) - u(a)) || FD.cmp(a.name, b.name)), () => 0, q || ""); }
// Recentes: os últimos sons usados no Premiere (inserir ou arrastar), do mais novo para o mais antigo
const RECENT_MAX = 20;
function recentSounds() {
  const at = (s) => (S.uses[s.id] && S.uses[s.id].last) || 0;
  return S.sounds.filter((s) => at(s) > 0 && !s.missing).sort((a, b) => at(b) - at(a)).slice(0, RECENT_MAX);
}
const CLOCK = "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2";
function recentTile() {
  const n = recentSounds().length; if (!n) return "";
  return '<button class="bin recent' + (ui.anim ? " in" : "") + '" data-sdir="{&quot;recent&quot;:1}" title="Os últimos ' + RECENT_MAX + ' sons que você usou no Premiere"><span class="bico">' + FD.svg(CLOCK, 20) + "</span><span><b>Recentes</b><small>" + n + (n === 1 ? " som" : " sons") + "</small></span></button>";
}
function starBtn(s) { const f = isFav(s); return '<button class="star' + (f ? " on" : "") + '" data-fav="' + E(s.id) + '" aria-label="' + (f ? "Tirar dos favoritos" : "Favoritar") + '" title="' + (f ? "Tirar dos favoritos" : "Favoritar: fica no topo") + '">' + FD.svg(FD.icon.star, 15) + "</button>"; }
function sndPlayBtn(s, cls, size) { const t = sndTrim(s); return '<button class="' + cls + '" data-play="' + E(s.path) + '" data-start="' + t.start + '" data-end="' + t.end + '" data-db="' + sndDb(s) + '" aria-label="Tocar ou pausar (Espaço)">' + FD.playIcon(size) + "</button>"; }
// curva do fade (sobe rápido e assenta suave, como o ouvido percebe); o fade out é o espelho
const FADE_SVG = (k) => '<span class="fdz ' + k + '"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="sh" d="M0 0H100C62 2 28 30 0 100Z"/><path class="ln" d="M0 100C28 30 62 2 100 0"/></svg></span>';
// onda; no editor ganha os quadradinhos de fade nas pontas, e no modo manual as agulhas de início e fim
// zoom na onda do editor (Alt + rodinha): z = quantas vezes maior, o = onde começa a parte visível (0 a 1)
ui.zoom = ui.zoom || {};
const zoomOf = (path) => ui.zoom[path] || { z: 1, o: 0 };
// com zoom, a onda é desenhada com mais detalhe (até 4096 pontos)
const zoomN = (n, z) => { let b = 1; while (b < z && n * b * 2 <= 4096) b *= 2; return n * b; };
function zoomUi(z, o) {
  if (z <= 1.001) return '<span class="zinfo"></span><span class="zbar"><i></i><u class="zn"></u></span>';
  return '<span class="zinfo on">Zoom ' + (z < 10 ? z.toFixed(1).replace(".", ",").replace(",0", "") : Math.round(z)) + "×</span>" +
    '<span class="zbar on" title="Arraste para andar · puxe as pontas para dar zoom"><i style="left:' + (o * 100).toFixed(2) + "%;width:" + (100 / z).toFixed(2) + '%"><b class="ze l"></b><b class="ze r"></b></i><u class="zn"></u></span>';
}
function sndWave(s, n, edit) {
  if (s.missing) return '<div class="wave"></div>';
  const t = sndTrim(s), man = edit && t.mode === "manual" && s.durMs > 0, a = man ? 0 : t.start, b = man ? 0 : t.end, cls = s.status === "check" && t.mode === "auto" ? "r" : "";
  const Z = edit ? zoomOf(s.path) : { z: 1, o: 0 }, nn = Z.z > 1 ? zoomN(n, Z.z) : n;
  // a onda com mais detalhe ainda não está pronta: mostra a normal até ela ficar pronta (sem piscar)
  let inner = waveNow(s.path, nn, a, cls, b), lo = "";
  if (!inner && nn !== n) { inner = waveNow(s.path, n, a, cls, b); if (inner) lo = ' data-lo="1"'; }
  const w = '<div class="wave" draggable="false" data-wave="' + E(s.path) + '" data-n="' + nn + '"' + lo + ' data-start="' + a + '" data-end="' + b + '" data-cls="' + cls + '">' + inner + "</div>";
  if (!edit || !(s.durMs > 0)) return w;
  const dur = s.durMs, f = FD.fadesOf(S.soundMeta[s.path]), pc = (ms) => ((ms / dur) * 100).toFixed(2) + "%";
  const pin = t.start, pout = t.end || dur;
  return '<div class="wedit' + (man ? " man" : "") + (Z.z > 1 ? " zm" : "") + '" data-edit="' + E(s.path) + '" data-dur="' + dur + '" data-n0="' + n + '" style="--in:' + pc(pin) + ";--out:" + pc(pout) + ";--fi:" + pc(f.fi) + ";--fo:" + pc(f.fo) + ";--z:" + Z.z + ";--zo:" + Z.o + '">' + zoomUi(Z.z, Z.o) + '<div class="wz">' + w +
    (man ? '<span class="shade a"></span><span class="shade b"></span>' : "") +
    FADE_SVG("fi") + FADE_SVG("fo") +
    '<span class="fh fhi' + (f.fi ? " on" : "") + '" data-f="in" title="Fade in · arraste (duplo clique zera)"></span><span class="fh fho' + (f.fo ? " on" : "") + '" data-f="out" title="Fade out · arraste (duplo clique zera)"></span>' +
    (man ? '<span class="hd hin" data-h="in" title="Início · arraste (ou I na agulha)"></span><span class="hd hout" data-h="out" title="Fim · arraste (ou O na agulha)"></span>' : "") + "</div></div>";
}
function sndTrimText(s) {
  const f = FD.fadesOf(S.soundMeta[s.path]), fl = fadeTxt(f.fi, f.fo);
  return sndTrimBase(s) + (fl ? " · " + fl : "");
}
function fadeTxt(fi, fo) { return fi && fo ? "fade in e fade out" : fi ? "fade in" : fo ? "fade out" : ""; }
function sndTrimBase(s) {
  if (s.missing) return "O arquivo não está mais no lugar. Se você moveu ou renomeou, arraste ele para a pasta de novo.";
  const t = sndTrim(s), sec = (ms) => (ms / 1000).toFixed(2).replace(".", ",") + " s";
  if (t.mode === "off") return "Toca do começo ao fim, sem cortar nada";
  if (t.mode === "manual") return "Começa em " + sec(t.start) + " · termina " + (t.end ? "em " + sec(t.end) : "no fim");
  if (!S.prefs.trimSilence) return "Corte automático desligado nas Configurações";
  return s.status === "trim" ? (s.startMs >= 10 ? "Corta " + (s.startMs / 1000).toFixed(2).replace(".", ",") + " s de silêncio do começo" : "Corta o silêncio do começo") : s.status === "check" ? "Começa baixinho: na dúvida, não cortei" : s.status === "clean" ? "Já começa no som: nada a cortar" : s.status === "error" ? "Não consegui abrir este arquivo" : "Analisando…";
}
function sndModes(s, noLoop) {
  const m = sndTrim(s).mode, b = (k, l) => '<button class="' + (m === k ? "on" : "") + '" data-tmode="' + k + '" data-path="' + E(s.path) + '">' + l + "</button>";
  const lp = !!S.prefs.loopPreview;
  if (noLoop) return '<div class="seg" role="group" aria-label="Início e fim">' + b("auto", "Automático") + b("off", "Sem corte") + b("manual", "Manual") + "</div>";
  return '<span class="segw"><div class="seg" role="group" aria-label="Início e fim">' + b("auto", "Automático") + b("off", "Sem corte") + b("manual", "Manual") + "</div>" +
    '<button class="loopb' + (lp ? " on" : "") + '" data-act="loop" aria-pressed="' + lp + '" title="Repetir o trecho ao ouvir: ' + (lp ? "ligado" : "desligado") + '">' + FD.svg("M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4", 14) + "</button></span>";
}
function sndVol(s) {
  const v = sndDb(s), own = S.soundMeta[s.path] && S.soundMeta[s.path].volumeDb != null;
  return '<label class="vol"><span><span>Volume' + (own ? "" : " · padrão") + "</span>" + '<b class="dbed" data-dbed="' + E(s.path) + '" tabindex="0" title="Clique para digitar o volume">' + FD.db(v) + '</b></span><input type="range" min="-30" max="6" step="0.5" value="' + v + '" data-svol="' + E(s.path) + '"></label>' +
    (own ? '<div class="row2"><button class="mini" data-svoldef="' + E(s.path) + '">Usar o padrão (' + FD.db(S.prefs.volumeDb) + ")</button></div>" : "");
}
function sndEditor(s, n) {
  return '<div class="sec2"><span class="lbl">Início e fim</span>' + sndModes(s) + "</div>" + sndWave(s, n, true) + '<span class="trim">' + E(sndTrimText(s)) + "</span>" + sndVol(s);
}
const MISS = '<span class="miss" title="O arquivo foi movido, renomeado ou apagado no Windows. Arraste ele de novo para a pasta.">Arquivo fora do lugar</span>';
function sndRow(s, i) {
  const on = ui.ssel === s.path, t = sndTrim(s), own = S.soundMeta[s.path] && S.soundMeta[s.path].volumeDb != null;
  return '<div class="srow' + (ui.anim && i < 24 ? " in" : "") + (on ? " on" : "") + (ui.msel && ui.msel.has(s.path) ? " ms" : "") + '" data-ssel="' + E(s.path) + '" draggable="true" data-dragfile="' + E(s.path) + '" style="animation-delay:' + Math.min(i, 24) * 18 + 'ms">' +
    sndPlayBtn(s, "pl", 14) +
    '<span class="nm"><b>' + E(s.name) + "</b><small>" + E((ui.sq || ui.sfilter ? (s.folder.join(" › ") || baseName(s.root)) + " · " : "") + (s.missing ? "" : s.durMs ? sndLenTxt(s) : s.file)) + (s.missing ? MISS : "") + "</small></span>" +
    sndWave(s, 96, false) + starBtn(s) +
    '<button class="vpill' + (own ? " own" : "") + '" data-vpill="' + E(s.path) + '" title="Volume · role a roda do mouse para ajustar">' + FD.db(sndDb(s)) + "</button></div>" +
    (on ? sndInline(s) : "");
}
// lista (padrão) ou ícones, como no painel Projeto do Premiere: só a onda e o nome
const sView = () => (S.prefs.soundView === "list" || !S.prefs.soundView ? "list" : "grid");
const sZoom = () => Math.max(110, Math.min(320, +S.prefs.soundZoom || (S.prefs.soundView === "gridl" ? 230 : 150)));
function viewSeg() {
  const v = sView(), b = (k, d, t) => '<button class="' + (v === k ? "on" : "") + '" data-sview="' + k + '" title="' + t + '" aria-label="' + t + '">' + FD.svg(d, 15) + "</button>";
  // zoom dos ícones, como o controle do painel Projeto do Premiere
  const z = v === "grid" ? '<label class="zoom" title="Tamanho dos ícones">' + FD.svg("M4 7h6v6H4z", 12) + '<input type="range" min="110" max="320" step="2" value="' + sZoom() + '" data-szoom="1" style="--v:' + (((sZoom() - 110) / 210) * 100).toFixed(1) + '%" aria-label="Tamanho dos ícones">' + FD.svg("M3 4h14v14H3z", 15) + "</label>" : "";
  return '<div class="vbar">' + z + '<div class="vseg" role="group" aria-label="Visualização">' + b("list", "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01", "Lista") +
    b("grid", "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z", "Ícones") + "</div></div>";
}
function sndList(L) {
  if (sView() === "list") return L.map(sndRow).join("");
  const z = sZoom();
  return '<div class="tiles" style="--tw:' + z + "px;--th:" + Math.round(z * 0.46) + 'px">' + L.map(sndTile).join("") + "</div>";
}
function sndTile(s, i) {
  const on = ui.ssel === s.path, fav = isFav(s), big = sZoom() > 200;
  return '<div class="tile' + (ui.anim && i < 40 ? " in" : "") + (on ? " on" : "") + (ui.msel && ui.msel.has(s.path) ? " ms" : "") + '" data-ssel="' + E(s.path) + '" draggable="true" data-dragfile="' + E(s.path) + '" style="animation-delay:' + Math.min(i, 40) * 14 + 'ms">' +
    '<div class="tw">' + sndWave(s, big ? 90 : 56, false) + sndPlayBtn(s, "pl tpl", 12) + (fav ? '<span class="tfav">' + FD.svg(FD.icon.star, 11) + "</span>" : "") + "</div>" +
    '<span class="tn"><b title="' + E(s.name) + '">' + E(s.name) + "</b><small>" + (s.missing ? MISS : s.durMs ? sndLenTxt(s) : "") + "</small></span></div>";
}
// controles do som dentro da lista (aparecem quando a janela está estreita e o painel da direita some)
function sndInline(s) {
  return '<div class="sx' + FA() + '">' + sndEditor(s, 96) + '<div class="row2"><button class="btn" data-act="insertsound">Inserir na agulha</button></div></div>';
}
function binTile(b, i) {
  const n = binSounds(b).length, ren = ui.binRen === b.id;
  if (ren) return '<div class="bin mine new"><span class="bico">' + FD.svg(FD.icon.binMine, 20) + '</span><input id="binren" maxlength="40" value="' + E(b.name) + '" aria-label="Novo nome da pasta"></div>';
  return '<button class="bin mine' + (ui.anim ? " in" : "") + (ui.binDrop === b.id ? " drop" : "") + '" data-sdir="' + E(JSON.stringify({ bin: b.id })) + '" data-sbin="' + E(b.id) + '" title="Pasta do ForeverDeck · só agrupa, não mexe nos arquivos" style="animation-delay:' + Math.min(i, 18) * 22 + 'ms">' +
    '<span class="bico">' + FD.svg(FD.icon.binMine, 20) + "</span><span><b>" + E(b.name) + "</b><small>" + n + (n === 1 ? " som" : " sons") + "</small></span></button>";
}
function viewSons() {
  const st = { trim: 0, clean: 0, check: 0, wait: 0 };
  for (const s of S.sounds) { const m = FD.trimMode(S.soundMeta[s.path]); if (m === "manual") st.trim++; else if (m === "off") st.clean++; else st[s.status === "trim" ? "trim" : s.status === "check" || s.status === "error" ? "check" : s.status === "clean" ? "clean" : "wait"]++; }
  const roots = S.prefs.soundFolders, d = sndDir(), q = FD.skQ(ui.sq || "");
  let body = "", crumbs = "";
  const any = roots.length || sbins().length || ui.binNew; // sem pasta de sons, as pastas do ForeverDeck (com sons do Explorador) também valem
  if (!any) body = '<div class="empty">Escolha a pasta onde ficam seus efeitos sonoros. As subpastas viram pastas aqui, como os bins do Premiere.<br>Ou arraste sons do Explorador do Windows para cá.</div>';
  else if (ui.sfilter) {
    const L = sndSort(S.sounds.filter((s) => FD.trimMode(S.soundMeta[s.path]) === "auto" && (s.status === "check" || s.status === "error")));
    body = L.length ? sndList(L) : '<div class="empty">Nada para conferir.</div>';
    crumbs = '<span class="crumb on">Para conferir</span>';
  } else if (q) {
    const L = sndSort(S.sounds.filter((s) => FD.hit(s.name, q) || FD.hit(s.folder.join(" "), q) || FD.hit(s.file || "", q)), q);
    // parecidos: erro de digitação ("woosh" → "whoosh") e mesma família ("vento" → "swoosh"), sempre depois dos exatos
    const have = new Set(L.map((s) => s.path)), L2 = L.length >= 300 ? [] : sndSort(S.sounds.filter((s) => !have.has(s.path) && (FD.like(s.name, q) || FD.like(s.folder.join(" "), q)))).slice(0, 300 - L.length);
    body = L.length || L2.length ? (L.length ? sndList(L.slice(0, 300)) : "") + (L2.length ? '<div class="simh"><b>Parecidos</b><small>' + L2.length + (L2.length === 1 ? " som com nome parecido" : " sons com nome parecido") + "</small></div>" + sndList(L2) : "")
      : '<div class="empty">Nenhum som com “' + E(ui.sq) + "”.</div>";
    crumbs = '<span class="crumb on">' + L.length + " resultado" + (L.length === 1 ? "" : "s") + "</span>";
  } else if (d && d.recent) {
    body = sndList(recentSounds());
    const home = roots.length === 1 ? [JSON.stringify({ root: roots[0], parts: [] }), baseName(roots[0])] : ['{"top":1}', "Sons"];
    crumbs = '<button class="crumb" data-sdir="' + E(home[0]) + '">' + E(home[1]) + '</button><span class="sepr">›</span><span class="crumb on mine">' + FD.svg(CLOCK, 13) + "Recentes</span>";
  } else if (d && d.bin) {
    // dentro de uma pasta do ForeverDeck
    const b = binById(d.bin), files = binSounds(b);
    body = files.length ? sndList(files) : '<div class="empty">Pasta vazia. Arraste sons para cá (daqui ou do Explorador do Windows), ou clique com o botão direito num som › Colocar na pasta.</div>';
    const parts = [];
    if (roots.length > 1 || !roots.length) parts.push(['{"top":1}', "Sons"]);
    else parts.push([JSON.stringify({ root: roots[0], parts: [] }), baseName(roots[0])]);
    crumbs = parts.map(([go, nm]) => '<button class="crumb" data-sdir="' + E(go) + '">' + E(nm) + "</button>").join("") + '<span class="sepr">›</span><span class="crumb on mine">' + FD.svg(FD.icon.binMine, 13) + E(b.name) + "</span>";
  } else {
    // pastas e sons do lugar onde você está
    const here = d ? S.sounds.filter((s) => s.root === d.root && d.parts.every((p, i) => s.folder[i] === p)) : S.sounds;
    const bins = new Map();
    if (!d) for (const r of roots) bins.set(r, { name: baseName(r), n: 0, go: JSON.stringify({ root: r, parts: [] }) });
    for (const s of here) {
      if (!d) { const b = bins.get(s.root); if (b) b.n++; continue; }
      if (s.folder.length > d.parts.length) {
        const nm = s.folder[d.parts.length], k = nm;
        if (!bins.has(k)) bins.set(k, { name: nm, n: 0, go: JSON.stringify({ root: d.root, parts: d.parts.concat([nm]) }) });
        bins.get(k).n++;
      }
    }
    const files = d ? pcSorted(d, sndSort(here.filter((s) => s.folder.length === d.parts.length))) : [];
    const tiles = Array.from(bins.values()).sort((a, b) => FD.cmp(a.name, b.name)).map((b, i) =>
      '<button class="bin' + (ui.anim ? " in" : "") + '" data-sdir="' + E(b.go) + '" data-pcdir="' + E(b.go) + '" style="animation-delay:' + Math.min(i, 18) * 22 + 'ms">' + FD.svg("M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z", 20) +
      "<span><b>" + E(b.name) + "</b><small>" + b.n + (b.n === 1 ? " som" : " sons") + "</small></span></button>").join("");
    // as pastas do ForeverDeck ficam no começo (só no primeiro nível), com cor própria; "+ Nova pasta" no fim
    const top = !d || !d.parts.length;
    const mine = top ? recentTile() + sbins().map((b, i) => binTile(b, i)).join("") : "";
    const add = !top ? "" : ui.binNew ? '<div class="bin mine new"><span class="bico">' + FD.svg(FD.icon.binMine, 20) + '</span><input id="binin" maxlength="40" placeholder="Nome da pasta" aria-label="Nome da pasta nova"></div>'
      : '<button class="bin add" data-act="binnew" title="Pasta do ForeverDeck: junta sons de qualquer lugar, sem mexer nos arquivos">' + FD.svg("M12 5v14M5 12h14", 18) + "<span><b>Nova pasta</b><small>do ForeverDeck</small></span></button>";
    const allTiles = mine + tiles + add;
    const ordn = d && files.length && pcOrd(d) ? '<div class="ordn">' + FD.svg("M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3", 13) + "Na ordem que você arrumou · os arquivos não mudam" + '<button data-act="pcord0">Voltar à ordem automática</button></div>' : "";
    body = (allTiles ? '<div class="bins">' + allTiles + "</div>" : "") + ordn + (files.length ? sndList(files) : "") + (!tiles && !files.length && !(top && sbins().length) ? '<div class="empty">Pasta vazia.</div>' : "");
    // caminho: Sons › SFX › Impactos
    const parts = [];
    if (roots.length > 1) parts.push(['{"top":1}', "Sons"]);
    if (d) { parts.push([JSON.stringify({ root: d.root, parts: [] }), baseName(d.root)]); d.parts.forEach((p, i) => parts.push([JSON.stringify({ root: d.root, parts: d.parts.slice(0, i + 1) }), p])); }
    if (!parts.length) parts.push(['{"top":1}', "Sons"]);
    crumbs = parts.map(([go, nm], i) => i === parts.length - 1 ? '<span class="crumb on">' + E(nm) + "</span>" : '<button class="crumb" data-sdir="' + E(go) + '">' + E(nm) + "</button>").join('<span class="sepr">›</span>');
  }
  // a pasta do PC fica ao lado do título, sem X (parar de usar só pelo botão direito, com 2 cliques)
  const src = !roots.length ? '<button class="btn" data-act="addfolder">Escolher a pasta de sons</button>' :
    '<div class="srcs">' + roots.map((f, i) => '<button class="src' + (d && !d.bin && !d.recent && d.root === f ? " on" : "") + '" data-sroot="' + i + '" title="Pasta do PC: ' + E(f) + ' · botão direito para mais opções">' + FD.svg(PCFOLD, 15) + "<b>" + E(baseName(f)) + "</b><small>pasta do PC</small></button>").join("") +
    '<button class="srcadd" data-act="addfolder" title="Adicionar outra pasta do PC" aria-label="Adicionar outra pasta do PC">' + FD.svg("M12 5v14M5 12h14", 14) + "</button></div>";
  return '<div class="pane sons' + FA() + '"><div class="title"><h1>Sons</h1>' + src + '<span class="grow"></span>' + playVolBox() + "</div>" +
    (S.sounds.length || S.importing ? '<div class="sstat">' + (S.importing ? '<span class="imp">Importando no Premiere… ' + S.importing.done + "/" + S.importing.total + "</span>" : "") + '<span>' + S.sounds.length + " sons</span><span>" + st.trim + " com silêncio cortado</span>" + (st.check ? '<button class="sfil' + (ui.sfilter ? " on" : "") + '" data-sfilter="1">' + (ui.sfilter ? "Mostrar todos" : st.check + " para conferir") + "</button>" : "") + (st.wait ? "<span>" + st.wait + " analisando…</span>" : "") + "</div>" : "") +
    (any ? '<div class="sbar"><nav class="crumbs" aria-label="Pasta atual">' + crumbs + '</nav>' + viewSeg() + '<label class="search mini-s">' + FD.svg("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5", 15) + '<input id="sq" placeholder="Buscar som…" value="' + E(ui.sq || "") + '" aria-label="Buscar som"></label></div>' : "") +
    '<div class="scroll slist' + (ui.slide ? " slide-" + ui.slide : "") + '">' + body + "</div></div>";
}

// ---------- atalhos ----------
function viewKeys() {
  const order = (x, y) => (x.length - y.length) || FD.cmp(x, y);
  const list = Object.keys(S.keys || {}).filter((k) => S.keys[k] && S.keys[k] !== "busca" && S.keys[k] !== "repetir").sort(order);
  const row = (id, i, sub) => '<div class="krow' + (ui.anim ? " in" : "") + '" style="animation-delay:' + i * 25 + 'ms"><span><b>' + E(nameOf(id)) + "</b><small>" + sub + "</small></span>" + keyBtn(id) + "</div>";
  const rows = list.map((k, i) => { const id = S.keys[k], p = presetById(id), it = S.items[id] || {};
    return row(id, i + 2, p ? E(FD.fxLine(p)) + (it.sounds && it.sounds.length ? " + som" : "") + (it.oldKey ? " · veio do Preset Pilot" : "") : "Não existe mais no Premiere"); }).join("");
  const log = (S.log || []).map((l) => '<div><b class="' + (l.ok ? "good" : "bad") + '">' + (l.ok ? "OK" : "Falhou") + "</b><span>" + E(l.msg) + "</span><small>" + (l.ms ? (Math.max(0.1, l.ms / 1000)).toFixed(1).replace(".", ",") + " s" : "") + "</small></div>").join("");
  const warn = S.ppRunning ? '<div class="note bad">O Preset Pilot está aberto. Feche ele (perto do relógio) para as teclas não aplicarem duas vezes.</div>' : S.prefs.keysPaused ? '<div class="note">Atalhos pausados. Para voltar, desmarque “Pausar atalhos” no ícone perto do relógio.</div>' : "";
  return '<div class="pane scroll' + FA() + '"><div class="title"><h1>Atalhos</h1><span class="sub">Com o Premiere na frente · digitando num campo, a tecla digita normal</span></div>' + warn +
    '<div style="display:flex;flex-direction:column;gap:6px">' + row("busca", 0, "Abre a busca em cima do Premiere") + row("repetir", 1, "Aplica de novo o último") + rows + "</div>" +
    (list.length ? "" : '<p class="hint" style="margin:0">Para dar uma tecla a um preset, escolha ele na Biblioteca e clique em “Escolher tecla”.</p>') +
    "<h3>Últimas aplicações</h3>" + (log ? '<div class="log">' + log + "</div>" : '<p class="hint" style="margin:0">Nada aplicado ainda.</p>') + "</div>";
}

// ---------- configurações ----------
function tgl(key, label, hint, on) { return '<div class="opt"><span><b>' + label + "</b><small>" + hint + '</small></span><button class="tg' + (on ? " on" : "") + '" aria-label="' + label + '" aria-pressed="' + !!on + '" data-pref="' + key + '"><i></i></button></div>'; }
function sel(key, label, hint, val, options) { return '<div class="opt"><span><b>' + label + "</b><small>" + hint + '</small></span><select data-select="' + key + '" aria-label="' + label + '">' + options.map(([v, l]) => '<option value="' + v + '"' + (String(val) === String(v) ? " selected" : "") + ">" + l + "</option>").join("") + "</select></div>"; }
function updateRow() {
  const U = S.update || {}, v = E(U.version || "");
  const txt = { checking: "Procurando…", uptodate: "Você está na versão mais nova", available: "Versão " + v + " disponível", downloading: "Baixando a versão " + v + "… " + (U.progress || 0) + "%",
    ready: "Versão " + v + " disponível", installing: "Instalando…", skipped: "Versão " + v + " pulada", error: E(U.error || "") }[U.status] || "Versão " + E(S.version);
  const btn = U.status === "ready" ? '<button class="btn" data-act="upinstall">Atualizar agora</button><button class="btn" data-act="upskip">Pular esta versão</button>'
    : U.status === "available" ? '<button class="btn" data-act="upcheck">Baixar</button><button class="btn" data-act="upskip">Pular esta versão</button>'
    : '<button class="btn" data-act="upcheck"' + (U.status === "checking" || U.status === "downloading" ? " disabled" : "") + ">Procurar atualização</button>";
  return U.status && U.status !== "idle" ? '<div class="opt"><span><b>Atualização</b><small>' + txt + "</small></span>" + (U.status === "ready" || U.status === "available" ? btn : "") + "</div>" : "";
}
function updateBtns() {
  const U = S.update || {};
  return U.status === "ready" || U.status === "available" ? "" : '<button class="btn" data-act="upcheck"' + (U.status === "checking" || U.status === "downloading" ? " disabled" : "") + ">Procurar atualização</button>";
}
// cópia automática das configurações (Configurações › Suas configurações)
function bkWhen(ms) {
  if (!ms) return "nenhuma ainda";
  const d = new Date(ms), now = new Date(), same = d.toDateString() === now.toDateString();
  return (same ? "hoje" : d.toLocaleDateString("pt-BR")) + " às " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
function bkRows() {
  const B = S.backup || {}, where = B.custom ? B.dir : "Documentos › ForeverDeck › Cópias automáticas";
  return '<div class="opt"><span><b>Cópia automática</b><small>Uma por dia, quando algo muda: atalhos, favoritos, pastas, volumes e cortes. Os arquivos de som não são copiados.</small></span><button class="tg' + (B.auto !== false ? " on" : "") + '" aria-label="Cópia automática" aria-pressed="' + (B.auto !== false) + '" data-pref="backupAuto"><i></i></button></div>' +
    '<div class="opt"><span><b>Onde ficam</b><small title="' + E(B.dir || "") + '">' + E(where) + " · última: " + E(bkWhen(B.last)) + (B.err ? ' · <span class="bad">' + E(B.err) + "</span>" : "") + "</small><small>Vai formatar? Guarde essa pasta, ou escolha uma do Google Drive ou OneDrive.</small></span>" +
    '<button class="btn" data-act="bkopen">Abrir</button><button class="btn" data-act="bkdir">Trocar pasta</button>' + (B.custom ? '<button class="btn" data-act="bkdirdef">Padrão</button>' : "") + "</div>" +
    '<div class="opt"><span><b>Restaurar uma cópia</b><small>Escolha o dia. Antes, a configuração de agora também fica guardada.</small></span><button class="btn" data-act="bknow">Copiar agora</button><button class="btn" data-act="bkrestore">Restaurar</button></div>';
}
// PC novo ou app reinstalado: achou uma cópia antiga e oferece restaurar (nada muda sozinho)
function bkFoundBox() {
  const F = S.backup && S.backup.found; if (!F) return "";
  const d = F.at ? new Date(F.at).toLocaleDateString("pt-BR") : "";
  return '<div class="note bkf"><span>Achei uma cópia das suas configurações' + (d ? " de " + E(d) : "") + ": " + F.keys + " atalhos, " + F.favs + " favoritos" + (F.bins ? ", " + F.bins + " pastas" : "") + '.</span><button class="btn primary" data-act="bkfound">Restaurar</button><button class="btn" data-act="bknotnow">Agora não</button></div>';
}
function viewCfg() {
  const P = S.prefs;
  const at = [["auto", "Automático (abaixo do áudio do vídeo)"]].concat(Array.from({ length: 8 }, (_, i) => [String(i + 1), "A partir da A" + (i + 1)]));
  const file = S.lib.file ? S.lib.file.split(/[\\/]/).slice(-4).join(" › ") : "";
  const groups = [
    ["Geral", tgl("startWithWindows", "Iniciar com o Windows", "Quando o computador liga, abre escondido perto do relógio, pronto para as teclas", S.startWithWindows) +
      tgl("minToTray", "Minimizar leva para a bandeja", "Some da barra de tarefas e fica perto do relógio. O X também leva, para as teclas continuarem funcionando", P.minToTray !== false)],
    ["Aplicação", sel("target", "Onde aplicar", "Automático: o clipe selecionado na agulha; sem seleção, o que começa no corte (o de cima)", P.target, [["auto", "Automático"], ["mouse", "Clipe sob o mouse"]])],
    ["Sons", '<div class="opt"><span><b>Volume padrão</b><small>Cada som pode ter o seu</small></span><input class="num" type="number" step="0.5" min="-30" max="6" data-num="volumeDb" value="' + P.volumeDb + '" aria-label="Volume padrão em dB"></div>' +
      tgl("trimSilence", "Cortar silêncio inicial", "Na dúvida, não corta: começos baixinhos ficam intactos", P.trimSilence) +
      sel("audioTrack", "Faixa dos sons", "Automático nunca usa faixa com áudio do jogo, microfone ou Discord", String(P.audioTrack), at)],
    ["Presets", '<div class="opt"><span><b>' + (S.lib.file ? S.lib.presets.length + " presets" + (P.presetFile ? " · escolhido à mão" : " · achado sozinho") : "Nenhum arquivo de presets") + '</b><small title="' + E(S.lib.file || "") + '">' + E(file) + "</small></span>" +
      '<button class="btn" data-act="pickpresets">Trocar</button>' + (P.presetFile ? '<button class="btn" data-act="autopresets">Automático</button>' : "") + "</div>" +
      '<div class="opt"><span><b>Recuperar backup</b><small>Uma cópia dos seus presets do Premiere é guardada só quando eles mudam (as 10 últimas, cerca de 3 MB no total). Recuperar salva a cópia na Área de Trabalho: o arquivo do Premiere nunca é alterado.</small></span><span class="row2"><button class="mini" data-act="pbkopen">Abrir pasta</button><button class="btn" data-act="restore">Recuperar</button></span></div>'],
    ["Suas configurações", bkFoundBox() + bkRows() +
      '<div class="opt"><span><b>Levar para outro PC</b><small>Favoritos, atalhos, sons e volumes num arquivo só</small></span><button class="btn" data-act="exportcfg">Exportar</button><button class="btn" data-act="importcfg">Importar</button></div>'],
    ["Ajuda", '<div class="opt"><span><b>Diagnóstico</b><small>Algo deu errado? Gera um arquivo de texto com o que aconteceu, sem dados pessoais, para mandar para quem te ajuda.</small></span><button class="btn" data-act="diagmake">Gerar diagnóstico</button></div>' +
      '<div class="opt"><span><b>Testar tudo</b><small>Confere de novo o painel no Premiere, seus presets e os atalhos Shift+3, Shift+5 e Shift+7, e mostra o que falta.</small></span><button class="btn" data-act="testall">Testar tudo</button></div>'],
  ];
  const about = '<section class="group about' + (ui.anim ? " in" : "") + '"><div class="ab"><img src="../build/icon.png" alt="" width="48" height="48">' +
    "<span><b>ForeverDeck</b><small>by revmpt · versão " + E(S.version) + "</small></span>" + updateBtns() + "</div>" + updateRow() +
    tgl("autoUpdate", "Atualizar sozinho", "Baixa em segundo plano e instala quando o Premiere fechar", P.autoUpdate) + "</section>";
  return '<div class="pane scroll' + FA() + '"><h1>Configurações</h1>' + about + groups.map(([t, h], i) => '<section class="group' + (ui.anim ? " in" : "") + '" style="animation-delay:' + i * 50 + 'ms"><h2>' + t + "</h2>" + h + "</section>").join("") +
    '<p class="hint">by revmpt · <a href="#" data-act="diag">pasta de diagnóstico</a></p></div>';
}

// ---------- primeiros passos ----------
// Aparece na primeira vez (e ao clicar no aviso do topo). Cada passo fica verde sozinho quando está pronto.
function onboarding() {
  if (!ui.ob) return "";
  const nk = Object.keys(S.keys || {}).filter((k) => S.keys[k] !== "busca" && S.keys[k] !== "repetir").length;
  let nOk = 0, nAll = 0, li = 0;
  const step = (ok, t, h, extra, opt) => { if (!opt) { nAll++; if (ok) nOk++; } return '<li class="' + (ok ? "ok" : "") + '" style="animation-delay:' + (ui.anim ? 60 + li++ * 70 : 0) + 'ms"><i>' + (ok ? FD.svg("M5 12.5l4.5 4.5L19 7.5", 14) : "") + "</i><span><b>" + t + "</b><small>" + h + "</small>" + (extra || "") + "</span></li>"; };
  // Preset Pilot neste PC: pergunta antes de trazer as teclas dele
  const ppAsk = S.ppAsk ? '<div class="ppq"><span>Achei suas teclas do <b>Preset Pilot</b>. Quer trazer para cá?</span><button class="mini" data-act="ppno">Agora não</button><button class="btn primary sm" data-act="ppimport">Trazer</button></div>' : "";
  const steps =
    step(S.premiere, "Abra o painel no Premiere", S.premiere ? "Premiere conectado." : "No Premiere: <b>Janela › Extensões › ForeverDeck</b>. Encaixe o painel num canto, pequeno mesmo, e deixe ele lá. Ele volta sozinho nas próximas vezes.") +
    step(S.lib.presets.length > 0, "Seus presets", S.lib.presets.length ? S.lib.presets.length + (S.lib.presets.length === 1 ? " preset achado sozinho." : " presets achados sozinhos.") : "Não achei o arquivo de presets do Premiere.", S.lib.presets.length ? "" : '<button class="mini" data-act="pickpresets">Escolher arquivo</button>') +
    pmKeysStep(step) +
    step(nk > 0 && !S.ppRunning, "Teclas", (nk ? nk + " presets com tecla" + (S.ppImported ? ", as mesmas do Preset Pilot" : "") + "." : "Dê uma tecla aos presets na Biblioteca (“Escolher tecla”).") + (S.ppRunning ? " <b>Feche o Preset Pilot</b> (perto do relógio) para os dois não aplicarem juntos." : "") + " Funcionam com o Premiere na frente; digitando num campo, a tecla digita normal.", ppAsk) +
    step(S.prefs.soundFolders.length > 0, "Sons (se quiser)", S.prefs.soundFolders.length ? S.sounds.length + " sons." : "Escolha a pasta dos seus efeitos sonoros.", S.prefs.soundFolders.length ? "" : '<button class="mini" data-act="addfolder">Escolher pasta</button>', true);
  const all = nOk === nAll, pct = Math.round(nOk / nAll * 100);
  const sub = all ? "Tudo pronto. Pode fechar e usar." : nOk + " de " + nAll + " prontos · cada passo fica verde sozinho.";
  return '<div class="obk' + (ui.anim ? " show" : "") + '"><div class="obc' + FA() + '" role="dialog" aria-label="Primeiros passos"><h2>' + (all ? "Tudo pronto" : "Primeiros passos") + '</h2><p class="sub">' + sub + '</p><div class="obp' + (all ? " done" : "") + '"><i style="width:' + pct + '%"></i></div>' + bkFoundBox() + '<ol>' + steps + "</ol>" +
    '<div class="row2" style="justify-content:flex-end"><button class="btn primary" data-act="obdone">' + (all || S.premiere ? "Pronto" : "Fazer depois") + "</button></div></div></div>";
}

// volume de reprodução: só o que você ouve no app (aba Sons, painel do preset e Shift + Espaço)
function spkIcon(v) {
  if (v <= 0) return "M4 9h4l5-4v14l-5-4H4zM17 9l5 6M22 9l-5 6";
  return "M4 9h4l5-4v14l-5-4H4z" + (v > 0.02 ? "M16.5 9.5a3.5 3.5 0 0 1 0 5" : "") + (v > 0.5 ? "M19 7a7 7 0 0 1 0 10" : "");
}
function setLocal(k, v) { ui.local = ui.local || {}; ui.local[k] = { v, t: Date.now() }; S.prefs[k] = v; }
function playVolBox() {
  const v = S.prefs.playVolume != null ? S.prefs.playVolume : 1, calm = S.prefs.calmPreview !== false;
  return '<div class="pvol" title="Volume de reprodução: só o que você ouve aqui no app. Não muda o volume do som no Premiere.">' +
    '<button class="spk" data-act="pvmute" aria-label="' + (v > 0 ? "Silenciar a reprodução" : "Voltar o som da reprodução") + '">' + FD.svg(spkIcon(v), 16) + "</button>" +
    '<input type="range" min="0" max="1" step="0.01" value="' + v + '" data-pvol="1" aria-label="Volume de reprodução" style="--v:' + Math.round(v * 100) + '%">' +
    '<b class="pvn">' + Math.round(v * 100) + "%</b>" +
    '<span class="calmw"><button class="calm' + (calm ? " on" : "") + '" data-act="pvcalm" aria-label="Prévia nivelada">' + FD.svg("M4 5h16M6 9v10M10 9v6M14 9v8M18 9v4", 15) + '</button>' +
    '<span class="tip" role="tooltip"><b>Prévia nivelada · ' + (calm ? "ligada" : "desligada") + '</b>Sons muito altos tocam mais baixo só quando você escuta aqui. O som no Premiere não muda.<small>Clique para ' + (calm ? "desligar" : "ligar") + '</small></span></span></div>';
}
// som anexado ao preset: guarda na hora e mostra "Salvo" por um instante
function flashSaved() { ui.savedAt = Date.now(); render(true); setTimeout(() => render(true), 1650); }
async function attachSounds(files) {
  const p = presetById(ui.sel); if (!p) return;
  const it = S.items[ui.sel] || {}, have = new Set((it.sounds || []).map((x) => x.path.toLowerCase()));
  const add = files.filter((f) => !have.has(f.toLowerCase()));
  if (!add.length) { toast("Esse som já está neste preset."); return; }
  await window.fd.set("item", ui.sel, { sounds: (it.sounds || []).concat(add.map((f) => ({ path: f, volumeDb: S.prefs.volumeDb }))) });
  flashSaved();
}
// escolher som: a biblioteca de sons do próprio app (busca e prévia); "Procurar no PC…" para o resto
function pickBox() {
  if (!ui.pick) return "";
  const q = FD.skQ(ui.pick.q || "");
  const inPreset = new Set(((S.items[ui.pick.sel] || {}).sounds || []).map((x) => x.path));
  let L = sndSort(S.sounds.filter((s) => !S.hidden[s.id] && !s.missing && (!q || FD.hit(s.name, q) || FD.hit(s.folder.join(" "), q) || FD.like(s.name, q))));
  const total = L.length; L = L.slice(0, 150);
  const rows = L.map((s, i) => {
    const t = FD.trimOf(s, S.soundMeta[s.path], S.prefs), db = (S.soundMeta[s.path] && S.soundMeta[s.path].volumeDb != null) ? S.soundMeta[s.path].volumeDb : S.prefs.volumeDb;
    const has = inPreset.has(s.path);
    return '<div class="pr' + (has ? " has" : "") + '" data-pickpath="' + E(s.path) + '" style="animation-delay:' + (ui.anim ? Math.min(i, 12) * 16 : 0) + 'ms">' +
      '<button class="play" data-play="' + E(s.path) + '" data-start="' + t.start + '" data-end="' + t.end + '" data-db="' + db + '" aria-label="Ouvir">' + FD.playIcon(12) + "</button>" +
      "<span><b>" + E(s.name) + "</b><small>" + E(s.folder.join(" › ") || "raiz") + (s.durMs ? " · " + sndLenTxt(s) : "") + "</small></span>" +
      (isFav(s) ? '<i class="pst">★</i>' : "") + '<i class="pgo">' + (has ? "no preset" : "Anexar") + "</i></div>";
  }).join("");
  const empty = !S.prefs.soundFolders.length
    ? '<div class="pe">Você ainda não escolheu a pasta dos seus sons.<button class="btn" data-act="addfolder">Escolher a pasta de sons</button></div>'
    : '<div class="pe">' + (q ? "Nada encontrado para “" + E(ui.pick.q) + "”." : "Nenhum som na pasta.") + "</div>";
  return '<div class="obk' + (ui.anim ? " show" : "") + '" data-pickbg="1"><div class="obc sndpick' + FA() + '" role="dialog" aria-label="Anexar som">' +
    '<div class="pkt"><h2>Anexar som</h2><button class="x" data-act="pickclose" aria-label="Fechar">' + FD.svg("M6 6l12 12M18 6L6 18", 15) + "</button></div>" +
    '<label class="pqw">' + FD.svg("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-3.5-3.5", 15) + '<input id="pq" placeholder="Buscar nos seus sons…" autocomplete="off" spellcheck="false" value="' + E(ui.pick.q || "") + '"></label>' +
    '<div class="plist scroll">' + (rows || empty) + "</div>" +
    '<div class="pf"><span>' + (total > 150 ? "Mostrando 150 de " + total + ". Busque para achar o resto." : total ? total + " sons" : "") + '</span><button class="lnk" data-act="pickpc">Procurar no PC…</button></div></div></div>';
}
// atalhos do Premiere que o ForeverDeck usa para abrir os painéis na hora de aplicar
const PMK_FIND = { Timeline: "Timelines", "Effect Controls": "Effect Controls", Effects: "Effects" };
function pmKeysStep(step) {
  const K = S.pmKeys || { known: false, rows: [] };
  const rows = K.rows && K.rows.length ? K.rows : [{ combo: "Shift+3", name: "Timeline" }, { combo: "Shift+5", name: "Effect Controls" }, { combo: "Shift+7", name: "Effects" }];
  const bad = rows.filter((r) => K.known && !r.ok);
  const ok = K.known && K.ok;
  const hint = ok ? "Prontos. É com eles que o ForeverDeck abre os painéis na hora de aplicar."
    : K.known ? "O ForeverDeck abre os painéis com estes atalhos. Arrume o que está em vermelho:"
    : "Não consegui ler seus atalhos. Confira se no Premiere estão assim:";
  const list = '<div class="pk">' + rows.map((r, i) => {
    const st = !K.known ? "" : r.ok ? "ok" : "bad";
    return '<div class="pkr ' + st + '" style="animation-delay:' + i * 80 + 'ms"><span class="kc">' + FD.kbd(r.combo) + "</span><span>abre o <b>" + E(r.name) + "</b></span><i>" + (st === "ok" ? FD.svg("M5 12.5l4.5 4.5L19 7.5", 12) : st === "bad" ? "!" : "") + "</i>" + (st === "bad" ? "<small>" + E(r.why) + "</small>" : "") + "</div>";
  }).join("") + "</div>";
  let how = "";
  if (!ok) {
    const fix = bad.length ? bad : rows;
    const names = fix.map((r) => "<b>" + E(PMK_FIND[r.name] || r.name) + "</b>").join(fix.length > 1 ? " e " : "");
    const keys = fix.length === 1 ? FD.kbd(fix[0].combo) : "o atalho de cada um (o da lista)";
    how = '<div class="pkhow"><span><em>1</em>No Premiere: <b>Edit › Keyboard Shortcuts</b> (' + FD.kbd("Ctrl+Alt+K") + ")</span>" +
      "<span><em>2</em>Busque " + names + " e clique no espaço do atalho</span>" +
      "<span><em>3</em>Aperte " + keys + " e dê OK. Se avisar que a tecla já está em uso, aceite.</span></div>" +
      '<button class="mini" data-act="pmkeys">Conferir de novo</button>';
  }
  return step(ok, "Atalhos do Premiere", hint, list + how);
}
function pmKeysPill() {
  const K = S.pmKeys; if (!K || !K.known || K.ok || ui.ob) return "";
  return '<span class="updp bad in"><i></i><span><b>Atalho do Premiere fora do padrão</b><small> · o preset não é aplicado</small></span><button data-act="obopen">Ver</button></span>';
}
// aviso no topo quando uma versão nova já foi baixada
function updPill() {
  const U = S.update || {};
  if (U.status !== "ready" && U.status !== "installing") return "";
  if (U.status === "installing") return '<span class="updp in"><i></i><span>Instalando a versão ' + E(U.version) + "…</span></span>";
  if (ui.updLater === U.version) return "";
  return '<span class="updp in"><i></i><span><b>Versão ' + E(U.version) + " disponível</b>" + (U.error ? "<small> · " + E(U.error) + "</small>" : "") + '</span><button class="later" data-act="uplater">Depois</button><button data-act="upinstall">Atualizar agora</button></span>';
}
// ---------- novidades (uma vez só, depois de atualizar) ----------
function newsBox() {
  if (ui.ob || ui.newsDone || !S.news || !S.news.length) return "";
  const list = S.news.map((n) => '<div class="nv"><span class="k">VERSÃO ' + E(n.v) + "</span><ul>" + n.items.map((t) => "<li>" + E(t) + "</li>").join("") + "</ul></div>").join("");
  return '<div class="obk show"><div class="obc fade" role="dialog" aria-label="Novidades"><h2>Novidades</h2><p class="sub">O que mudou desde a última vez que você abriu.</p>' + list +
    '<div class="row2" style="justify-content:flex-end"><button class="btn primary" data-act="newsdone">Entendi</button></div></div></div>';
}

// ---------- desenhar ----------
// enquanto um slider está sendo arrastado nada é redesenhado (senão o slider é trocado no meio e o arrasto se perde)
document.addEventListener("pointerdown", (e) => { if (e.target && e.target.type === "range") ui.sliding = true; }, true);
const endSlide = () => { if (!ui.sliding) return; ui.sliding = false; if (ui.slideRender && !ui.hold) { ui.slideRender = false; render(true); } };
// arrastando algo (preset, agulha, fade, onda): o redesenho espera o mouse soltar, para o que você segura não sumir de baixo dele
function holdOn() { ui.hold = (ui.hold || 0) + 1; }
function holdOff() { ui.hold = Math.max(0, (ui.hold || 0) - 1); if (!ui.hold && !ui.sliding && ui.slideRender) setTimeout(() => { if (!ui.hold && !ui.sliding && ui.slideRender) { ui.slideRender = false; render(true); } }, 0); }
// rede de segurança: soltou o mouse (ou a janela perdeu o foco) e nada liberou: libera, para a tela nunca ficar parada
function holdReset() { setTimeout(() => { if (ui.hold && !ui.pdrag) { ui.hold = 1; holdOff(); } }, 60); }
document.addEventListener("pointerup", holdReset, true); document.addEventListener("pointercancel", holdReset, true); window.addEventListener("blur", holdReset);
window.addEventListener("pointerup", endSlide, true); window.addEventListener("pointercancel", endSlide, true); window.addEventListener("blur", endSlide);
function render(keepFocus) {
  if (!S) return;
  // o que você acabou de mudar vale até o app confirmar que salvou (senão uma atualização no meio traz o valor antigo)
  for (const k in ui.local || {}) { const l = ui.local[k]; if (Date.now() - l.t < 2500) S.prefs[k] = l.v; else delete ui.local[k]; }
  FD.usePrefs(S);
  if (ui.sliding || ui.hold) { ui.slideRender = true; return; }
  const st = $("status"); st.className = "status click" + (S.premiere ? " on" : ""); st.title = S.premiere ? "" : "Como abrir o painel";
  const stxt = S.premiere ? "Premiere conectado" : "Abra o painel no Premiere"; if ($("statusText").textContent !== stxt) $("statusText").textContent = stxt;
  if (ui.ob == null) { ui.ob = !S.prefs.onboarded; if (ui.ob) ui.anim = true; }
  const pqA = document.activeElement && document.activeElement.id === "pq", pqC = pqA ? document.activeElement.selectionStart : 0, plT = $("ob").querySelector(".plist") ? $("ob").querySelector(".plist").scrollTop : 0;
  if (put("ob", onboarding() || pickBox() || newsBox())) {
    const pl = $("ob").querySelector(".plist"); if (pl && ui.pick && !ui.anim) pl.scrollTop = plT;
    if (pqA && $("pq")) { $("pq").focus(); $("pq").setSelectionRange(pqC, pqC); }
  }
  put("upd", pmKeysPill() || updPill());
  put("nav", navHtml());
  const v = { lib: viewLib, sons: viewSons, keys: viewKeys, cfg: viewCfg }[ui.tab]();
  const fid = document.activeElement && document.activeElement.id;
  const focus = fid === "pq" || (keepFocus && (fid === "q" || fid === "sq")) ? fid : null;
  const caret = focus ? document.activeElement.selectionStart : 0;
  const scroller = $("main").querySelector(".scroll"), top = scroller ? scroller.scrollTop : 0;
  if (put("main", v)) {
    if (keepFocus) { const sc = $("main").querySelector(".scroll"); if (sc) sc.scrollTop = top; }
    if (focus && $(focus)) { const q = $(focus); q.focus(); q.setSelectionRange(caret, caret); }
  }
  document.querySelector(".body").classList.toggle("wide", !(ui.tab === "lib" || (ui.tab === "sons" && ui.ssel && soundByPath(ui.ssel))));
  document.querySelector(".body").classList.toggle("sonsmode", ui.tab === "sons");
  // digitando num campo do painel da direita (nome da seção, frames): não redesenha por baixo
  const da = document.activeElement, typingDet = da && $("detail").contains(da) && da.tagName === "INPUT" && da.type !== "range";
  const dsc = $("detail").scrollTop; if (!typingDet && put("detail", detail())) $("detail").scrollTop = dsc;
  drawWaves();
  const chipOn = ui.lastChip !== ui.chip && document.querySelector(".view .chips .chip.on"); if (chipOn) ui.lastChip = ui.chip; if (chipOn && chipOn.parentNode.scrollWidth > chipOn.parentNode.clientWidth) chipOn.scrollIntoView({ inline: "center", block: "nearest" });
  FD.loop = !!S.prefs.loopPreview;
  // o trecho do som que está tocando acompanha o que está na tela (modo, agulhas, I/O)
  if (FD.play.a) { const pb = document.querySelector('[data-play="' + CSS.escape(FD.play.file) + '"]'); if (pb) FD.region(FD.play.file, +pb.dataset.start, +pb.dataset.end); }
  FD.sync();
  renderCm();
  ui.anim = false;
}
function drawWaves() {
  document.querySelectorAll("[data-wave]").forEach((el) => {
    if (el.firstChild && !el.dataset.lo) return; // já desenhada
    const n = +el.dataset.n || 160;
    FD.wave(el.dataset.wave, n).then((w) => { if (el.firstChild && !el.dataset.lo) return; const up = !!el.dataset.lo; delete el.dataset.lo; el.innerHTML = FD.waveHtml(w, +el.dataset.start, el.dataset.cls, +el.dataset.end); if (el.firstChild && !up) el.firstChild.classList.add("new"); FD.sync(); }).catch(() => {});
  });
}
const go = (fn) => { ui.anim = true; fn(); render(); };

// ---------- eventos ----------
document.addEventListener("click", async (e) => {
  const link = e.target.closest("a[data-act]"); if (link) { e.preventDefault(); if (link.dataset.act === "diag") window.fd.reveal(S.log && S.log.find((l) => l.dir) ? S.log.find((l) => l.dir).dir : ""); return; }
  if (ui.cm && !e.target.closest("#cm")) { ui.cm = null; renderCm(); if (e.target.closest("[data-vpill]")) return; }
  const wv = e.target.closest("[data-wave]");
  if (wv && wv.firstChild) return; // tocar/pular na onda: pointerdown (arrastar acompanha o mouse)
  const row = e.target.closest("[data-ssel]");
  // a caixa da onda (e a onda que ainda carrega) só toca e mexe a agulha: não abre o painel.
  // Esbarrão também não: se o mouse andou com o botão apertado, foi arrasto, não clique.
  if (row && !e.target.closest("button") && (e.target.closest(".tw,.wave,[data-wave]") || (CLK.moved && CLK.row === row))) return;
  if (row && !e.target.closest("button")) {
    ui.anim = false; const p = row.dataset.ssel;
    if (e.ctrlKey || e.metaKey) {
      // seleção de vários: Ctrl + clique marca ou desmarca cada um, para arrastar ou pôr numa pasta
      const m = new Set(ui.msel || (ui.ssel ? [ui.ssel] : []));
      if (m.has(p)) m.delete(p); else m.add(p);
      ui.msel = m.size ? m : null; render(true); return;
    }
    ui.msel = null; ui.manchor = p;
    ui.ssel = ui.ssel === p ? null : p; render(true); return;
  }
  if (e.target.closest("#status")) { ui.ob = true; render(true); return; }
  const pr = e.target.closest("[data-pickpath]");
  if (pr && !e.target.closest("button")) { const id = ui.pick && ui.pick.sel; ui.pick = null; if (FD.player) { FD.player.pause(); FD.player = null; } if (id) ui.sel = id; render(true); await attachSounds([pr.dataset.pickpath]); return; }
  if (e.target.classList.contains("obk") && ui.pick && !ui.ob) { ui.pick = null; if (FD.player) { FD.player.pause(); FD.player = null; } render(true); return; }
  if (e.target.classList.contains("obk")) { if (!ui.ob && S.news && S.news.length) return newsDone(); ui.ob = false; render(true); return; }
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.win) return window.fd.win(d.win);
  if (d.tab) return go(() => { ui.tab = d.tab; });
  if (d.chip) return go(() => { ui.chip = d.chip; });
  if (d.sel) {
    if (Date.now() - (ui.pdragJust || 0) < 400) return;
    // Ctrl + clique: marca vários (o que você clicou antes entra junto; o destacado sozinho no topo, não)
    if (e.ctrlKey || e.metaKey) { const m = new Set(ui.lsel || (ui.sel && ui.selClick === ui.sel ? [ui.sel] : [])); if (m.has(d.sel)) m.delete(d.sel); else m.add(d.sel); ui.lsel = m.size ? m : null; return render(true); }
    ui.lsel = null; ui.sel = d.sel; ui.selClick = d.sel; return render(true);
  }
  if (d.fav) { await window.fd.set("fav", d.fav, S.favorites[d.fav] == null); return; }
  if (d.play) { b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); return FD.toggle(d.play, +d.start, +d.db, +d.end); }
  if (d.vpill) { openCm(d.vpill, b); return; }
  if (d.sfilter) return go(() => { ui.sfilter = !ui.sfilter; ui.sq = ""; });
  if (d.trf != null && ui.sel) { const n = +d.trf; S.items[ui.sel] = Object.assign(S.items[ui.sel] || {}, { frames: n || null }); render(true); await window.fd.set("item", ui.sel, { frames: n || null }); flashSaved(); return; }
  if (d.pbinset && ui.sel) { togglePbin(d.pbinset, ui.sel); return; }
  if (d.pdir != null) { ui.lsel = null; const g = d.pdir || null, old = ui.pdir || null, depth = (id) => (id && pbinById(id) ? pbinTrail(pbinById(id)).length : 0);
    ui.pbinNew = false; ui.pbinRen = null; ui.pslide = depth(g) >= depth(old) ? "in" : "out"; ui.pdir = g; ui.anim = true; render(); ui.pslide = null; return; }
  if (d.sview) { setLocal("soundView", d.sview); ui.anim = true; render(true); await window.fd.set("pref", "soundView", d.sview); return; }
  if (d.cm) return cmAct(d.cm);
  if (d.cmbin && ui.cm) { const P = cmPaths(), b = binById(d.cmbin); if (!b) return; if (P.every((p) => b.paths.indexOf(p) >= 0)) takeFromBin(b.id, P); else putInBin(b.id, P); return; }
  if (d.cmpbin && ui.cm && ui.cm.id) { const ids = cmIds(), b = pbinById(d.cmpbin); if (!b) return; if (ids.every((x) => b.ids.indexOf(x) >= 0)) takeFromPbin(b.id, ids); else putInPbin(b.id, ids.filter((x) => b.ids.indexOf(x) < 0)); return; }
  if (d.tmode) { const p = d.path; if (ui.cm) { ui.cm = null; renderCm(); } if (d.tmode === "manual") { ui.ssel = p; } await setTrim(p, d.tmode); render(true); return; }
  if (d.svoldef) { await window.fd.set("soundMeta", d.svoldef, { volumeDb: null }); return; }
  if (d.unsound) { const it = S.items[ui.sel] || {}; const l = (it.sounds || []).slice(); l.splice(+d.unsound, 1); await window.fd.set("item", ui.sel, { sounds: l }); flashSaved(); return; }
  if (d.attach) { await attachSounds([d.attach]); return; }
  if (d.notrim) { const s = soundByPath(d.notrim); await window.fd.set("soundMeta", d.notrim, { noTrim: !s.noTrim }); return; }
  if (d.sroot != null) { const r = S.prefs.soundFolders[+d.sroot]; if (r) { ui.sdir = { root: r, parts: [] }; ui.sq = ""; ui.sfilter = false; ui.msel = null; ui.anim = true; render(); } return; }
  if (d.sdir) { const g = JSON.parse(d.sdir), old = sndDir(); const depth = (x) => (x ? (x.bin || x.recent ? 1 : x.parts.length + 1) : 0); ui.msel = null; ui.binNew = false; ui.binRen = null;
    ui.slide = depth(g.top ? null : g) >= depth(old) ? "in" : "out"; ui.sdir = g.top ? null : g; ui.sq = ""; ui.anim = true; render(); ui.slide = null; return; }
  if (d.capture) { ui.capture = ui.capture === d.capture ? null : d.capture; render(true); return; }
  if (d.unkey) { await window.fd.set("key", d.unkey, null); toast("Tecla tirada de " + nameOf(d.unkey)); return; }
  if (d.pref) { const key = d.pref, cur = key === "startWithWindows" ? S.startWithWindows : S.prefs[key]; await window.fd.set("pref", key, !cur); toast((cur ? "Desligado: " : "Ligado: ") + b.getAttribute("aria-label")); return; }
  switch (d.act) {
    case "reload": await window.fd.reload(); toast("Presets e sons lidos de novo"); break;
    case "binnew": ui.binNew = true; render(true); requestAnimationFrame(() => { const i = $("binin"); if (i) i.focus(); }); break;
    case "pmfolders": {
      if (!ui.pmAsk) { ui.pmAsk = true; render(true); setTimeout(() => { if (ui.pmAsk) { ui.pmAsk = false; render(true); } }, 5000); break; }
      ui.pmAsk = false; const P = pmPlan(); if (!P.changed) { render(true); break; }
      await savePbins(P.list); toast(P.nf ? P.nf + (P.nf === 1 ? " pasta criada" : " pastas criadas") + " com " + P.ni + " presets. Nada mudou no Premiere." : P.ni + (P.ni === 1 ? " preset novo entrou" : " presets novos entraram") + " nas pastas.");
      break;
    }
    case "pbinnew": ui.pbinNew = true; render(true); requestAnimationFrame(() => { const i = $("pbinin"); if (i) i.focus(); }); break;
    case "pbinnewd": ui.pbinNewD = true; render(true); requestAnimationFrame(() => { const i = $("pbinind"); if (i) i.focus(); }); break;
    case "addsound": ui.pick = { q: "", sel: ui.sel }; ui.anim = true; render(true); requestAnimationFrame(() => { const q = $("pq"); if (q) q.focus(); }); break;
    case "pickclose": ui.pick = null; render(true); break;
    case "pickpc": { const id = ui.pick && ui.pick.sel; ui.pick = null; render(true); const files = await window.fd.pickSounds(); if (!files.length) break; if (id) ui.sel = id; await attachSounds(files); break; }
    case "addfolder": { const f = await window.fd.pickFolder(); if (f && S.prefs.soundFolders.indexOf(f) < 0) await window.fd.set("pref", "soundFolders", S.prefs.soundFolders.concat([f])); break; }
    case "pickpresets": { const f = await window.fd.pickPresets(); if (f) { await window.fd.set("pref", "presetFile", f); const n = await window.fd.state(); toast(n.lib.error ? n.lib.error : n.lib.presets.length + " presets lidos", !!n.lib.error); } break; }
    case "autopresets": await window.fd.set("pref", "presetFile", ""); toast("Voltou a achar os presets sozinho"); break;
    case "sclose": ui.ssel = null; ui.anim = false; render(true); break;
    case "insertsound": { if (!ui.ssel) break; toast("Inserindo no Premiere…"); const r = await window.fd.run("s:" + ui.ssel, {}); toast(r.ok ? r.msg : r.error, !r.ok); break; }
    case "ppimport": { const r = await window.fd.ppImport(); toast(r.ok ? r.msg : r.error, !r.ok); break; }
    case "pcord0": { const d = sndDir(); if (d && !d.bin && !d.recent) { savePcOrd(d, null); toast("Voltou à ordem automática: favoritos, mais usados e nome"); } break; }
    case "loop": { const v = !S.prefs.loopPreview; S.prefs.loopPreview = v; FD.loop = v; render(true); window.fd.set("pref", "loopPreview", v); toast(v ? "Repetir o trecho: ligado" : "Repetir o trecho: desligado"); break; }
    case "pbkopen": { const r = await window.fd.presetBackupDir(); if (!r || !r.ok) toast((r && r.error) || "Ainda não há cópia.", true); break; }
    case "ppno": await window.fd.ppNo(); toast("Tudo bem. As teclas ficam em branco para você escolher."); break;
    case "testall": { const K = await window.fd.pmKeysCheck(); S.pmKeys = K; await window.fd.reload(); ui.ob = true; ui.anim = true; render(true); break; }
    case "diagmake": { toast("Gerando o diagnóstico…"); const r = await window.fd.diagMake(); if (r && r.ok) toast(r.msg); else if (r && r.error) toast(r.error, true); break; }
    case "bknow": case "bkopen": case "bkdir": case "bkdirdef": case "bkrestore": case "bkfound": case "bknotnow": {
      const map = { bknow: "now", bkopen: "open", bkdir: "dir", bkdirdef: "dirdef", bkrestore: "restore", bkfound: "found", bknotnow: "notnow" };
      const r = await window.fd.backup(map[d.act]); if (r && r.ok && r.msg) toast(r.msg); else if (r && r.error) toast(r.error, true); break;
    }
    case "exportcfg": { const r = await window.fd.configExport(); if (r && r.ok) toast("Configurações salvas"); else if (r && r.error) toast(r.error, true); break; }
    case "importcfg": { const r = await window.fd.configImport(); if (r && r.ok) toast(r.msg); else if (r && r.error) toast(r.error, true); break; }
    case "upcheck": { const r = await window.fd.update("check"); if (r.status === "uptodate") toast("Você está na versão mais nova"); else if (r.status === "error") toast(r.error, true); break; }
    case "upinstall": { const r = await window.fd.update("install"); if (!r.ok) toast(r.error, true); break; }
    case "pvmute": { const v = S.prefs.playVolume != null ? S.prefs.playVolume : 1; const nv = v > 0 ? 0 : (ui.pvBack || 0.8); if (v > 0) ui.pvBack = v; setLocal("playVolume", nv); FD.pv.vol = nv; FD.applyVol(); render(true); await window.fd.set("pref", "playVolume", nv); break; }
    case "pvcalm": { const c = S.prefs.calmPreview === false; setLocal("calmPreview", c); FD.pv.calm = c; FD.applyVol(); render(true); toast(c ? "Prévia nivelada ligada: os sons muito altos tocam mais baixo só na escuta." : "Prévia nivelada desligada: a escuta toca no volume do som."); await window.fd.set("pref", "calmPreview", c); break; }
    case "uplater": ui.updLater = S.update && S.update.version; render(true); break;
    case "upskip": await window.fd.update("skip"); toast("Essa versão não vai mais aparecer"); break;
    case "restore": { const r = await window.fd.restoreBackup(); if (r.ok) toast("Cópia salva na Área de Trabalho"); else if (!r.cancel) toast(r.error, true); break; }
    case "showpresets": window.fd.reveal(S.lib.file); break;
    case "test": { toast("Aplicando no Premiere…"); const r = await window.fd.run(ui.sel, {}); toast(r.ok ? r.msg : r.error, !r.ok); break; }
    case "newsdone": newsDone(); break;
    case "pmkeys": { const K = await window.fd.pmKeysCheck(); S.pmKeys = K; render(true); toast(K.ok ? "Atalhos certos." : K.known ? "Ainda tem atalho fora do padrão." : "Não consegui ler os atalhos do Premiere.", !K.ok); break; }
    case "obopen": ui.ob = true; ui.anim = true; render(true); break;
    case "obdone": ui.ob = false; if (!S.prefs.onboarded) await window.fd.set("pref", "onboarded", true); render(true); break;
    case "diag": window.fd.reveal(S.log && S.log.find((l) => l.dir) ? S.log.find((l) => l.dir).dir : ""); break;
  }
});
document.addEventListener("input", async (e) => {
  const t = e.target;
  if (t.dataset.svol != null) {
    const v = parseFloat(t.value); t.closest(".vol").querySelector("b").textContent = FD.db(v);
    document.querySelectorAll("[data-play]").forEach((pl) => { if (pl.dataset.play === t.dataset.svol) pl.dataset.db = v; });
    FD.setVolume(t.dataset.svol, v);
    S.soundMeta[t.dataset.svol] = Object.assign({}, S.soundMeta[t.dataset.svol], { volumeDb: v }); // já fica certo na tela ao soltar
    clearTimeout(t._t); t._t = setTimeout(() => window.fd.set("soundMeta", t.dataset.svol, { volumeDb: v }), 200);
    return;
  }
  if (t.id === "q") { ui.q = t.value; render(true); return; }
  if (t.id === "sq") { ui.sq = t.value; render(true); return; }
  if (t.id === "pq") { if (ui.pick) { ui.pick.q = t.value; render(true); } return; }
  if (t.dataset.szoom) {
    const z = Math.round(+t.value); setLocal("soundZoom", z);
    t.style.setProperty("--v", (((z - 110) / 210) * 100).toFixed(1) + "%");
    const g = $("main").querySelector(".tiles"); if (g) { g.style.setProperty("--tw", z + "px"); g.style.setProperty("--th", Math.round(z * 0.46) + "px"); }
    clearTimeout(t._t); t._t = setTimeout(() => window.fd.set("pref", "soundZoom", z), 250);
    return;
  }
  if (t.dataset.pvol) {
    const v = parseFloat(t.value); setLocal("playVolume", v); FD.pv.vol = v; FD.applyVol();
    t.style.setProperty("--v", Math.round(v * 100) + "%");
    const box = t.closest(".pvol"); box.querySelector(".pvn").textContent = Math.round(v * 100) + "%"; box.querySelector(".spk").innerHTML = FD.svg(spkIcon(v), 16);
    clearTimeout(t._t); t._t = setTimeout(() => window.fd.set("pref", "playVolume", v), 250);
    return;
  }
  if (t.dataset.vol != null) {
    const it = S.items[ui.sel] || {}; const l = (it.sounds || []).map((s) => Object.assign({}, s)); l[+t.dataset.vol].volumeDb = parseFloat(t.value);
    t.closest(".vol").querySelector("b").textContent = FD.db(parseFloat(t.value));
    const host = t.closest(".snd"), pl = host && host.querySelector("[data-play]"); if (pl) { pl.dataset.db = t.value; FD.setVolume(pl.dataset.play, parseFloat(t.value)); }
    S.items[ui.sel] = Object.assign({}, it, { sounds: l }); // já fica certo na tela ao soltar
    clearTimeout(t._t); t._t = setTimeout(() => window.fd.set("item", ui.sel, { sounds: l }).then(flashSaved), 200);
  }
});
document.addEventListener("change", async (e) => {
  const t = e.target;
  if (t.dataset.select) { const v = t.value; await window.fd.set("pref", t.dataset.select, t.dataset.select === "audioTrack" && v !== "auto" ? +v : v); return; }
  if (t.dataset.num) { await window.fd.set("pref", t.dataset.num, parseFloat(t.value) || 0); return; }
  if (t.classList.contains("trn") && ui.sel) { const n = Math.max(0, Math.min(600, Math.round(+t.value || 0))); S.items[ui.sel] = Object.assign(S.items[ui.sel] || {}, { frames: n || null }); await window.fd.set("item", ui.sel, { frames: n || null }); flashSaved(); return; }

});
// pastas de presets: nome da nova (no topo da lista ou no painel da direita) e renomear. Enter grava, Esc desiste
function pbinNameDone(el, ok) {
  const v = el.value.trim();
  if (el.id === "pbinin") { const ids = ui.pbinNewIds || []; ui.pbinNew = false; ui.pbinNewIds = null; if (ok && v) { const b = newPbin(v, ui.pdir || null, ids); if (b && ids.length) toast((ids.length === 1 ? nameOf(ids[0]) : ids.length + " itens") + " em " + b.name); return; } render(true); return; }
  if (el.id === "pbinind") { ui.pbinNewD = false; if (ok && v && ui.sel) { const b = newPbin(v, null, [ui.sel]); if (b) toast(nameOf(ui.sel) + " em " + b.name); return; } render(true); return; }
  if (el.id === "pbinren") { const id = ui.pbinRen; ui.pbinRen = null; if (ok && v) { savePbins(pbins().map((b) => (b.id === id ? Object.assign({}, b, { name: v.slice(0, 40) }) : b))); return; } render(true); }
}
document.addEventListener("keydown", (e) => {
  const el = e.target; if (el.id !== "pbinin" && el.id !== "pbinind" && el.id !== "pbinren") return;
  e.stopPropagation();
  if (e.key === "Enter") { e.preventDefault(); el._done = true; pbinNameDone(el, true); }
  if (e.key === "Escape") { e.preventDefault(); el._done = true; pbinNameDone(el, false); }
}, true);
document.addEventListener("focusout", (e) => { const el = e.target; if ((el.id === "pbinin" || el.id === "pbinind" || el.id === "pbinren") && !el._done) { el._done = true; pbinNameDone(el, true); } });
// gravando a tecla de um item
document.addEventListener("keydown", async (e) => {
  if (!ui.capture) return;
  if (["Control", "Alt", "Shift", "Meta", "AltGraph"].includes(e.key)) return;
  e.preventDefault(); e.stopPropagation();
  const id = ui.capture;
  if (e.key === "Escape") { ui.capture = null; render(true); return; }
  const combo = FD.comboOf(e);
  if (!combo) { toast("Essa tecla não dá. Use números, letras, F1–F12 ou Espaço, com ou sem Ctrl/Alt/Shift.", true); return; }
  ui.capture = null;
  const r = await window.fd.set("key", id, combo);
  if (!r || !r.ok) { toast((r && r.error) || "Não deu para usar essa tecla.", true); render(true); return; }
  let msg = combo + " agora é " + nameOf(id);
  if (r.before && r.before !== id) msg += " (saiu de " + nameOf(r.before) + ")";
  if (r.premiere && r.premiere.length) msg += ". No Premiere ela fazia: " + r.premiere.join(", ") + ". Com o Premiere na frente, vale a do ForeverDeck.";
  toast(msg); render(true);
}, true);
function newsDone() { ui.newsDone = true; render(true); window.fd.set("pref", "seenVersion", S.version); }
// ---------- menu do botão direito (sons) ----------
let cmSeq = 0;
function openCm(path, anchor, x, y) {
  const r = anchor ? anchor.getBoundingClientRect() : null;
  ui.cm = { path, x: r ? r.right : x, y: r ? r.bottom + 6 : y, alignRight: !!r, n: ++cmSeq };
  renderCm();
}
function renderCm() {
  let el = $("cm");
  if (!ui.cm || !S) { if (el && el._k) { el.classList.remove("show"); el.classList.add("hide"); el._k = ""; } return; }
  const html = ui.cm.pc ? pcCmHtml(ui.cm.pc) : ui.cm.bin ? binCmHtml(ui.cm.bin) : ui.cm.pbin ? pbinCmHtml(ui.cm.pbin) : ui.cm.id ? libCmHtml(ui.cm.id) : sndCmHtml(ui.cm.path);
  if (html == null) { ui.cm = null; return renderCm(); }
  if (!el) { el = document.createElement("div"); el.id = "cm"; el.setAttribute("role", "menu"); document.body.appendChild(el); }
  const key = ui.cm.n + "|" + html;
  if (el._k !== key) {
    const fresh = !el._k || el._k.split("|")[0] !== String(ui.cm.n);
    const ae = document.activeElement, sliding = ae && el.contains(ae) && (ae.type === "range" || ae.id === "cmpbinin" || ae.id === "cmbinin");
    if (!sliding) el.innerHTML = html;
    el._k = key;
    if (fresh) {
      el.classList.remove("hide", "show"); el.style.visibility = "hidden"; el.style.left = el.style.top = "0px";
      const w = el.offsetWidth, h = el.offsetHeight;
      let x = ui.cm.alignRight ? ui.cm.x - w : ui.cm.x, y = ui.cm.y;
      x = Math.max(8, Math.min(x, innerWidth - w - 8)); if (y + h > innerHeight - 8) y = Math.max(8, y - h - (ui.cm.alignRight ? 40 : 0));
      el.style.left = x + "px"; el.style.top = y + "px"; el.style.visibility = "";
      void el.offsetWidth; el.classList.add("show");
    }
  }
}
// "Colocar na pasta": as pastas do ForeverDeck com marca nas que já têm o(s) som(ns); clicar põe ou tira
function binPart(paths) {
  const open = ui.cm.binOpen, L = sbins();
  const here = ui.sdir && ui.sdir.bin && binById(ui.sdir.bin);
  let h = '<button data-cm="binopen" class="cmrow"><span>Colocar na pasta</span><span class="chev' + (open ? " on" : "") + '">›</span></button>';
  if (open) h += '<div class="cmbins">' + L.map((b) => { const all = paths.every((p) => b.paths.indexOf(p) >= 0);
      return '<button class="cmbin' + (all ? " on" : "") + '" data-cmbin="' + E(b.id) + '">' + FD.svg(all ? "M5 12.5l4.5 4.5L19 7.5" : FD.icon.binMine, 14) + "<span>" + E(b.name) + "</span></button>"; }).join("") +
    (ui.cm.binNew ? '<input id="cmbinin" class="num" placeholder="Nome da pasta" maxlength="40" aria-label="Nome da pasta nova">' : '<button class="cmbin add" data-cm="cmbinnew">' + FD.svg("M12 5v14M5 12h14", 14) + "<span>Nova pasta</span></button>") + "</div>";
  if (here) h += '<button data-cm="binout">Tirar de ' + E(here.name) + "</button>";
  return h;
}
const cmPaths = () => (ui.cm.paths && ui.cm.paths.length ? ui.cm.paths : [ui.cm.path]);
function sndCmHtml(path) {
  const s = soundByPath(path); if (!s) return null;
  if (ui.cm.paths && ui.cm.paths.length > 1) return '<div class="cmh"><b>' + ui.cm.paths.length + " sons selecionados</b></div>" + binPart(ui.cm.paths);
  const v = sndDb(s), own = S.soundMeta[s.path] && S.soundMeta[s.path].volumeDb != null;
  return '<div class="cmh"><b>' + E(s.name) + "</b></div>" +
    '<label class="vol"><span><span>Volume' + (own ? "" : " · padrão") + "</span>" + '<b class="dbed" data-dbed="' + E(s.path) + '" tabindex="0" title="Clique para digitar o volume">' + FD.db(v) + '</b></span><input type="range" min="-30" max="6" step="0.5" value="' + v + '" data-svol="' + E(s.path) + '"></label>' +
    (own ? '<button data-cm="def">Usar o padrão (' + FD.db(S.prefs.volumeDb) + ")</button>" : "") +
    '<div class="cms"><span>Início e fim</span>' + sndModes(s, true) + "</div>" +
    '<button data-cm="fav">' + (isFav(s) ? "Tirar dos favoritos" : "Favoritar") + "</button>" + binPart([s.path]) +
    '<button data-cm="insert">Inserir na agulha</button><button data-cm="reveal">Abrir no Explorador</button>';
}
// botão direito numa pasta do PC (a de cima ou uma subpasta): importar no Premiere, abrir no Explorador;
// na de cima também "Parar de usar" (2 cliques; os sons ficam no PC, só somem daqui)
const pcPath = (g) => (g.parts.length ? String(g.root).replace(/[\\/]+$/, "") + "\\" + g.parts.join("\\") : g.root);
function pcCmHtml(g) {
  if (S.prefs.soundFolders.indexOf(g.root) < 0) return null;
  const top = !g.parts.length, nm = top ? baseName(g.root) : g.parts[g.parts.length - 1];
  return '<div class="cmh"><b>' + E(nm) + "</b> · pasta do PC</div>" +
    '<button data-cm="pcimp" class="two"' + (S.importing ? " disabled" : "") + ">Importar no Premiere<small class=\"cmsub\">" + "Vira o bin ForeverDeck SFX › " + E([baseName(g.root)].concat(g.parts).join(" › ")) + ", com as subpastas" + "</small></button>" +
    '<button data-cm="pcopen">Abrir no Explorador</button>' +
    (pcOrd(g) ? '<button data-cm="pcord0" class="two">Voltar à ordem automática<small class="cmsub">Favoritos, mais usados e nome</small></button>' : "") +
    (top ? (ui.cm.stop ? '<button data-cm="pcstop" class="danger">Clique de novo para parar de usar<small>Os sons ficam no PC, intactos. Só some daqui</small></button>' : '<button data-cm="pcstop" class="two">Parar de usar esta pasta<small class="cmsub">Os sons ficam no PC</small></button>') : "");
}
async function importTo(target, label) {
  toast("Importando " + label + " no Premiere…");
  const r = await window.fd.importFolder(target);
  if (r && r.ok) toast(r.msg); else if (r && r.error) toast(r.error, true);
}
// botão direito numa pasta do ForeverDeck: renomear ou desfazer (só some o agrupamento; nenhum arquivo é tocado)
function binCmHtml(id) {
  const b = binById(id); if (!b) return null;
  return '<div class="cmh"><b>' + E(b.name) + "</b> · pasta do ForeverDeck</div>" + '<button data-cm="binren">Renomear</button>' +
    '<button data-cm="binimp" class="two"' + (S.importing ? " disabled" : "") + '>Importar no Premiere<small class="cmsub">Vira o bin ForeverDeck SFX › ' + E(b.name) + "</small></button>" +
    (ui.cm.del ? '<button data-cm="bindel" class="danger">Clique de novo para desfazer<small>Só some o agrupamento. Os sons ficam no PC, intactos</small></button>' : '<button data-cm="bindel" class="two">Desfazer pasta<small class="cmsub">Os sons ficam no PC</small></button>');
}
// botão direito numa pasta de presets: renomear, subpasta, desfazer (só some o agrupamento)
function pbinCmHtml(id) {
  const b = pbinById(id); if (!b) return null;
  return '<div class="cmh"><b>' + E(b.name) + "</b> · pasta do ForeverDeck</div>" + '<button data-cm="pbinren">Renomear</button><button data-cm="pbinsub">Nova subpasta</button>' +
    (ui.cm.del ? '<button data-cm="pbindel" class="danger">Clique de novo para desfazer<small>Só some o agrupamento. Os presets ficam no Premiere, intactos' + (pbinKids(id).length ? "; as subpastas sobem um nível" : "") + "</small></button>" : '<button data-cm="pbindel" class="two">Desfazer pasta<small class="cmsub">Os presets ficam no Premiere</small></button>');
}
// menu do botão direito da Biblioteca (presets, efeitos e transições)
function libCmHtml(id) {
  const it = presetById(id) || fxById(id); if (!it) return null;
  const many = ui.cm.ids && ui.cm.ids.length > 1 ? ui.cm.ids : null;
  if (many) {
    const open = ui.cm.binOpen, here = ui.pdir && pbinById(ui.pdir);
    return '<div class="cmh"><b>' + many.length + " itens</b></div>" +
      '<button data-cm="binopen" class="cmrow"><span>Colocar na pasta</span><span class="chev' + (open ? " on" : "") + '">›</span></button>' +
      (open ? '<div class="cmbins">' + pbinAll().map((b) => { const on = many.every((x) => b.ids.indexOf(x) >= 0);
        return '<button class="cmbin' + (on ? " on" : "") + '" data-cmpbin="' + E(b.id) + '">' + FD.svg(on ? "M5 12.5l4.5 4.5L19 7.5" : FD.icon.binMine, 14) + "<span>" + E(pbinLabel(b)) + "</span></button>"; }).join("") +
        (ui.cm.binNew ? '<input id="cmpbinin" class="num" placeholder="Nome da pasta" maxlength="40" aria-label="Nome da pasta nova">' : '<button class="cmbin add" data-cm="lpbinnew">' + FD.svg("M12 5v14M5 12h14", 14) + "<span>Nova pasta</span></button>") + "</div>" : "") +
      (here && many.some((x) => here.ids.indexOf(x) >= 0) ? '<button data-cm="lpbinout">Tirar de ' + E(here.name) + "</button>" : "");
  }
  const fav = S.favorites[id] != null, k = keyOf(id), open = ui.cm.binOpen, here = ui.pdir && pbinById(ui.pdir);
  return '<div class="cmh"><b>' + E(it.name) + "</b></div>" +
    '<button data-cm="lfav">' + (fav ? "Tirar dos favoritos" : "Favoritar") + "</button>" +
    '<button data-cm="lkey" class="cmrow"><span>' + (k ? "Trocar a tecla" : "Escolher tecla") + "</span>" + (k ? FD.kbd(k) : "") + "</button>" +
    '<button data-cm="binopen" class="cmrow"><span>Colocar na pasta</span><span class="chev' + (open ? " on" : "") + '">›</span></button>' +
    (open ? '<div class="cmbins">' + pbinAll().map((b) => { const on = b.ids.indexOf(id) >= 0;
      return '<button class="cmbin' + (on ? " on" : "") + '" data-cmpbin="' + E(b.id) + '">' + FD.svg(on ? "M5 12.5l4.5 4.5L19 7.5" : FD.icon.binMine, 14) + "<span>" + E(pbinLabel(b)) + "</span></button>"; }).join("") +
      (ui.cm.binNew ? '<input id="cmpbinin" class="num" placeholder="Nome da pasta" maxlength="40" aria-label="Nome da pasta nova">' : '<button class="cmbin add" data-cm="lpbinnew">' + FD.svg("M12 5v14M5 12h14", 14) + "<span>Nova pasta</span></button>") + "</div>" : "") +
    (here && here.ids.indexOf(id) >= 0 ? '<button data-cm="lpbinout">Tirar de ' + E(here.name) + "</button>" : "") +
    '<button data-cm="ltest">Aplicar agora no Premiere</button>';
}
function closeCm() { ui.cm = null; renderCm(); }
const cmIds = () => (ui.cm && ui.cm.ids && ui.cm.ids.length ? ui.cm.ids : ui.cm ? [ui.cm.id] : []);
async function libCmAct(a, id) {
  if (a === "lfav") { const on = S.favorites[id] == null; await window.fd.set("fav", id, on); if (!on) closeCm(); return; }
  if (a === "lkey") { closeCm(); ui.sel = id; ui.capture = id; render(true); toast("Aperte a tecla para " + nameOf(id) + " (Esc cancela)"); return; }
  if (a === "binopen") { ui.cm.binOpen = !ui.cm.binOpen; ui.cm.binNew = false; renderCm(); return; }
  if (a === "lpbinnew") { ui.cm.binNew = true; renderCm(); requestAnimationFrame(() => { const i = $("cmpbinin"); if (i) i.focus(); }); return; }
  if (a === "lpbinout") { const here = ui.pdir, ids = cmIds(); closeCm(); ui.lsel = null; if (here) takeFromPbin(here, ids); return; }
  if (a === "ltest") { closeCm(); toast("Aplicando no Premiere…"); const r = await window.fd.run(id, {}); toast(r.ok ? r.msg : r.error, !r.ok); }
}
async function cmAct(a) {
  if (ui.cm && ui.cm.id) return libCmAct(a, ui.cm.id);
  if (ui.cm && ui.cm.pbin) {
    const id = ui.cm.pbin;
    if (a === "pbinren") { closeCm(); ui.pbinRen = id; render(true); requestAnimationFrame(() => { const i = $("pbinren"); if (i) { i.focus(); i.select(); } }); }
    if (a === "pbinsub") { closeCm(); ui.pslide = "in"; ui.pdir = id; ui.pbinNew = true; ui.anim = true; render(); ui.pslide = null; requestAnimationFrame(() => { const i = $("pbinin"); if (i) i.focus(); }); }
    if (a === "pbindel") {
      if (!ui.cm.del) { ui.cm.del = true; renderCm(); return; }
      const b = pbinById(id); closeCm(); if (ui.pdir === id) ui.pdir = b ? b.parent || null : null;
      undoPbin(id); if (b) toast("Pasta " + b.name + " desfeita. Os presets continuam no Premiere, intactos.");
    }
    return;
  }
  if (ui.cm && ui.cm.pc) {
    const g = ui.cm.pc;
    if (a === "pcimp") { closeCm(); return importTo({ root: g.root, parts: g.parts }, g.parts.length ? g.parts[g.parts.length - 1] : baseName(g.root)); }
    if (a === "pcopen") { closeCm(); window.fd.reveal(pcPath(g)); return; }
    if (a === "pcord0") { closeCm(); savePcOrd(g, null); toast("Voltou à ordem automática: favoritos, mais usados e nome"); return; }
    if (a === "pcstop") {
      if (!ui.cm.stop) { ui.cm.stop = true; renderCm(); return; }
      closeCm(); const l = S.prefs.soundFolders.filter((f) => f !== g.root); if (ui.sdir && ui.sdir.root === g.root) ui.sdir = null;
      await window.fd.set("pref", "soundFolders", l); toast(baseName(g.root) + " saiu do ForeverDeck. Os sons continuam no PC, intactos.");
    }
    return;
  }
  if (ui.cm && ui.cm.bin) {
    const id = ui.cm.bin;
    if (a === "binimp") { const b = binById(id); closeCm(); if (b) importTo({ bin: id }, b.name); return; }
    if (a === "binren") { closeCm(); ui.binRen = id; render(true); requestAnimationFrame(() => { const i = $("binren"); if (i) { i.focus(); i.select(); } }); }
    if (a === "bindel") {
      if (!ui.cm.del) { ui.cm.del = true; renderCm(); return; }
      const b = binById(id); closeCm(); if (ui.sdir && ui.sdir.bin === id) ui.sdir = null;
      saveBins(sbins().filter((x) => x.id !== id)); if (b) toast("Pasta " + b.name + " desfeita. Os sons continuam no seu PC, intactos.");
    }
    return;
  }
  if (a === "binopen") { ui.cm.binOpen = !ui.cm.binOpen; ui.cm.binNew = false; renderCm(); return; }
  if (a === "cmbinnew") { ui.cm.binNew = true; renderCm(); requestAnimationFrame(() => { const i = $("cmbinin"); if (i) i.focus(); }); return; }
  if (a === "binout") { const here = ui.sdir && ui.sdir.bin, P = cmPaths(); closeCm(); ui.msel = null; if (here) takeFromBin(here, P); return; }
  const p = ui.cm && ui.cm.path; if (!p) return;
  const s = soundByPath(p);
  if (a === "def") await window.fd.set("soundMeta", p, { volumeDb: null });
  if (a === "fav" && s) await window.fd.set("fav", s.id, !isFav(s));
  if (a === "reveal") { closeCm(); window.fd.reveal(p); }
  if (a === "insert") { closeCm(); toast("Inserindo no Premiere…"); const r = await window.fd.run("s:" + p, {}); toast(r.ok ? r.msg : r.error, !r.ok); }
}
document.addEventListener("contextmenu", (e) => {
  if (e.target.closest("#cm")) { e.preventDefault(); return; }
  const pt = ui.tab === "lib" && e.target.closest("[data-pbin]");
  if (pt) { e.preventDefault(); ui.cm = { pbin: pt.dataset.pbin, x: e.clientX, y: e.clientY, alignRight: false, n: ++cmSeq }; renderCm(); return; }
  const lr = ui.tab === "lib" && e.target.closest(".list .row"), pick = lr && lr.querySelector("[data-sel]");
  if (pick) {
    e.preventDefault(); const id = pick.dataset.sel;
    if (ui.lsel && !ui.lsel.has(id)) { ui.lsel = null; render(true); }
    ui.cm = { id, ids: ui.lsel && ui.lsel.size > 1 ? Array.from(ui.lsel) : null, x: e.clientX, y: e.clientY, alignRight: false, n: ++cmSeq }; renderCm(); return;
  }
  const sr = e.target.closest("[data-sroot]");
  if (sr) { const r = S.prefs.soundFolders[+sr.dataset.sroot]; if (r) { e.preventDefault(); ui.cm = { pc: { root: r, parts: [] }, x: e.clientX, y: e.clientY, alignRight: false, n: ++cmSeq }; renderCm(); } return; }
  const pd = e.target.closest("[data-pcdir]");
  if (pd) { const g = JSON.parse(pd.dataset.pcdir); if (g && g.root) { e.preventDefault(); ui.cm = { pc: { root: g.root, parts: g.parts || [] }, x: e.clientX, y: e.clientY, alignRight: false, n: ++cmSeq }; renderCm(); } return; }
  const bt = e.target.closest("[data-sbin]");
  if (bt) { e.preventDefault(); ui.cm = { bin: bt.dataset.sbin, x: e.clientX, y: e.clientY, alignRight: false, n: ++cmSeq }; renderCm(); return; }
  const row = e.target.closest("[data-dragfile]"); if (!row) return;
  e.preventDefault(); const p = row.dataset.dragfile;
  if (ui.msel && !ui.msel.has(p)) { ui.msel = null; render(true); }
  openCm(p, null, e.clientX, e.clientY);
  if (ui.cm && ui.msel && ui.msel.size > 1) { ui.cm.paths = Array.from(ui.msel); renderCm(); }
});
// pasta nova escrita no menu "Colocar na pasta"
document.addEventListener("keydown", (e) => {
  if (e.target.id !== "cmbinin") return;
  e.stopPropagation();
  if (e.key === "Enter") { e.preventDefault(); const v = e.target.value.trim(); if (v && ui.cm) { const P = cmPaths(); ui.cm.binNew = false; e.target.blur(); const b = newBin(v, P); if (b) toast((P.length === 1 ? "1 som" : P.length + " sons") + " em " + b.name); } }
  if (e.key === "Escape") { e.preventDefault(); if (ui.cm) ui.cm.binNew = false; e.target.blur(); renderCm(); }
}, true);
// nome da pasta nova / renomear: Enter grava, Esc desiste, sair do campo grava se tiver nome
function binNameDone(el, ok) {
  const v = el.value.trim();
  if (el.id === "binin") { const paths = ui.binNewPaths || []; ui.binNew = false; ui.binNewPaths = null; if (ok && v) { const b = newBin(v, paths); if (b && paths.length) toast((paths.length === 1 ? "1 som" : paths.length + " sons") + " em " + b.name); return; } render(true); return; }
  if (el.id === "binren") { const id = ui.binRen; ui.binRen = null; if (ok && v) { saveBins(sbins().map((b) => (b.id === id ? { id: b.id, name: v.slice(0, 40), paths: b.paths } : b))); return; } render(true); }
}
document.addEventListener("keydown", (e) => {
  const el = e.target; if (el.id !== "binin" && el.id !== "binren") return;
  e.stopPropagation();
  if (e.key === "Enter") { e.preventDefault(); el._done = true; binNameDone(el, true); }
  if (e.key === "Escape") { e.preventDefault(); el._done = true; binNameDone(el, false); }
}, true);
document.addEventListener("focusout", (e) => { const el = e.target; if ((el.id === "binin" || el.id === "binren") && !el._done) { el._done = true; binNameDone(el, true); } });
// pasta nova escrita no menu de um preset: Enter grava (e já põe o preset nela), Esc desiste
document.addEventListener("keydown", (e) => {
  if (e.target.id !== "cmpbinin") return;
  e.stopPropagation();
  if (e.key === "Enter") { e.preventDefault(); const v = e.target.value.trim(), id = ui.cm && ui.cm.id; if (v && id) { const ids = cmIds(); ui.cm.binNew = false; e.target.blur(); const b = newPbin(v, null, ids); if (b) toast((ids.length === 1 ? nameOf(ids[0]) : ids.length + " itens") + " em " + b.name); } }
  if (e.key === "Escape") { e.preventDefault(); if (ui.cm) ui.cm.binNew = false; e.target.blur(); renderCm(); }
}, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && ui.cm) { ui.cm = null; renderCm(); return; } if (e.key === "Escape" && (ui.msel || ui.lsel) && !typing()) { ui.msel = null; ui.lsel = null; render(true); return; } if (e.key === "Escape" && ui.pick && !ui.ob) { ui.pick = null; if (FD.player) { FD.player.pause(); FD.player = null; } render(true); } });
document.addEventListener("scroll", (e) => { if (ui.cm && !(e.target.closest && e.target.closest("#cm"))) { ui.cm = null; renderCm(); } }, true);
window.addEventListener("blur", () => { if (ui.cm) { ui.cm = null; renderCm(); } });
// início e fim: automático, sem corte ou manual (começa do corte automático, se tinha)
async function setTrim(path, m) {
  const s = soundByPath(path); if (!s) return;
  const meta = S.soundMeta[path] || {}, patch = { trim: m, noTrim: m === "off" };
  if (m === "manual" && meta.inMs == null) { patch.inMs = S.prefs.trimSilence && s.status === "trim" ? s.startMs : 0; patch.outMs = null; }
  await window.fd.set("soundMeta", path, patch);
}
function saveManual(s, a, b) {
  const dur = s.durMs || 0;
  return window.fd.set("soundMeta", s.path, { trim: "manual", noTrim: false, inMs: Math.max(0, Math.round(a)), outMs: !b || (dur && b >= dur - 5) ? null : Math.round(b) });
}
// arrastar as agulhas de início e fim
document.addEventListener("pointerdown", (e) => {
  const h = e.target.closest(".hd"); if (!h) return;
  e.preventDefault(); e.stopPropagation();
  const ed = h.closest(".wedit"), wv = ed.querySelector(".wave"), dur = +ed.dataset.dur, s = soundByPath(ed.dataset.edit); if (!s || !dur) return;
  const t = sndTrim(s); let a = t.start, b = t.end || dur;
  try { h.setPointerCapture(e.pointerId); } catch (x) {}
  ed.classList.add("drag"); h.classList.add("grab"); holdOn();
  const move = (ev) => {
    const r = wv.getBoundingClientRect(); let ms = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * dur;
    // ímã: perto da agulha (8 px), a barrinha gruda nela
    const P = FD.play, nd = P.a && P.file === s.path && P.a.duration ? P.a.currentTime * 1000 : -1;
    const snap = nd >= 0 && Math.abs(ms - nd) <= (8 / Math.max(1, r.width)) * dur;
    if (snap) ms = nd;
    h.classList.toggle("snap", snap);
    if (h.dataset.h === "in") a = Math.max(0, Math.min(ms, b - 30)); else b = Math.min(dur, Math.max(ms, a + 30));
    ed.style.setProperty("--in", ((a / dur) * 100).toFixed(2) + "%"); ed.style.setProperty("--out", ((b / dur) * 100).toFixed(2) + "%");
    FD.region(s.path, a, b >= dur - 5 ? 0 : b);
  };
  const up = () => {
    h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up);
    ed.classList.remove("drag"); h.classList.remove("grab", "snap"); holdOff();
    saveManual(s, a, b);
  };
  h.addEventListener("pointermove", move); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
});
// quadradinhos de fade: arrastar para dentro aumenta o fade (in a partir do início, out a partir do fim)
document.addEventListener("pointerdown", (e) => {
  const h = e.target.closest(".fh"); if (!h) return;
  e.preventDefault(); e.stopPropagation();
  const ed = h.closest(".wedit"), wv = ed.querySelector(".wave"), dur = +ed.dataset.dur, s = soundByPath(ed.dataset.edit); if (!s || !dur) return;
  const t = sndTrim(s), a = t.start, b = t.end || dur, f = FD.fadesOf(S.soundMeta[s.path]); let fi = f.fi, fo = f.fo;
  try { h.setPointerCapture(e.pointerId); } catch (x) {}
  ed.classList.add("fdrag"); h.classList.add("grab", "on"); holdOn();
  const move = (ev) => {
    const r = wv.getBoundingClientRect(), ms = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * dur, room = Math.max(0, b - a - 10);
    if (h.dataset.f === "in") fi = Math.round(Math.max(0, Math.min(ms - a, room - fo))); else fo = Math.round(Math.max(0, Math.min(b - ms, room - fi)));
    if (fi < 8) fi = 0; if (fo < 8) fo = 0;
    ed.style.setProperty("--fi", ((fi / dur) * 100).toFixed(2) + "%"); ed.style.setProperty("--fo", ((fo / dur) * 100).toFixed(2) + "%");
    const tr = ed.parentNode && ed.parentNode.querySelector(".trim"); if (tr) tr.textContent = sndTrimBase(s) + (fi || fo ? " · " + fadeTxt(fi, fo) : "");
  };
  const up = () => {
    h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up); h.removeEventListener("pointercancel", up);
    ed.classList.remove("fdrag"); h.classList.remove("grab"); holdOff();
    const patch = h.dataset.f === "in" ? { fadeInMs: fi || null } : { fadeOutMs: fo || null };
    S.soundMeta[s.path] = Object.assign(S.soundMeta[s.path] || {}, patch); FD.usePrefs(S); // já vale na prévia, antes do app confirmar
    window.fd.set("soundMeta", s.path, patch);
  };
  h.addEventListener("pointermove", move); h.addEventListener("pointerup", up); h.addEventListener("pointercancel", up);
});
document.addEventListener("dblclick", (e) => {
  const h = e.target.closest(".fh"); if (!h) return;
  const ed = h.closest(".wedit"); window.fd.set("soundMeta", ed.dataset.edit, h.dataset.f === "in" ? { fadeInMs: null } : { fadeOutMs: null });
});
// clicar ou arrastar na onda: só leva a agulha para o ponto, sem tocar (se estava tocando, pausa).
// Para ouvir: o play ou o Espaço, que tocam da agulha até o fim do trecho marcado.
document.addEventListener("pointerdown", (e) => {
  const wv = e.target.closest("[data-wave]"); if (!wv || !wv.firstChild || e.button !== 0 || e.target.closest(".hd,.fh")) return;
  e.preventDefault();
  const host = wv.closest(".srow,.snd,.sdet,.dwrap,.tile"), pl = host && host.querySelector('[data-play="' + CSS.escape(wv.dataset.wave) + '"]');
  const db = pl ? +pl.dataset.db : S.prefs.volumeDb, start = pl ? +pl.dataset.start : 0, end = pl ? +pl.dataset.end : 0, file = wv.dataset.wave;
  const frac = (ev) => { const r = wv.getBoundingClientRect(); return Math.max(0, Math.min(0.999, (ev.clientX - r.left) / r.width)); };
  FD.cue(file, frac(e), db, start, end);
  try { wv.setPointerCapture(e.pointerId); } catch (x) {}
  wv.classList.add("scrub"); ui.scrub = true; holdOn();
  let lastX = e.clientX; // arrastando, a agulha toca o som aos poucos, como no Premiere; só clicar continua sem tocar
  const move = (ev) => { const P = FD.play, f = frac(ev); wv.style.setProperty("--h", (f * 100).toFixed(2) + "%"); if (P.a && P.file === file && P.a.duration) { P.a.currentTime = f * P.a.duration; if (Math.abs(ev.clientX - lastX) >= 1) { lastX = ev.clientX; FD.scrub(file, f * P.a.duration, db); } wv.style.setProperty("--p", (f * 100).toFixed(2) + "%"); } };
  const up = () => { ui.scrub = false; FD.scrubEnd(); holdOff(); wv.classList.remove("scrub"); wv.removeEventListener("pointermove", move); wv.removeEventListener("pointerup", up); wv.removeEventListener("pointercancel", up); };
  wv.addEventListener("pointermove", move); wv.addEventListener("pointerup", up); wv.addEventListener("pointercancel", up);
});
// linha fraquinha mostrando onde vai tocar
document.addEventListener("mousemove", (e) => { const wv = e.target.closest && e.target.closest("[data-wave]"); if (wv) { const r = wv.getBoundingClientRect(); wv.style.setProperty("--h", (Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 100).toFixed(2) + "%"); } });
document.addEventListener("dragstart", (e) => { if (ui.scrub) { e.preventDefault(); e.stopPropagation(); } }, true);
// teclado na aba Sons: Espaço toca/pausa, ↑↓ trocam de som (← → também nos ícones), I e O marcam início e fim tocando
const typing = () => { const a = document.activeElement; return !!a && ((a.tagName === "INPUT" && a.type !== "range") || a.tagName === "TEXTAREA" || a.tagName === "SELECT" || a.isContentEditable); };
const sonsKeys = () => ui.tab === "sons" && !ui.capture && !ui.ob;
document.addEventListener("keyup", (e) => { if (e.code === "Space" && sonsKeys() && !typing()) e.preventDefault(); });
document.addEventListener("keydown", (e) => {
  if (!sonsKeys() || e.ctrlKey || e.altKey || e.metaKey) return;
  const ae = document.activeElement;
  if (e.code === "Space") {
    if (typing()) return;
    e.preventDefault(); if (e.repeat) return;
    let s = (ui.ssel && soundByPath(ui.ssel)) || (FD.play.file && soundByPath(FD.play.file));
    if (!s) { const r = $("main").querySelector(".srow,.tile"); s = r && soundByPath(r.dataset.ssel); if (s) { ui.ssel = s.path; render(true); } }
    if (!s) return;
    const t = sndTrim(s); FD.toggle(s.path, t.start, sndDb(s), t.end);
    const b = document.querySelector('.srow.on .pl,.tile.on .tpl'); if (b) { b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop"); }
    return;
  }
  if (["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)) {
    if (ae && ae.type === "range") return;
    if (typing() && !(ae.id === "sq" && (e.key === "ArrowDown" || e.key === "ArrowUp"))) return;
    const rows = Array.from($("main").querySelectorAll(".srow,.tile")); if (!rows.length) return;
    if (needleKeys(e)) return; // com um som aberto, ← → andam a agulha (abaixo)
    if (ae && ae.id === "sq") ae.blur(); // ↓ na busca: vai para os resultados, e as setas passam a valer para o app
    e.preventDefault();
    // nos ícones: ↑↓ andam uma fileira (←→ só andam na grade quando nenhum som está aberto)
    const cols = rows[0].classList.contains("tile") ? Math.max(1, rows.filter((r) => r.offsetTop === rows[0].offsetTop).length) : 1;
    const dir = (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1) * (cols > 1 && (e.key === "ArrowDown" || e.key === "ArrowUp") ? cols : 1);
    let i = rows.findIndex((r) => r.dataset.ssel === ui.ssel);
    i = i < 0 ? (dir > 0 ? 0 : rows.length - 1) : Math.max(0, Math.min(rows.length - 1, i + dir));
    const np = rows[i].dataset.ssel;
    if (np !== ui.ssel) { FD.stop(); ui.ssel = np; if (ui.cm) { ui.cm = null; renderCm(); } render(true); const r = $("main").querySelector(".srow.on,.tile.on"); if (r) r.scrollIntoView({ block: "nearest" }); }
    return;
  }
  const k = e.key.toLowerCase();
  if ((k === "i" || k === "o") && !typing()) {
    const s = ui.ssel && soundByPath(ui.ssel); if (!s) return;
    e.preventDefault();
    const P = FD.play; if (!(P.a && P.file === s.path)) { toast("Clique na onda no ponto certo (ou toque o som) e aperte " + k.toUpperCase()); return; }
    const ms = P.a.currentTime * 1000, dur = s.durMs || (P.a.duration || 0) * 1000, t = sndTrim(s);
    let a = t.start, b = t.end || dur;
    if (k === "i") { a = ms; if (b <= a + 30) b = dur; } else { if (ms <= a + 30) { toast("O fim precisa ficar depois do início", true); return; } b = ms; }
    saveManual(s, a, b); FD.region(s.path, a, b >= dur - 5 ? 0 : b);
    toast((k === "i" ? "Início" : "Fim") + " marcado em " + (ms / 1000).toFixed(2).replace(".", ",") + " s");
  }
});
// ---------- zoom na onda do editor ----------
// Alt + rodinha: zoom no ponto do mouse (como no Premiere). Rodinha sozinha com zoom: anda para os lados.
// Duplo clique na onda: volta ao tamanho normal.
function zoomSet(ed, z, o, redraw) {
  const path = ed.dataset.edit, dur = +ed.dataset.dur || 0, zmax = Math.max(1, Math.min(64, dur / 50));
  z = Math.max(1, Math.min(zmax, z)); o = z <= 1.001 ? 0 : Math.max(0, Math.min(1 - 1 / z, o));
  if (z <= 1.001) { z = 1; delete ui.zoom[path]; } else ui.zoom[path] = { z, o };
  ed.style.setProperty("--z", z); ed.style.setProperty("--zo", o); ed.classList.toggle("zm", z > 1);
  const zi = ed.querySelector(".zinfo"), zb = ed.querySelector(".zbar"), th = zb && zb.querySelector("i");
  if (zi && zb && th && zb.classList.contains("on") && z > 1) {
    th.style.left = (o * 100).toFixed(2) + "%"; th.style.width = (100 / z).toFixed(2) + "%";
    zi.textContent = "Zoom " + (z < 10 ? z.toFixed(1).replace(".", ",").replace(",0", "") : Math.round(z)) + "×";
  } else if (zi && zb) { const tmp = document.createElement("span"); tmp.innerHTML = zoomUi(z, o); zi.replaceWith(tmp.children[0]); zb.replaceWith(tmp.children[0]); }
  clearTimeout(ui.zoomT);
  if (redraw !== false) ui.zoomT = setTimeout(() => render(true), 220); // a onda com mais detalhe
}
document.addEventListener("wheel", (e) => {
  const ed = e.target.closest && e.target.closest(".wedit"); if (!ed || e.target.closest("[data-vpill]")) return;
  const Z = zoomOf(ed.dataset.edit);
  if (e.altKey) {
    e.preventDefault();
    const r = ed.getBoundingClientRect(), mx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), at = Z.o + mx / Z.z;
    const z = Z.z * (e.deltaY < 0 ? 1.25 : 0.8);
    ui.zoomFree[ed.dataset.edit] = true; zoomSet(ed, z, at - mx / z);
  } else if (Z.z > 1) {
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    ui.zoomFree[ed.dataset.edit] = true; zoomSet(ed, Z.z, Z.o + (d / 100) * 0.15 / Z.z, false);
  }
}, { passive: false });
document.addEventListener("dblclick", (e) => {
  const ed = e.target.closest(".wedit"); if (!ed || e.target.closest(".fh,.hd,.zbar") || !ui.zoom[ed.dataset.edit]) return;
  zoomSet(ed, 1, 0);
});
// barra de rolagem do zoom: arrastar anda, clicar fora vai direto para lá, puxar as pontas dá zoom
document.addEventListener("pointerdown", (e) => {
  const zb = e.target.closest && e.target.closest(".wedit .zbar.on"); if (!zb || e.button !== 0) return;
  e.preventDefault(); e.stopPropagation();
  const ed = zb.closest(".wedit"), path = ed.dataset.edit, r = zb.getBoundingClientRect(), Z0 = zoomOf(path);
  const end = e.target.closest(".ze"), onThumb = e.target.closest(".zbar i"), fx = (x) => (x - r.left) / r.width;
  let a0 = Z0.o, b0 = Z0.o + 1 / Z0.z; const x0 = e.clientX;
  if (!onThumb) { const span = b0 - a0; a0 = fx(e.clientX) - span / 2; b0 = a0 + span; zoomSet(ed, Z0.z, a0, false); a0 = zoomOf(path).o; b0 = a0 + span; }
  ui.zoomFree[path] = true; zb.classList.add("grab"); if (end) end.classList.add("grab");
  const dur = +ed.dataset.dur || 0, minSpan = 1 / Math.max(1, Math.min(64, dur / 50));
  const move = (ev) => {
    const d = (ev.clientX - x0) / r.width;
    if (end && end.classList.contains("l")) { const a = Math.max(0, Math.min(b0 - minSpan, a0 + d)); zoomSet(ed, 1 / (b0 - a), a, false); }
    else if (end) { const b = Math.min(1, Math.max(a0 + minSpan, b0 + d)); zoomSet(ed, 1 / (b - a0), a0, false); }
    else zoomSet(ed, 1 / (b0 - a0), a0 + d, false);
  };
  const up = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); zb.classList.remove("grab"); if (end) end.classList.remove("grab"); if (end) { clearTimeout(ui.zoomT); ui.zoomT = setTimeout(() => render(true), 220); } };
  document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
}, true);
// mantém a agulha à vista com zoom, enquanto toca. Se a pessoa andou pela onda, ela fica onde a pessoa deixou até o próximo play.
ui.zoomFree = ui.zoomFree || {};
FD.onPlay = (path) => { delete ui.zoomFree[path]; };
function zoomFollow(path, ms) {
  if (!ui.zoom[path] || ui.zoomFree[path]) return;
  const ed = document.querySelector('.wedit[data-edit="' + CSS.escape(path) + '"]'), Z = zoomOf(path); if (!ed || Z.z <= 1) return;
  const f = ms / (+ed.dataset.dur || 1), span = 1 / Z.z;
  if (f < Z.o + span * 0.05 || f > Z.o + span * 0.95) zoomSet(ed, Z.z, f - span / 2, false);
}
FD.onTick = zoomFollow; // tocando com zoom: a onda anda junto com a agulha
// ← →: anda a agulha 10 ms (com Shift, 100 ms), como no Premiere; ↑ ↓ trocam de som.
// Vale na lista e nos ícones, sempre que um som está aberto (Alt + ← → também funciona).
const needleKeys = (e) => (e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.ctrlKey && !e.metaKey && !!ui.ssel && !!soundByPath(ui.ssel);
document.addEventListener("keydown", (e) => {
  if (!needleKeys(e) || !sonsKeys() || typing()) return;
  const ae = document.activeElement; if (ae && ae.type === "range") return;
  const s = ui.ssel && soundByPath(ui.ssel); if (!s) return;
  e.preventDefault();
  const t = sndTrim(s), dur = s.durMs || 0, step = (e.shiftKey ? 100 : 10) * (e.key === "ArrowLeft" ? -1 : 1);
  const P = FD.play, go = () => {
    if (!(P.a && P.file === s.path && P.a.duration)) return;
    if (!P.a.paused) P.a.pause();
    P.a.currentTime = Math.max(0, Math.min(P.a.duration - 0.001, P.a.currentTime + step / 1000));
    FD.sync(); delete ui.zoomFree[s.path]; zoomFollow(s.path, P.a.currentTime * 1000);
  };
  if (P.a && P.file === s.path) go(); else FD.cue(s.path, dur ? t.start / dur : 0, sndDb(s), t.start, t.end).then(go);
});
// roda do mouse na pílula: ±0,5 dB
document.addEventListener("wheel", (e) => {
  const b = e.target.closest("[data-vpill]"); if (!b) return;
  e.preventDefault();
  const p = b.dataset.vpill, s = soundByPath(p); if (!s) return;
  const cur = b._v != null ? b._v : sndDb(s), v = Math.max(-30, Math.min(6, Math.round((cur + (e.deltaY < 0 ? 0.5 : -0.5)) * 2) / 2));
  b._v = v; b.textContent = FD.db(v); b.classList.add("own"); FD.setVolume(p, v);
  const pl = b.closest(".srow") && b.closest(".srow").querySelector("[data-play]"); if (pl) pl.dataset.db = v;
  clearTimeout(b._t); b._t = setTimeout(() => { b._v = null; window.fd.set("soundMeta", p, { volumeDb: v }); }, 350);
}, { passive: false });
// arrastar: avisa antes para o volume do som ir junto para o clipe novo
const dragSet = (p) => (ui.msel && ui.msel.has(p) && ui.msel.size > 1 ? Array.from(ui.msel) : [p]);
document.addEventListener("mousedown", (e) => { if (e.button !== 0 || e.ctrlKey || e.metaKey) return; const r = e.target.closest("[data-dragfile]"); if (r && !e.target.closest("button")) for (const p of dragSet(r.dataset.dragfile)) window.fd.dragPrep(p); });
document.addEventListener("dragstart", (e) => {
  const r = e.target.closest("[data-dragfile]"); if (!r) return;
  e.preventDefault();
  const paths = dragSet(r.dataset.dragfile);
  // enquanto arrasta, as pastas do ForeverDeck aparecem embaixo para soltar (para o Premiere, nada muda)
  ui.drag = { paths, at: Date.now() }; renderDock();
  insEnd(); document.querySelectorAll("#main .srow,#main .tile").forEach((x) => { if (paths.indexOf(x.dataset.ssel) >= 0) x.classList.add("dragging"); });
  window.fd.drag(r.dataset.dragfile, paths.filter((p) => p !== r.dataset.dragfile));
});
// ---------- onde o item arrastado vai entrar (sons e presets) ----------
// As posições das linhas são lidas no começo do arrastar: abrir o espaço mexe nelas, e assim o alvo não fica pulando.
const Ins = { sel: "", rows: [], rects: [], sc: null, st: 0, cur: null };
function insScroller(el) { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p; } return null; }
function insMeasure(sel) {
  if (Ins.sel === sel && Ins.rows.length && Ins.rows.every((r) => r.isConnected)) return;
  insShow(null);
  Ins.sel = sel; Ins.rows = Array.from(document.querySelectorAll(sel));
  Ins.sc = Ins.rows.length ? insScroller(Ins.rows[0]) : null; Ins.st = Ins.sc ? Ins.sc.scrollTop : 0;
  Ins.rects = Ins.rows.map((r) => r.getBoundingClientRect());
}
// devolve { el, i, after } para o ponto do mouse, ou null fora das linhas
function insPick(x, y) {
  const dy = Ins.sc ? Ins.sc.scrollTop - Ins.st : 0, tile = Ins.rows.length && Ins.rows[0].classList.contains("tile");
  for (let i = 0; i < Ins.rows.length; i++) {
    const b = Ins.rects[i], t = b.top - dy, bt = b.bottom - dy, pad = tile ? 6 : 4;
    if (x < b.left - (tile ? pad : 24) || x > b.right + (tile ? pad : 24) || y < t - pad || y > bt + pad) continue;
    return { el: Ins.rows[i], i, after: tile ? x > (b.left + b.right) / 2 : y > (t + bt) / 2 };
  }
  return null;
}
// abre um espaço entre as duas linhas vizinhas e desenha a linha azul no meio dele
function insShow(x) {
  const same = (a, b) => (!a && !b) || (a && b && a.el === b.el && a.after === b.after);
  if (same(Ins.cur, x)) return;
  document.querySelectorAll(".gapa,.gapb,.insb,.insa").forEach((r) => r.classList.remove("gapa", "gapb", "insb", "insa"));
  Ins.cur = x; if (!x) return;
  const A = x.after ? x.el : Ins.rows[x.i - 1], B = x.after ? Ins.rows[x.i + 1] : x.el;
  if (A) A.classList.add("gapa"); if (B) B.classList.add("gapb");
  if (B) B.classList.add("insb"); else A.classList.add("insa");
}
function insEnd() { insShow(null); Ins.sel = ""; Ins.rows = []; Ins.rects = []; document.querySelectorAll(".dragging").forEach((r) => r.classList.remove("dragging")); dockMsg(null); }
// texto da barra de baixo durante o arrastar: null volta ao normal
function dockMsg(t) { const el = $("dock"), k = el && el.querySelector(".dk"); if (!k) return; if (!k.dataset.def) k.dataset.def = k.textContent; const v = t || k.dataset.def; if (k.textContent !== v) { k.textContent = v; k.classList.toggle("tip", !!t); } }
const LIB_ORDER = "Aqui a ordem é a do app. Crie uma pasta no ForeverDeck para ordenar do seu jeito.";
// soltar sons numa pasta do ForeverDeck (o arrastar vem do Windows, então só vale o que começou aqui)
function dropBin(e) { return ui.drag && Date.now() - ui.drag.at < 120000 && e.target.closest && e.target.closest("[data-sbin],[data-dockbin]"); }
document.addEventListener("dragover", (e) => {
  const t = dropBin(e); if (!t) return;
  e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  const id = t.dataset.sbin || t.dataset.dockbin;
  if (ui.binDrop !== id) { ui.binDrop = id; document.querySelectorAll(".drop").forEach((x) => x.classList.remove("drop")); t.classList.add("drop"); }
});
document.addEventListener("dragleave", (e) => { const t = e.target.closest && e.target.closest("[data-sbin],[data-dockbin]"); if (t && !t.contains(e.relatedTarget)) { t.classList.remove("drop"); ui.binDrop = null; } });
document.addEventListener("drop", (e) => {
  const t = dropBin(e), paths = ui.drag && ui.drag.paths;
  if (t) e.preventDefault();
  ui.drag = null; ui.binDrop = null; insEnd(); renderDock();
  if (!t || !paths) return;
  const id = t.dataset.sbin || t.dataset.dockbin;
  if (id === "+") { ui.binNew = true; ui.binNewPaths = paths; if (ui.tab === "sons") { ui.sdir = null; } render(true); requestAnimationFrame(() => { const i = $("binin"); if (i) i.focus(); }); return; }
  putInBin(id, paths);
});
// dentro de uma pasta do ForeverDeck: soltar o som em cima de outro muda a ordem (linha azul mostra onde entra)
// sobre as linhas, mas fora de uma pasta do ForeverDeck: avisa que ali a ordem é por nome
function sndIns(e) {
  const d = ui.drag && ui.tab === "sons" && !(ui.sq || "").trim() && !ui.sfilter ? sndDir() : null; if (!d || d.recent) return null;
  insMeasure("#main .srow,#main .tile");
  const x = insPick(e.clientX, e.clientY); if (!x) return null;
  if (ui.drag.paths.indexOf(x.el.dataset.ssel) >= 0) return null;
  x.path = x.el.dataset.ssel; x.dir = d; return x;
}
document.addEventListener("dragover", (e) => {
  if (dropBin(e)) { insShow(null); dockMsg(null); return; }
  const x = sndIns(e); insShow(x); dockMsg(x ? "Solte para mudar a ordem" : null);
  if (x) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "move"; }
});
document.addEventListener("drop", (e) => {
  const x = sndIns(e), shown = Ins.rows.map((r) => r.dataset.ssel); insEnd(); if (!x) return;
  e.preventDefault();
  const paths = ui.drag.paths; ui.drag = null; renderDock();
  if (!x.dir.bin) {
    // pasta do PC: a ordem fica guardada só no ForeverDeck
    const rest = shown.filter((p) => paths.indexOf(p) < 0); let i = rest.indexOf(x.path); if (i < 0) return; if (x.after) i++;
    const first = !pcOrd(x.dir); rest.splice(i, 0, ...paths.filter((p) => shown.indexOf(p) >= 0));
    savePcOrd(x.dir, rest); if (first) toast("Ordem guardada só no ForeverDeck. Os arquivos não mudam.");
    return;
  }
  const b = binById(x.dir.bin); if (!b) return;
  const rest = b.paths.filter((p) => paths.indexOf(p) < 0); let i = rest.indexOf(x.path); if (i < 0) return; if (x.after) i++;
  rest.splice(i, 0, ...paths.filter((p) => b.paths.indexOf(p) >= 0));
  saveBins(sbins().map((y) => (y.id === b.id ? { id: y.id, name: y.name, paths: rest } : y)));
}, true);
// o arrastar acabou fora daqui (no Premiere) ou foi cancelado: o mouse volta sem botão apertado
document.addEventListener("mousemove", (e) => { if (ui.drag && e.buttons === 0 && Date.now() - ui.drag.at > 300) { ui.drag = null; ui.binDrop = null; insEnd(); renderDock(); } });
window.addEventListener("focus", () => { if (ui.drag) { ui.drag = null; insEnd(); renderDock(); } });
function renderDock() {
  let el = $("dock");
  const show = ((ui.drag || ui.xdrag) && ui.tab === "sons") || (ui.pdrag && ui.tab === "lib");
  if (!show) { if (el) el.classList.remove("show"); return; }
  if (!el) { el = document.createElement("div"); el.id = "dock"; document.body.appendChild(el); }
  if (ui.pdrag) {
    el.innerHTML = '<span class="dk">' + (presetById(ui.pdrag.id) ? "Solte numa pasta, ou fora daqui num clipe do Premiere" : /^t:/.test(ui.pdrag.id) ? "Solte numa pasta, ou fora daqui num corte do Premiere" : "Solte numa pasta do ForeverDeck") + "</span>" +
      pbinAll().map((b) => '<span class="dchip" data-dockpbin="' + E(b.id) + '">' + FD.svg(FD.icon.binMine, 14) + E(pbinLabel(b)) + "</span>").join("") +
      '<span class="dchip add" data-dockpbin="+">' + FD.svg("M12 5v14M5 12h14", 14) + "Nova pasta</span>";
    void el.offsetWidth; el.classList.add("show"); return;
  }
  const n = ui.drag ? ui.drag.paths.length : 0;
  el.innerHTML = '<span class="dk">' + (n > 1 ? n + " sons · " : "") + (ui.drag ? "Soltar numa pasta do ForeverDeck" : "Solte numa pasta: o arquivo continua onde está") + "</span>" +
    sbins().map((b) => '<span class="dchip" data-dockbin="' + E(b.id) + '">' + FD.svg(FD.icon.binMine, 14) + E(b.name) + "</span>").join("") +
    '<span class="dchip add" data-dockbin="+">' + FD.svg("M12 5v14M5 12h14", 14) + "Nova pasta</span>";
  void el.offsetWidth; el.classList.add("show");
}

// arrastar um preset da Biblioteca: numa pasta (aqui dentro) ou, fora da janela, num clipe da timeline do Premiere.
// Soltou num clipe selecionado: o Premiere aplica em todos os selecionados. Soltou em outro: só nele.
document.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || e.ctrlKey || e.shiftKey || e.altKey || ui.tab !== "lib" || ui.pdrag) return;
  const pk = e.target.closest(".list .row .pick"); if (!pk) return;
  const id = pk.dataset.sel; if (!presetById(id) && !fxById(id)) return;
  const ids = ui.lsel && ui.lsel.has(id) && ui.lsel.size > 1 ? Array.from(ui.lsel) : [id];
  const row = pk.closest(".row"), x0 = e.clientX, y0 = e.clientY; let on = false, last = e, ins = null;
  try { pk.setPointerCapture(e.pointerId); } catch (x) {}
  const out = (ev) => ev.clientX < 0 || ev.clientY < 0 || ev.clientX >= innerWidth || ev.clientY >= innerHeight;
  const spot = (ev) => { if (out(ev)) return null; const el = document.elementFromPoint(ev.clientX, ev.clientY); return el && el.closest("[data-pbin],[data-dockpbin]"); };
  // dentro de uma pasta: soltar em cima de outra linha muda a ordem (linha azul mostra onde entra)
  const insAt = (ev) => {
    if (ui.q.trim() || out(ev)) return null;
    insMeasure("#main .list .row"); const x = insPick(ev.clientX, ev.clientY); if (!x) return null;
    const k = x.el.querySelector("[data-sel]"); if (!k || ids.indexOf(k.dataset.sel) >= 0) return null;
    if (!ui.pdir || !pbinById(ui.pdir)) return { lib: true };
    x.id = k.dataset.sel; return x;
  };
  const markIns = (x) => { ins = x && !x.lib ? x : null; insShow(ins); dockMsg(x ? (x.lib ? LIB_ORDER : "Solte para mudar a ordem") : null); };
  const mark = (t) => { const k = t ? t.dataset.pbin || t.dataset.dockpbin : null; if (ui.pbinDrop === k) return; ui.pbinDrop = k; document.querySelectorAll(".drop").forEach((x) => x.classList.remove("drop")); if (t) t.classList.add("drop"); };
  const move = (ev) => {
    last = ev;
    if (!on) {
      if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) < 10) return;
      on = true; holdOn(); ui.pdrag = { id, ids, at: Date.now() }; if (ui.cm) closeCm();
      document.querySelectorAll(".list .row").forEach((r) => { const k = r.querySelector("[data-sel]"); if (k && ids.indexOf(k.dataset.sel) >= 0) r.classList.add("dragging"); });
      document.body.classList.add("pdragging"); renderDock();
      window.fd.pghost("start", ids.length > 1 ? ids.length + " itens" : nameOf(id), ev.screenX, ev.screenY);
    }
    window.fd.pghost("move", "", ev.screenX, ev.screenY);
    const t = spot(ev); mark(t); markIns(t ? null : insAt(ev));
  };
  const stop = () => { pk.removeEventListener("pointermove", move); pk.removeEventListener("pointerup", up); pk.removeEventListener("pointercancel", cancel); pk.removeEventListener("lostpointercapture", cancel); document.removeEventListener("keydown", esc, true); };
  const finish = () => { ui.pdragJust = Date.now(); ui.pdrag = null; holdOff(); mark(null); markIns(null); insEnd(); document.body.classList.remove("pdragging"); renderDock(); window.fd.pghost("end"); };
  const cancel = () => { stop(); if (on) finish(); };
  const esc = (ev) => { if (ev.key === "Escape" && on) { ev.preventDefault(); ev.stopPropagation(); cancel(); } };
  const up = async (ev) => {
    stop(); if (!on) return;
    const t = spot(ev), outside = out(ev), a0 = t ? null : insAt(ev), at = a0 && !a0.lib ? a0 : null;
    finish();
    if (t) {
      const k = t.dataset.pbin || t.dataset.dockpbin;
      if (k === "+") { ui.pbinNew = true; ui.pbinNewIds = ids; render(true); requestAnimationFrame(() => { const i = $("pbinin"); if (i) i.focus(); }); return; }
      const b = pbinById(k); if (!b) return;
      const add = ids.filter((x) => b.ids.indexOf(x) < 0);
      if (!add.length) { toast((ids.length === 1 ? nameOf(id) : "Esses itens") + " já " + (ids.length === 1 ? "está" : "estão") + " em " + b.name); return; }
      putInPbin(k, add); ui.lsel = null; return;
    }
    if (at) {
      const b = pbinById(ui.pdir); if (!b) return;
      const rest = b.ids.filter((x) => ids.indexOf(x) < 0); let i = rest.indexOf(at.id); if (i < 0) return; if (at.after) i++;
      const moved = ids.filter((x) => b.ids.indexOf(x) >= 0); rest.splice(i, 0, ...moved);
      savePbins(pbins().map((x) => (x.id === b.id ? Object.assign({}, x, { ids: rest }) : x))); return;
    }
    if (!outside) return;
    if (ids.length > 1) { toast("Para a timeline, arraste um por vez.", true); return; }
    const isTr = /^t:/.test(id), isFx = /^e:[va]:/.test(id);
    if (!presetById(id) && !isTr && !isFx) { toast("Esse item não dá para soltar na timeline. Use a tecla ou Aplicar agora.", true); return; }
    toast(isTr ? "Pondo a transição no corte…" : "Aplicando no clipe…");
    const r = await window.fd.pdrop(id, ev.screenX, ev.screenY);
    toast(r.ok ? r.msg : r.error, !r.ok);
  };
  pk.addEventListener("pointermove", move); pk.addEventListener("pointerup", up); pk.addEventListener("pointercancel", cancel); pk.addEventListener("lostpointercapture", cancel);
  document.addEventListener("keydown", esc, true);
});

window.fd.onState((s) => { S = s; render(true); });
window.fd.state().then((s) => { S = s; ui.anim = true; render(); });

// ---------- volume digitado: clicar no "-6 dB" vira um campo ----------
function dbEdit(b) {
  if (b.querySelector("input")) return;
  const path = b.dataset.dbed, s0 = soundByPath(path); if (!s0) return;
  const v0 = sndDb(s0), inp = document.createElement("input");
  inp.className = "dbin"; inp.type = "text"; inp.inputMode = "decimal"; inp.value = String(v0).replace(".", ",");
  inp.setAttribute("aria-label", "Volume em dB"); b.textContent = ""; b.appendChild(inp); const u = document.createElement("span"); u.className = "dbu"; u.textContent = "dB"; b.appendChild(u); b.classList.add("ed");
  inp.focus(); inp.select();
  let done = false;
  const end = (save) => {
    if (done) return; done = true;
    let v = parseFloat(String(inp.value).replace(",", ".").replace(/[^0-9.+-]/g, ""));
    if (!save || !isFinite(v)) { b.classList.remove("ed"); b.textContent = FD.db(v0); return; }
    v = Math.max(-30, Math.min(6, Math.round(v * 10) / 10));
    b.classList.remove("ed"); b.textContent = FD.db(v);
    const r = b.closest(".vol") && b.closest(".vol").querySelector("[data-svol]"); if (r) r.value = v;
    document.querySelectorAll("[data-play]").forEach((pl) => { if (pl.dataset.play === path) pl.dataset.db = v; });
    FD.setVolume(path, v);
    S.soundMeta[path] = Object.assign({}, S.soundMeta[path], { volumeDb: v });
    window.fd.set("soundMeta", path, { volumeDb: v });
  };
  // as teclas ficam só no campo: nada de atalho, setas ou preset enquanto digita
  inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); end(true); } else if (e.key === "Escape") { e.preventDefault(); end(false); } });
  inp.addEventListener("keyup", (e) => e.stopPropagation());
  inp.addEventListener("blur", () => end(true));
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-dbed]"); if (!b) return;
  e.preventDefault(); e.stopPropagation(); dbEdit(b);
}, true);
document.addEventListener("keydown", (e) => { const b = e.target.closest && e.target.closest("[data-dbed]"); if (b && !b.classList.contains("ed") && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.stopPropagation(); dbEdit(b); } }, true);

// ---------- janela de seleção: arrastar num espaço vazio desenha um retângulo ----------
// Sons: marca como o Ctrl + clique (ui.msel). Presets: como a seleção de vários (ui.lsel). Ctrl soma ao que já estava.
const BOX = { on: false };
// começa em qualquer espaço vazio da aba: entre os itens, nas margens dos lados, embaixo da lista e no vão acima dela
function boxKind(t) {
  const pane = t.closest("#main > .pane.sons, #main > .view"); if (!pane) return null;
  const c = pane.querySelector(".slist.scroll, .list.scroll"); if (!c) return null;
  if (t.closest(".srow,.tile,.row,.bin,.bins,button,input,select,textarea,a,label,.crumbs,.ordn,.empty,.title,.sstat,.sbar,.head,.chips,.search,[data-act]")) return null;
  return { c, sons: c.classList.contains("slist") };
}
document.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || BOX.on || ui.cm) return;
  const k = boxKind(e.target); if (!k) return;
  const r = k.c.getBoundingClientRect();
  if (k.c.contains(e.target) && e.clientX > r.left + k.c.clientWidth && e.clientX <= r.right) return; // a barra de rolagem
  const sel = k.sons ? "[data-ssel]" : ".row";
  const keyOf = (el) => k.sons ? el.dataset.ssel : (el.querySelector("[data-sel]") || {}).dataset ? el.querySelector("[data-sel]").dataset.sel : null;
  const add = e.ctrlKey || e.metaKey;
  const base = new Set(add ? (k.sons ? Array.from(ui.msel || (ui.ssel ? [ui.ssel] : [])) : Array.from(ui.lsel || (ui.sel ? [ui.sel] : []))) : []);
  Object.assign(BOX, { on: true, k, sel, keyOf, base, add, x0: e.clientX, y0: e.clientY + k.c.scrollTop, x: e.clientX, y: e.clientY, moved: false, el: null, raf: 0, hit: new Set(), pid: e.pointerId });
  e.preventDefault();
});
function boxDraw() {
  const B = BOX, c = B.k.c, r = c.getBoundingClientRect();
  const y0 = B.y0 - c.scrollTop, x1 = Math.min(B.x0, B.x), x2 = Math.max(B.x0, B.x);
  const yy = Math.max(r.top, Math.min(r.bottom, B.y)), y1 = Math.min(y0, yy), y2 = Math.max(y0, yy);
  if (!B.el) { B.el = document.createElement("div"); B.el.className = "fdbox"; document.body.appendChild(B.el); }
  const top = Math.max(r.top, y1), bot = Math.min(r.bottom, y2);
  Object.assign(B.el.style, { left: x1 + "px", top: top + "px", width: Math.max(0, x2 - x1) + "px", height: Math.max(0, bot - top) + "px" });
  const hit = new Set();
  c.querySelectorAll(B.sel).forEach((el) => {
    const q = el.getBoundingClientRect(), id = B.keyOf(el); if (!id) return;
    const on = q.right > x1 && q.left < x2 && q.bottom > y1 && q.top < y2;
    if (on) hit.add(id);
    el.classList.toggle("ms", on || B.base.has(id));
  });
  B.hit = hit;
}
function boxLoop() {
  const B = BOX; if (!B.on) return;
  const c = B.k.c, r = c.getBoundingClientRect(), edge = 36;
  let v = 0;
  if (B.y < r.top + edge) v = -Math.ceil((r.top + edge - B.y) / 3);
  else if (B.y > r.bottom - edge) v = Math.ceil((B.y - (r.bottom - edge)) / 3);
  if (v) { c.scrollTop += Math.max(-24, Math.min(24, v)); boxDraw(); }
  B.raf = requestAnimationFrame(boxLoop);
}
document.addEventListener("pointermove", (e) => {
  const B = BOX; if (!B.on) return;
  B.x = e.clientX; B.y = e.clientY;
  if (!B.moved) {
    if (Math.abs(B.x - B.x0) + Math.abs(B.y + B.k.c.scrollTop - B.y0) < 5) return;
    B.moved = true; document.body.classList.add("boxing"); B.raf = requestAnimationFrame(boxLoop);
  }
  boxDraw();
});
function boxEnd(cancel) {
  const B = BOX; if (!B.on) return;
  B.on = false; cancelAnimationFrame(B.raf); document.body.classList.remove("boxing");
  if (B.el) { const el = B.el; el.classList.add("out"); setTimeout(() => el.remove(), 180); }
  if (cancel) { render(true); return; }
  if (!B.moved) { // clique num espaço vazio: desmarca, como no Windows
    if (!B.add) { if (B.k.sons) { if (ui.msel) { ui.msel = null; render(true); } } else if (ui.lsel) { ui.lsel = null; render(true); } }
    return;
  }
  const all = new Set(B.base); B.hit.forEach((id) => all.add(id));
  if (B.k.sons) { ui.msel = all.size ? all : null; }
  else { ui.lsel = all.size ? all : null; }
  ui.anim = false; render(true);
  // o clique que vem logo depois de soltar não pode fazer nada
  const eat = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
  document.addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => document.removeEventListener("click", eat, true), 50);
}
document.addEventListener("pointerup", () => boxEnd(false));
document.addEventListener("pointercancel", () => boxEnd(true));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && BOX.on) { e.stopPropagation(); boxEnd(true); } }, true);

// clique x arrasto nos sons: anda mais de 5 px com o botão apertado = não é clique
const CLK = { x: 0, y: 0, moved: false, row: null };
document.addEventListener("pointerdown", (e) => { CLK.x = e.clientX; CLK.y = e.clientY; CLK.moved = false; CLK.row = e.target.closest ? e.target.closest("[data-ssel]") : null; }, true);
document.addEventListener("pointermove", (e) => { if (e.buttons && !CLK.moved && Math.abs(e.clientX - CLK.x) + Math.abs(e.clientY - CLK.y) > 5) CLK.moved = true; }, true);
document.addEventListener("dragstart", () => { CLK.moved = true; }, true);
// Esc fecha o painel do som (quando não está digitando nem com menu ou seleção aberta)
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented || typing() || ui.cm || ui.msel || ui.lsel || ui.pick || BOX.on) return;
  if (ui.tab === "sons" && ui.ssel) { ui.ssel = null; ui.anim = false; render(true); }
}, true); // antes dos outros: com seleção de vários aberta, o Esc só limpa a seleção

// ---------- arrastar do Explorador do Windows para uma pasta do ForeverDeck ----------
// O app guarda só o caminho do som: nada é copiado, movido nem renomeado.
const xFiles = (e) => !ui.drag && !ui.pdrag && e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf("Files") >= 0;
function xTarget(e) { // pasta embaixo do mouse; dentro de uma pasta do ForeverDeck, a área toda vale
  const t = e.target.closest && e.target.closest("[data-sbin],[data-dockbin]");
  if (t) return { id: t.dataset.sbin || t.dataset.dockbin, el: t };
  const d = sndDir(), el = document.querySelector("#main .slist");
  if (d && d.bin && !(ui.sq || "").trim() && e.target.closest && e.target.closest("#main")) return { id: d.bin, el };
  if (!sbins().length && e.target.closest && e.target.closest("#main")) return { id: "+", el }; // ainda sem pastas: cria a primeira
  return null;
}
function xMark(el) { document.querySelectorAll(".drop,.xdrop").forEach((x) => { if (x !== el) x.classList.remove("drop", "xdrop"); }); if (el) el.classList.add(el.classList.contains("slist") ? "xdrop" : "drop"); }
function xEnd() { if (!ui.xdrag) return; ui.xdrag = false; xMark(null); renderDock(); }
document.addEventListener("dragover", (e) => {
  if (!xFiles(e)) return;
  e.preventDefault(); e.stopPropagation();
  if (ui.tab !== "sons" || ui.ob) { e.dataTransfer.dropEffect = "none"; return; }
  if (!ui.xdrag) { ui.xdrag = true; renderDock(); }
  const t = xTarget(e); xMark(t && t.el); e.dataTransfer.dropEffect = t ? "link" : "none";
  if (t && !/link/i.test(e.dataTransfer.effectAllowed || "all")) e.dataTransfer.dropEffect = "copy";
}, true);
document.addEventListener("dragleave", (e) => { if (ui.xdrag && !e.relatedTarget) xEnd(); }, true);
document.addEventListener("drop", async (e) => {
  if (!xFiles(e)) return;
  e.preventDefault(); e.stopPropagation();
  const t = ui.tab === "sons" && !ui.ob ? xTarget(e) : null, files = Array.from(e.dataTransfer.files || []); xEnd();
  if (!t || !files.length) return;
  const r = await window.fd.looseAdd(files), paths = (r && r.paths) || [];
  if (!paths.length) { toast("Aí não tem nenhum som que eu consiga usar (mp3, wav, ogg, m4a, flac, aif).", true); return; }
  if (t.id === "+") { ui.binNew = true; ui.binNewPaths = paths; ui.sdir = null; ui.sq = ""; ui.sfilter = false; render(true); requestAnimationFrame(() => { const i = $("binin"); if (i) i.focus(); }); return; }
  putInBin(t.id, paths);
}, true);
