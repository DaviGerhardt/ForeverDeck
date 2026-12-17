// ForeverDeck - by revmpt. Dashboard: biblioteca, sons, atalhos e configurações.
let S = null;
const ui = { tab: "lib", sel: null, q: "", chip: "all", anim: true };
const $ = (id) => document.getElementById(id);
const E = FD.esc;

function toast(msg, bad) { const t = $("toast"); t.innerHTML = '<div class="' + (bad ? "bad" : "") + '">' + E(msg) + "</div>"; }
function slotOf(id) { for (const k of Object.keys(S.slots)) if (S.slots[k] === id) return k; return ""; }
function presetById(id) { return S.lib.presets.find((p) => p.id === id); }
function soundByPath(p) { return S.sounds.find((s) => s.path === p); }
const pad = (n) => String(n).padStart(2, "0");

// ---------- navegação ----------
function nav() {
  const tabs = [["lib", "Biblioteca", S.lib.presets.length], ["sons", "Sons", S.sounds.length], ["keys", "Atalhos", Object.keys(S.slots).length], ["cfg", "Configurações", ""]];
  $("nav").innerHTML = tabs.map(([id, label, n]) => '<button class="nav' + (ui.tab === id ? " on" : "") + '" data-tab="' + id + '">' + FD.svg(FD.icon[id]) + "<span>" + label + '</span><span class="n">' + n + "</span></button>").join("") +
    '<div class="quick">Busca rápida no Premiere<span><kbd>Shift</kbd>+<kbd>Espaço</kbd></span><small>Registre em Editar › Atalhos de teclado › “ForeverDeck Busca”.</small></div>';
}

// ---------- biblioteca ----------
function libRows() {
  const q = FD.norm(ui.q.trim());
  let L = S.lib.presets.slice();
  if (q) L = L.filter((p) => FD.norm(p.name).includes(q) || FD.norm(p.folder.join(" ")).includes(q));
  if (ui.chip === "fav") L = L.filter((p) => S.favorites[p.id] != null);
  if (ui.chip === "video") L = L.filter((p) => !p.audio);
  if (ui.chip === "audio") L = L.filter((p) => p.audio);
  if (ui.chip === "sfx") L = L.filter((p) => S.items[p.id] && S.items[p.id].sounds && S.items[p.id].sounds.length);
  if (ui.chip === "key") L = L.filter((p) => slotOf(p.id));
  const fav = (p) => (S.favorites[p.id] != null ? 1 : 0), use = (p) => (S.uses[p.id] ? S.uses[p.id].n : 0);
  L.sort((a, b) => fav(b) - fav(a) || use(b) - use(a) || FD.cmp(a.name, b.name));
  return L;
}
function viewLib() {
  const L = libRows();
  if (!ui.sel || !presetById(ui.sel)) ui.sel = L[0] ? L[0].id : null;
  const chips = [["all", "Todos"], ["fav", "Favoritos"], ["video", "Vídeo"], ["audio", "Áudio"], ["sfx", "Com som"], ["key", "Com atalho"]];
  const rows = L.map((p, i) => {
    const f = S.favorites[p.id] != null, sl = slotOf(p.id), it = S.items[p.id], snd = it && it.sounds && it.sounds.length;
    return '<div class="row' + (ui.anim ? " in" : "") + (ui.sel === p.id ? " on" : "") + '" style="animation-delay:' + Math.min(i, 14) * 22 + 'ms">' +
      '<button class="star' + (f ? " on" : "") + '" data-fav="' + E(p.id) + '" aria-label="' + (f ? "Tirar dos favoritos" : "Favoritar") + '">' + FD.svg(FD.icon.star, 17, 'fill="' + (f ? "currentColor" : "none") + '"') + "</button>" +
      '<button class="pick" data-sel="' + E(p.id) + '"><span class="names"><b>' + E(p.name) + "</b><small>" + E((p.folder.length ? p.folder.join(" › ") + " · " : "") + FD.fxLine(p)) + "</small></span>" +
      (snd ? '<span style="color:var(--sfx)" title="Tem som junto">' + FD.svg(FD.icon.sons, 16) + "</span>" : "") +
      '<span class="tag ' + E(FD.tagOf(p)) + '">' + E(FD.tagOf(p)) + '</span><span class="keycell">' + (sl ? "<kbd>" + pad(sl) + "</kbd>" : "") + "</span></button></div>";
  }).join("");
  const err = S.lib.error ? '<div class="empty">' + E(S.lib.error) + '<br><br><button class="btn" data-act="pickpresets">Escolher arquivo de presets</button></div>' : "";
  return '<div class="view fade"><div class="head"><div class="title"><h1>Biblioteca</h1><span class="sub">' + S.lib.presets.length + " presets lidos do Premiere" + (S.lib.version ? " " + E(S.lib.version) : "") + '</span><span class="grow"></span><button class="mini" data-act="reload">Ler de novo</button></div>' +
    '<label class="search">' + FD.svg("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5", 17) + '<input id="q" placeholder="Filtrar presets…" value="' + E(ui.q) + '" aria-label="Filtrar presets"></label>' +
    '<div class="chips">' + chips.map(([id, l]) => '<button class="chip' + (ui.chip === id ? " on" : "") + '" data-chip="' + id + '">' + l + "</button>").join("") + "</div></div>" +
    '<div class="list scroll">' + (err || rows || '<div class="empty">Nada por aqui.</div>') + "</div></div>";
}
function detail() {
  const p = presetById(ui.sel);
  if (ui.tab !== "lib" || !p) return "";
  const it = S.items[p.id] || {}, sl = slotOf(p.id), sounds = it.sounds || [];
  const fx = (p.effects.length ? p.effects : [{ name: "Sem efeitos", keyframes: 0 }]).map((e) => "<div><span>" + E(e.name) + "</span><span>" + (e.keyframes ? e.keyframes + " keyframes" : "estático") + "</span></div>").join("");
  const taken = {}; for (const k of Object.keys(S.slots)) taken[k] = presetById(S.slots[k]);
  const opts = ['<option value="">Sem atalho</option>'].concat(Array.from({ length: 20 }, (_, i) => { const n = String(i + 1), o = taken[n]; return '<option value="' + n + '"' + (sl === n ? " selected" : "") + ">ForeverDeck " + pad(n) + (o && o.id !== p.id ? " · " + E(o.name) : "") + "</option>"; })).join("");
  const snd = sounds.map((s, i) => {
    const meta = soundByPath(s.path) || {}, trim = S.prefs.trimSilence && meta.status === "trim" && !meta.noTrim ? meta.startMs : 0;
    const v = s.volumeDb != null ? s.volumeDb : S.prefs.volumeDb;
    return '<div class="snd"><div class="sndh"><button class="play" data-play="' + E(s.path) + '" data-start="' + trim + '" data-db="' + v + '" aria-label="Ouvir no volume escolhido">' + FD.svg(FD.icon.play, 13, 'fill="currentColor" stroke="none"') + "</button><b>" + E(s.path.split(/[\\/]/).pop()) + '</b><button class="x" data-unsound="' + i + '" aria-label="Remover som">' + FD.svg("M6 6l12 12M18 6L6 18", 14) + "</button></div>" +
      '<div class="wave" data-wave="' + E(s.path) + '" data-start="' + trim + '"></div>' +
      (trim ? '<span class="trim">Silêncio inicial cortado · ' + trim + " ms</span>" : meta.status === "check" ? '<span class="trim">Começo baixinho: não corta</span>' : "") +
      '<label class="vol"><span><span>Volume</span><b>' + FD.db(v) + '</b></span><input type="range" min="-30" max="6" step="0.5" value="' + v + '" data-vol="' + i + '"></label>' +
      '<div class="kv"><span>Faixa</span><span><b>A' + S.prefs.audioTrack + '</b> <span style="color:var(--muted)">· desce se ocupada</span></span></div></div>';
  }).join("");
  const tg = [["cut", "Clipe que começa na agulha", "Direita do corte: o padrão pra kill"], ["sel", "Clipe selecionado", "Qualquer clipe que você marcou"], ["mouse", "Clipe sob o mouse", "Como no método antigo, sem calibrar"]];
  const cur = it.target || S.prefs.target;
  return '<div class="dwrap fade"><div class="dh"><span style="display:flex;gap:6px"><span class="k">PRESET</span><span class="tag ' + E(FD.tagOf(p)) + '">' + E(FD.tagOf(p)) + "</span></span><h2>" + E(p.name) + '</h2><span class="sub">Presets › ' + E(p.folder.concat(p.name).join(" › ")) + '</span></div><div class="fx">' + fx + "</div>" +
    '<section class="sec"><h3>Atalho</h3><select id="slot" aria-label="Atalho">' + opts + "</select>" +
    (sl ? '<p class="hint" style="margin:0">No Premiere, em <b>Editar › Atalhos de teclado</b>, procure <b>ForeverDeck ' + pad(sl) + "</b> e coloque a tecla que quiser. Digitando num campo, a tecla continua digitando normalmente.</p>" : "") +
    '<button class="btn" data-act="test">Aplicar agora no Premiere</button></section>' +
    '<section class="sec"><h3>Som junto</h3>' + snd + '<button class="btn ghost" data-act="addsound">' + (sounds.length ? "Adicionar variação (sorteada a cada uso)" : "Anexar som") + "</button></section>" +
    '<section class="sec"><h3>Aplicar em</h3><div class="targets">' + tg.map(([id, l, h]) => '<button class="tgt' + (cur === id ? " on" : "") + '" data-target="' + id + '"><b>' + l + "</b><small>" + h + "</small></button>").join("") + "</div></section></div>";
}

// ---------- sons ----------
function viewSons() {
  const st = { trim: 0, clean: 0, check: 0, wait: 0 };
  for (const s of S.sounds) { if (s.noTrim) st.clean++; else st[s.status === "trim" ? "trim" : s.status === "check" || s.status === "error" ? "check" : s.status === "clean" ? "clean" : "wait"]++; }
  const label = (s) => (s.noTrim ? ["clean", "não corta (você escolheu)"] : s.status === "trim" ? ["trim", "corta " + s.startMs + " ms"] : s.status === "clean" ? ["clean", "sem silêncio"] : s.status === "check" ? ["check", "verificar"] : s.status === "error" ? ["error", "não abriu"] : ["wait", "analisando…"]);
  const rows = S.sounds.slice(0, 400).map((s, i) => {
    const [c, l] = label(s);
    return '<div class="srow' + (ui.anim && i < 20 ? " in" : "") + '" draggable="true" data-dragfile="' + E(s.path) + '" style="animation-delay:' + Math.min(i, 20) * 25 + 'ms">' +
      '<button class="pl" data-play="' + E(s.path) + '" data-start="' + (s.status === "trim" && !s.noTrim ? s.startMs : 0) + '" data-db="0" aria-label="Ouvir prévia">' + FD.svg(FD.icon.play, 14, 'fill="currentColor" stroke="none"') + "</button>" +
      '<span class="nm"><b>' + E(s.name) + "</b><small>" + E((s.folder.join(" › ") || "raiz") + (s.durMs ? " · " + (s.durMs / 1000).toFixed(1).replace(".", ",") + " s" : "")) + "</small></span>" +
      '<div class="wave" data-wave="' + E(s.path) + '" data-start="' + (s.status === "trim" && !s.noTrim ? s.startMs : 0) + '" data-cls="' + (s.status === "check" ? "r" : "") + '"></div>' +
      '<span class="st ' + c + '">' + l + "</span>" +
      (s.status === "trim" || s.noTrim ? '<button class="mini" data-notrim="' + E(s.path) + '">' + (s.noTrim ? "Cortar" : "Não cortar") + "</button>" : "") +
      (presetById(ui.sel) ? '<button class="mini" data-attach="' + E(s.path) + '" title="Anexar ao preset selecionado na Biblioteca">+ ' + E(presetById(ui.sel).name) + "</button>" : "") + "</div>";
  }).join("");
  const folders = S.prefs.soundFolders.map((f, i) => '<span class="folder">' + E(f) + '<button class="x" data-unfolder="' + i + '" aria-label="Tirar pasta">' + FD.svg("M6 6l12 12M18 6L6 18", 13) + "</button></span>").join("");
  return '<div class="pane fade"><div class="title"><h1>Sons</h1><span class="sub">Arraste direto para o Premiere · nada é copiado</span></div>' +
    '<div class="folders">' + folders + '<button class="btn" data-act="addfolder">' + (S.prefs.soundFolders.length ? "Adicionar pasta" : "Escolher a pasta de sons") + "</button></div>" +
    (S.sounds.length ? '<div class="cards"><span class="card"><b>' + st.trim + '</b> com silêncio cortado</span><span class="card"><b>' + st.clean + '</b> já começam no som</span><span class="card warn"><b>' + st.check + "</b> para verificar</span>" + (st.wait ? '<span class="card"><b>' + st.wait + "</b> analisando</span>" : "") + "</div>" : "") +
    '<div class="scroll" style="flex:1;min-height:0;display:flex;flex-direction:column;gap:6px">' + (rows || '<div class="empty">Escolha a pasta onde ficam seus efeitos sonoros. Subpastas entram junto.</div>') + "</div></div>";
}

// ---------- atalhos ----------
function viewKeys() {
  const rows = Array.from({ length: 20 }, (_, i) => {
    const n = String(i + 1), p = presetById(S.slots[n]);
    return '<div class="krow' + (ui.anim ? " in" : "") + '" style="animation-delay:' + i * 25 + 'ms"><kbd>' + pad(n) + "</kbd><span><b>" + (p ? E(p.name) : '<span style="color:var(--faint)">livre</span>') + "</b><small>" + (p ? E(FD.fxLine(p)) + (S.items[p.id] && S.items[p.id].sounds && S.items[p.id].sounds.length ? " + som" : "") : "Escolha um preset para ele na Biblioteca") + "</small></span>" + (p ? '<button class="mini" data-unslot="' + n + '">Liberar</button>' : "") + "</div>";
  }).join("");
  const log = (S.log || []).map((l) => '<div><b class="' + (l.ok ? "good" : "bad") + '">' + (l.ok ? "OK" : "Falhou") + "</b><span>" + E(l.msg) + "</span><small>" + (l.ms ? l.ms + " ms" : "") + "</small></div>").join("");
  return '<div class="pane scroll fade"><div class="title"><h1>Atalhos</h1><span class="sub">Ficam dentro do Premiere: digitando num campo, a tecla digita</span></div>' +
    '<p class="hint" style="margin:0">Cada preset com atalho usa um <b>ForeverDeck 01…20</b>. No Premiere, abra <b>Editar › Atalhos de teclado</b>, procure “ForeverDeck” e coloque a tecla em cada um. Também tem <b>ForeverDeck Busca</b> (sugestão: Shift + Espaço) e <b>ForeverDeck Repetir</b> (reaplica o último).</p>' +
    '<div style="display:flex;flex-direction:column;gap:6px">' + rows + "</div>" +
    "<h3>Últimas aplicações</h3>" + (log ? '<div class="log">' + log + "</div>" : '<p class="hint" style="margin:0">Nada aplicado ainda.</p>') + "</div>";
}

// ---------- configurações ----------
function tgl(key, label, hint, on) { return '<div class="opt"><span><b>' + label + "</b><small>" + hint + '</small></span><button class="tg' + (on ? " on" : "") + '" aria-label="' + label + '" aria-pressed="' + !!on + '" data-pref="' + key + '"><i></i></button></div>'; }
function sel(key, label, hint, val, options) { return '<div class="opt"><span><b>' + label + "</b><small>" + hint + '</small></span><select data-select="' + key + '" aria-label="' + label + '">' + options.map(([v, l]) => '<option value="' + v + '"' + (String(val) === String(v) ? " selected" : "") + ">" + l + "</option>").join("") + "</select></div>"; }
function viewCfg() {
  const P = S.prefs;
  const vt = [["auto", "A de cima que tiver clipe"]].concat(Array.from({ length: 8 }, (_, i) => [String(i + 1), "V" + (i + 1)]));
  const at = Array.from({ length: 8 }, (_, i) => [String(i + 1), "A" + (i + 1)]);
  const groups = [
    ["Geral", tgl("startWithWindows", "Iniciar com o Windows", "Desligado por padrão", S.startWithWindows) + tgl("startHidden", "Iniciar escondido na bandeja", "Fica só o ícone perto do relógio", P.startHidden)],
    ["Presets", '<div class="opt"><span><b>Arquivo de presets</b><small style="word-break:break-all">' + (S.lib.file ? (P.presetFile ? "Escolhido à mão · " : "Achado sozinho · ") + E(S.lib.file) : "Nenhum encontrado") + '</small></span>' +
      (S.lib.file ? '<button class="btn" data-act="showpresets">Mostrar</button>' : "") + '<button class="btn" data-act="pickpresets">Escolher</button>' +
      (P.presetFile ? '<button class="btn" data-act="autopresets">Automático</button>' : "") + "</div>" +
      '<div class="opt"><span><b>Recuperar backup</b><small>O ForeverDeck guarda as 10 últimas versões dos seus presets. A cópia vai para a Área de Trabalho; no Premiere: painel Effects › menu ≡ › Importar predefinições.</small></span><button class="btn" data-act="restore">Recuperar</button></div>'],
    ["Busca e aplicação", sel("target", "Onde aplicar por padrão", "Cada preset pode ter o seu", P.target, [["cut", "Clipe que começa na agulha"], ["sel", "Clipe selecionado"], ["mouse", "Clipe sob o mouse"]]) +
      sel("videoTrack", "Faixa de vídeo-alvo", "Usada no modo “começa na agulha”", P.videoTrack, vt) +
      sel("applyMethod", "Como aplicar no painel Effects", "Se um não funcionar no seu Premiere, teste o outro", P.applyMethod, [["dblclick", "Duplo clique no preset"], ["drag-ec", "Arrastar para o Effect Controls"]]) +
      '<div class="opt"><span><b>Posição da busca do painel Effects</b><small>A partir do canto do painel, em pixels a 100%. Só mexa se o teste pedir.</small></span><input class="num" type="number" data-sc="x" value="' + P.searchClick.x + '" aria-label="X"><input class="num" type="number" data-sc="y" value="' + P.searchClick.y + '" aria-label="Y"></div>' +
      tgl("globalPalette", "Shift + Espaço pelo Windows (teste)", "Só para testar sem registrar no Premiere: atrapalha a digitação", P.globalPalette)],
    ["Sons", sel("audioTrack", "Faixa de áudio inicial", "Se estiver ocupada, desce para a próxima", P.audioTrack, at) +
      '<div class="opt"><span><b>Volume padrão</b><small>Cada som pode ter o seu</small></span><input class="num" type="number" step="0.5" min="-30" max="6" data-num="volumeDb" value="' + P.volumeDb + '" aria-label="Volume padrão em dB"></div>' +
      tgl("trimSilence", "Cortar silêncio inicial", "Na dúvida, não corta: começos baixinhos ficam intactos", P.trimSilence)],
    ["Diagnóstico (versão de teste)", tgl("keepShots", "Guardar as capturas de cada aplicação", "Ajuda a entender um erro. Desligado, só guarda quando falha.", P.keepShots) +
      '<div class="opt"><span><b>Pasta de diagnóstico</b><small>Mande essa pasta se algo der errado</small></span><button class="btn" data-act="diag">Abrir</button></div>']
  ];
  return '<div class="pane scroll fade"><h1>Configurações</h1>' + groups.map(([t, h], i) => '<section class="group' + (ui.anim ? " in" : "") + '" style="animation-delay:' + i * 50 + 'ms"><h2>' + t + "</h2>" + h + "</section>").join("") +
    '<p class="hint">ForeverDeck ' + E(S.version) + " · by revmpt</p></div>";
}

// ---------- desenhar ----------
function render(keepFocus) {
  if (!S) return;
  const st = $("status"); st.className = "status" + (S.premiere ? " on" : "");
  $("statusText").textContent = S.premiere ? "Premiere conectado" : "Abra o painel no Premiere";
  nav();
  const v = { lib: viewLib, sons: viewSons, keys: viewKeys, cfg: viewCfg }[ui.tab]();
  const focus = keepFocus && document.activeElement && document.activeElement.id === "q";
  const caret = focus ? document.activeElement.selectionStart : 0;
  const scroller = $("main").querySelector(".scroll"), top = scroller ? scroller.scrollTop : 0;
  $("main").innerHTML = v;
  if (keepFocus) { const sc = $("main").querySelector(".scroll"); if (sc) sc.scrollTop = top; }
  document.querySelector(".body").classList.toggle("wide", ui.tab !== "lib");
  const dsc = $("detail").scrollTop; $("detail").innerHTML = detail(); $("detail").scrollTop = dsc;
  if (focus) { const q = $("q"); q.focus(); q.setSelectionRange(caret, caret); }
  drawWaves();
  ui.anim = false;
}
function drawWaves() {
  document.querySelectorAll("[data-wave]").forEach((el) => {
    const n = el.closest(".srow") ? 40 : 48;
    FD.wave(el.dataset.wave, n).then((w) => { el.innerHTML = FD.waveHtml(w, +el.dataset.start, el.dataset.cls); }).catch(() => {});
  });
}
const go = (fn) => { ui.anim = true; fn(); render(); };

// ---------- eventos ----------
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.win) return window.fd.win(d.win);
  if (d.tab) return go(() => { ui.tab = d.tab; });
  if (d.chip) return go(() => { ui.chip = d.chip; });
  if (d.sel) { ui.sel = d.sel; return render(true); }
  if (d.fav) { await window.fd.set("fav", d.fav, S.favorites[d.fav] == null); return; }
  if (d.target) { await window.fd.set("item", ui.sel, { target: d.target }); return; }
  if (d.play) return FD.preview(d.play, +d.start, +d.db);
  if (d.unsound) { const it = S.items[ui.sel] || {}; const l = (it.sounds || []).slice(); l.splice(+d.unsound, 1); await window.fd.set("item", ui.sel, { sounds: l }); return; }
  if (d.attach) { const it = S.items[ui.sel] || {}; const l = (it.sounds || []).concat([{ path: d.attach, volumeDb: S.prefs.volumeDb }]); await window.fd.set("item", ui.sel, { sounds: l }); toast("Som anexado a " + presetById(ui.sel).name); return; }
  if (d.notrim) { const s = soundByPath(d.notrim); await window.fd.set("soundMeta", d.notrim, { noTrim: !s.noTrim }); return; }
  if (d.unfolder) { const l = S.prefs.soundFolders.slice(); l.splice(+d.unfolder, 1); await window.fd.set("pref", "soundFolders", l); return; }
  if (d.unslot) { await window.fd.set("slot", S.slots[d.unslot], null); return; }
  if (d.pref) { const key = d.pref, cur = key === "startWithWindows" ? S.startWithWindows : S.prefs[key]; await window.fd.set("pref", key, !cur); toast((cur ? "Desligado: " : "Ligado: ") + b.getAttribute("aria-label")); return; }
  switch (d.act) {
    case "reload": await window.fd.reload(); toast("Presets e sons lidos de novo"); break;
    case "addsound": { const files = await window.fd.pickSounds(); if (!files.length) break; const it = S.items[ui.sel] || {}; await window.fd.set("item", ui.sel, { sounds: (it.sounds || []).concat(files.map((f) => ({ path: f, volumeDb: S.prefs.volumeDb }))) }); break; }
    case "addfolder": { const f = await window.fd.pickFolder(); if (f && S.prefs.soundFolders.indexOf(f) < 0) await window.fd.set("pref", "soundFolders", S.prefs.soundFolders.concat([f])); break; }
    case "pickpresets": { const f = await window.fd.pickPresets(); if (f) { await window.fd.set("pref", "presetFile", f); const n = await window.fd.state(); toast(n.lib.error ? n.lib.error : n.lib.presets.length + " presets lidos", !!n.lib.error); } break; }
    case "autopresets": await window.fd.set("pref", "presetFile", ""); toast("Voltou a achar os presets sozinho"); break;
    case "restore": { const r = await window.fd.restoreBackup(); if (r.ok) toast("Cópia salva na Área de Trabalho"); else if (!r.cancel) toast(r.error, true); break; }
    case "showpresets": window.fd.reveal(S.lib.file); break;
    case "test": { toast("Aplicando no Premiere…"); const r = await window.fd.run(ui.sel, {}); toast(r.ok ? r.msg : r.error, !r.ok); break; }
    case "diag": window.fd.reveal(S.log && S.log.find((l) => l.dir) ? S.log.find((l) => l.dir).dir : ""); break;
  }
});
document.addEventListener("input", async (e) => {
  const t = e.target;
  if (t.id === "q") { ui.q = t.value; render(true); return; }
  if (t.dataset.vol != null) {
    const it = S.items[ui.sel] || {}; const l = (it.sounds || []).map((s) => Object.assign({}, s)); l[+t.dataset.vol].volumeDb = parseFloat(t.value);
    t.closest(".vol").querySelector("b").textContent = FD.db(parseFloat(t.value));
    clearTimeout(t._t); t._t = setTimeout(() => window.fd.set("item", ui.sel, { sounds: l }), 200);
  }
});
document.addEventListener("change", async (e) => {
  const t = e.target;
  if (t.id === "slot") { await window.fd.set("slot", ui.sel, t.value || null); if (t.value) toast("Preset no ForeverDeck " + pad(t.value)); return; }
  if (t.dataset.select) { const v = t.value; await window.fd.set("pref", t.dataset.select, /^(audioTrack)$/.test(t.dataset.select) ? +v : v); return; }
  if (t.dataset.num) { await window.fd.set("pref", t.dataset.num, parseFloat(t.value) || 0); return; }
  if (t.dataset.sc) { const sc = Object.assign({}, S.prefs.searchClick); sc[t.dataset.sc] = parseInt(t.value, 10) || 0; await window.fd.set("pref", "searchClick", sc); }
});
document.addEventListener("dragstart", (e) => { const r = e.target.closest("[data-dragfile]"); if (r) { e.preventDefault(); window.fd.drag(r.dataset.dragfile); } });

window.fd.onState((s) => { S = s; render(true); });
window.fd.state().then((s) => { S = s; ui.anim = true; render(); });
