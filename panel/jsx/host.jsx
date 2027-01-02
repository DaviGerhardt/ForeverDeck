// ForeverDeck - by revmpt
// Lado do Premiere (ExtendScript, ES3). Cada fd_* devolve um texto JSON.

var FD_BIN = "ForeverDeck SFX";
var FD_TARGET = null; // último clipe escolhido como alvo
var FD_PICKED = []; // todos os alvos (vários clipes selecionados)
var FD_PREVSEL = null; // seleção que você tinha antes de aplicar (volta como estava no fim)

function fd_q(s) { return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\n") + '"'; }
function fd_json(o) {
    if (o === null || o === undefined) return "null";
    if (typeof o === "number") return isFinite(o) ? String(o) : "null";
    if (typeof o === "boolean") return o ? "true" : "false";
    if (typeof o === "string") return fd_q(o);
    if (o instanceof Array) { var a = []; for (var i = 0; i < o.length; i++) a.push(fd_json(o[i])); return "[" + a.join(",") + "]"; }
    var p = []; for (var k in o) if (o.hasOwnProperty(k)) p.push(fd_q(k) + ":" + fd_json(o[k]));
    return "{" + p.join(",") + "}";
}
function fd_ok(o) { o = o || {}; o.ok = true; return fd_json(o); }
function fd_fail(msg) { return fd_json({ ok: false, err: String(msg) }); }

function fd_ping() { return fd_ok({ version: app.version, project: app.project ? app.project.name : "" }); }

function fd_seq() { var s = app.project.activeSequence; if (!s) throw new Error("Abra uma sequência primeiro."); return s; }
function fd_frameSec(seq) { try { return Number(seq.getSettings().videoFrameRate.seconds) || (1 / 30); } catch (e) { return 1 / 30; } }

function fd_deselectAll(seq) {
    try { var sel = seq.getSelection(); for (var i = 0; i < sel.length; i++) { try { sel[i].setSelected(false, false); } catch (e) {} } } catch (e2) {}
}
// Os clipes de uma trilha vêm em ordem de tempo: procura pela metade (uns 9 lidos em vez de centenas).
// Se em algum ponto a ordem não bater, lê um por um, como antes.
function fd_clipAt(track, t, tol, startOnly) {
    var cs = track.clips, lo = 0, hi = cs.numItems - 1, sLo = -1e12, sHi = 1e12, k = -1, kc = null, ks = 0;
    while (lo <= hi) {
        var mid = (lo + hi) >> 1, m = cs[mid], ms = m ? m.start.seconds : NaN;
        if (!(ms >= sLo && ms <= sHi)) return fd_clipScan(track, t, tol, startOnly);
        if (ms <= t + tol) { k = mid; kc = m; ks = ms; sLo = ms; lo = mid + 1; } else { sHi = ms; hi = mid - 1; }
    }
    if (k < 0) return null;
    if (!startOnly) return kc.end.seconds > t + tol ? kc : null;
    if (Math.abs(ks - t) > tol) return null;
    while (k > 0 && Math.abs(cs[k - 1].start.seconds - t) <= tol) { k--; kc = cs[k]; }
    return kc;
}
// a mesma seleção? (mexer nela sem precisar custa tempo e pisca a tela)
function fd_sameSel(a, b) {
    var ids = {}, n = 0, i; for (i = 0; i < a.length; i++) if (a[i]) { ids["n" + a[i].nodeId] = true; n++; }
    for (i = 0; i < b.length; i++) if (b[i]) { if (!ids["n" + b[i].nodeId]) return false; n--; }
    return n === 0;
}
function fd_clipScan(track, t, tol, startOnly) {
    for (var i = 0; i < track.clips.numItems; i++) {
        var c = track.clips[i]; var s = c.start.seconds; // o fim só é lido quando pode ser este clipe (ler cada valor custa tempo em timelines grandes)
        if (startOnly) { if (Math.abs(s - t) <= tol) return c; }
        else if (s <= t + tol && c.end.seconds > t + tol) return c;
    }
    return null;
}

// Onde aplicar (modo automático), na ordem que você escolheu:
//  1) agulha num corte: o clipe que COMEÇA no corte (direita do X), o de cima se houver vários
//  2) clipe(s) SELECIONADO(s), onde estiverem (vários: todos)
//  3) nada disso: o clipe embaixo da agulha, o de cima
// No fim, a seleção volta a ser a que você tinha (fd_restoreSel), para o próximo preset não cair no clipe errado.
function fd_touches(c, t, tol) { var s = c.start.seconds, e = c.end.seconds; return Math.abs(s - t) <= tol || (s <= t + tol && e > t + tol); }
function fd_target(mode, track, kind) {
    try {
        var seq = fd_seq();
        var t = seq.getPlayerPosition().seconds, tol = fd_frameSec(seq) * 0.5;
        var isA = kind === "audio", tracks = isA ? seq.audioTracks : seq.videoTracks;
        var picked = [], how = "", ti = -1;
        var sel = seq.getSelection(), mine = [];
        FD_PREVSEL = []; for (var a0 = 0; a0 < sel.length; a0++) if (sel[a0]) FD_PREVSEL.push(sel[a0]);
        for (var b = 0; b < sel.length; b++) { var c0 = sel[b]; if (c0 && c0.mediaType === (isA ? "Audio" : "Video")) mine.push(c0); }
        // 1) corte na agulha
        for (var i = tracks.numTracks - 1; i >= 0 && !picked.length; i--) { if (fd_locked(tracks[i])) continue; var c1 = fd_clipAt(tracks[i], t, tol, true); if (c1) { picked.push(c1); ti = i; how = "corte"; } }
        // 2) selecionado(s), onde estiverem
        if (!picked.length && mine.length) { picked = mine.slice(); picked.sort(function (x, y) { return x.start.seconds - y.start.seconds; }); how = picked.length > 1 ? picked.length + " selecionados" : "selecionado"; }
        if (!picked.length) {
            for (var j = tracks.numTracks - 1; j >= 0 && !picked.length; j--) { if (fd_locked(tracks[j])) continue; var c2 = fd_clipAt(tracks[j], t, tol, false); if (c2) { picked.push(c2); ti = j; how = "agulha"; } }
        }
        if (!picked.length) return fd_fail("Não há clipe na agulha. Pare a agulha num corte ou em cima do clipe.");
        if (!fd_sameSel(sel, picked)) {
            fd_deselectAll(seq);
            for (var k = 0; k < picked.length; k++) picked[k].setSelected(true, k === picked.length - 1);
        }
        FD_TARGET = picked[0]; FD_PICKED = picked;
        if (ti < 0) { var id0 = FD_TARGET.nodeId, s0 = FD_TARGET.start.seconds; for (var x = 0; x < tracks.numTracks && ti < 0; x++) { var cx = fd_clipAt(tracks[x], s0, 0.001, true); if (cx && cx.nodeId === id0) ti = x; } }
        var sg = fd_sig(FD_TARGET);
        return fd_ok({ name: FD_TARGET.name, count: picked.length, track: (isA ? "A" : "V") + (ti >= 0 ? ti + 1 : "?"), how: how, start: FD_TARGET.start.seconds, comps: sg.comps, keys: sg.keys, sig: sg.sig });
    } catch (e) { return fd_fail(e); }
}

// "Impressão digital" do clipe: efeitos, valores e keyframes. Muda quando um preset entra,
// mesmo que ele só mexa no Movimento ou no Texto (que já existem em todo clipe).
function fd_hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) { h = ((h * 33) ^ s.charCodeAt(i)) % 2147483647; } return String(h); }
function fd_val(v) {
    if (v === null || v === undefined) return "";
    if (typeof v === "number" || typeof v === "boolean") return String(Math.round(Number(v) * 10000) / 10000);
    if (typeof v === "string") return v.length > 200 ? v.length + ":" + v.slice(0, 200) : v;
    if (v instanceof Array) { var a = []; for (var i = 0; i < v.length; i++) a.push(fd_val(v[i])); return "[" + a.join(",") + "]"; }
    return "o";
}
function fd_sig(clip) {
    var out = [], keys = 0;
    for (var i = 0; i < clip.components.numItems; i++) {
        var c = clip.components[i]; if (!c) continue;
        out.push("#" + c.matchName);
        for (var j = 0; j < c.properties.numItems; j++) {
            var p = c.properties[j], t = "";
            try { if (p.isTimeVarying()) { var k = p.getKeys(); var n = k ? k.length : 0; keys += n; t = "k" + n; if (n) t += "@" + Math.round(Number(k[0].seconds) * 1000) + "-" + Math.round(Number(k[n - 1].seconds) * 1000); } } catch (e) {}
            try { t += "=" + fd_val(p.getValue()); } catch (e2) {}
            out.push(t);
        }
    }
    return { comps: clip.components.numItems, keys: keys, sig: fd_hash(out.join("|")) };
}
// devolve a seleção que você tinha antes de aplicar
function fd_restoreSel() {
    try {
        var prev = FD_PREVSEL; FD_PREVSEL = null; if (!prev) return fd_ok({ n: -1 });
        if (fd_sameSel(fd_seq().getSelection(), prev)) return fd_ok({ n: prev.length });
        fd_deselectAll(fd_seq());
        for (var i = 0; i < prev.length; i++) { try { prev[i].setSelected(true, i === prev.length - 1); } catch (e1) {} }
        return fd_ok({ n: prev.length });
    } catch (e) { return fd_fail(e); }
}
function fd_comps() {
    try { if (!FD_TARGET) return fd_fail("sem alvo"); return fd_ok(fd_sig(FD_TARGET)); } catch (e) { return fd_fail(e); }
}

// o clipe selecionado é um texto (ou um gráfico/modelo com texto)? Só lê, não muda nada.
function fd_isText() {
    try {
        var sel = fd_seq().getSelection();
        for (var i = 0; i < sel.length; i++) {
            var c = sel[i]; if (!c || c.mediaType !== "Video") continue;
            try { if (c.isMGT && c.isMGT()) return fd_ok({ text: true }); } catch (e1) {}
            for (var j = 0; j < c.components.numItems; j++) if (c.components[j] && /ADBE (Text|Capsule|Graphic Group)\b/i.test(String(c.components[j].matchName))) return fd_ok({ text: true });
        }
        return fd_ok({ text: false });
    } catch (e) { return fd_fail(e); }
}

// vários clipes: seleciona só o i-ésimo (o Effect Controls mostra ele) e devolve a impressão digital dele
function fd_pickOne(i) {
    try {
        var c = FD_PICKED[Number(i)]; if (!c) return fd_fail("clipe " + (Number(i) + 1) + " não existe mais");
        fd_deselectAll(fd_seq()); c.setSelected(true, true); FD_TARGET = c;
        var sg = fd_sig(c);
        return fd_ok({ name: c.name, start: c.start.seconds, comps: sg.comps, keys: sg.keys, sig: sg.sig });
    } catch (e) { return fd_fail(e); }
}
// vários clipes de uma vez: impressão digital de cada alvo + soma dos efeitos de todos os OUTROS clipes de vídeo
// (para ter certeza de que o preset não caiu num clipe errado)
function fd_sigsAll() {
    try {
        var seq = fd_seq(), ids = {}, list = [], starts = [], others = 0;
        for (var i = 0; i < FD_PICKED.length; i++) { var g = fd_sig(FD_PICKED[i]); ids[FD_PICKED[i].nodeId] = true; list.push(g.comps + ":" + g.keys + ":" + g.sig); starts.push(FD_PICKED[i].start.seconds); }
        var tr = seq.videoTracks;
        for (var a = 0; a < tr.numTracks; a++) for (var b = 0; b < tr[a].clips.numItems; b++) { var c = tr[a].clips[b]; if (!ids[c.nodeId]) others += c.components.numItems; }
        return fd_ok({ list: list, starts: starts, others: others });
    } catch (e) { return fd_fail(e); }
}
// preset arrastado do ForeverDeck e solto num clipe: foto de todos os clipes antes, e depois quais mudaram.
// Selecionados: impressão digital completa (o Premiere aplica em todos eles). Os outros: só o número de efeitos (rápido).
var FD_DROP = null;
function fd_dropWalk(fn) {
    var seq = fd_seq(), groups = [seq.videoTracks, seq.audioTracks];
    for (var g = 0; g < 2; g++) for (var a = 0; a < groups[g].numTracks; a++) { var tr = groups[g][a]; for (var b = 0; b < tr.clips.numItems; b++) fn(tr.clips[b], g === 1, a); }
}
function fd_dropSig(c, full) { if (!full) return String(c.components.numItems); var g = fd_sig(c); return "s" + g.comps + ":" + g.keys + ":" + g.sig; }
function fd_drop0() {
    try {
        var all = {}, n = 0;
        fd_dropWalk(function (c) { var s = false; try { s = c.isSelected(); } catch (e) {} all[c.nodeId] = fd_dropSig(c, s); n++; });
        FD_DROP = all;
        return fd_ok({ n: n });
    } catch (e) { return fd_fail(e); }
}
function fd_drop1() {
    try {
        if (!FD_DROP) return fd_fail("sem foto de antes");
        var list = [];
        fd_dropWalk(function (c, isA, ti) {
            var old = FD_DROP[c.nodeId]; if (old == null) return;
            if (fd_dropSig(c, old.charAt(0) === "s") !== old) {
                // nomes dos efeitos do clipe (para conferir se o efeito arrastado está lá)
                var fx = null; try { fx = []; for (var k = 0; k < c.components.numItems; k++) fx.push(String(c.components[k].displayName)); } catch (e1) { fx = null; }
                // quantos efeitos o clipe tinha antes (o que entrou fica depois deles): para conferir só o que entrou agora
                var n0 = parseInt(old.charAt(0) === "s" ? old.slice(1) : old, 10);
                list.push({ name: c.name, start: c.start.seconds, audio: isA, track: (isA ? "A" : "V") + (ti + 1), fx: fx, n0: isNaN(n0) ? -1 : n0 });
            }
        });
        return fd_ok({ list: list });
    } catch (e) { return fd_fail(e); }
}
function fd_reselect() {
    try { for (var i = 0; i < FD_PICKED.length; i++) { try { FD_PICKED[i].setSelected(true, i === FD_PICKED.length - 1); } catch (e1) {} } return fd_ok({ n: FD_PICKED.length }); } catch (e) { return fd_fail(e); }
}
function fd_playhead() { try { return fd_ok({ t: fd_seq().getPlayerPosition().seconds }); } catch (e) { return fd_fail(e); } }

// ---------- sons ----------
function fd_norm(p) { return String(p).replace(/\//g, "\\").toLowerCase(); }
function fd_bin() {
    var root = app.project.rootItem;
    for (var i = 0; i < root.children.numItems; i++) { var c = root.children[i]; if (c && c.type === ProjectItemType.BIN && c.name === FD_BIN) return c; }
    return root.createBin(FD_BIN);
}
function fd_item(path) {
    var bin = fd_bin(), target = fd_norm(path);
    function find() { for (var i = 0; i < bin.children.numItems; i++) { var c = bin.children[i]; try { if (c && c.type === ProjectItemType.CLIP && fd_norm(c.getMediaPath()) === target) return c; } catch (e) {} } return null; }
    var it = find(); if (it) return it;
    app.project.importFiles([path], true, bin, false);
    return find();
}
// só deixa o arquivo do som pronto no projeto (bin ForeverDeck SFX), sem pôr na timeline
function fd_soundItem(path) { try { return fd_item(path) ? fd_ok({}) : fd_fail("Não consegui importar o som."); } catch (e) { return fd_fail(e); } }
function fd_locked(track) { try { return !!track.isLocked(); } catch (e) { return false; } }
function fd_busy(track, a, b) {
    if (fd_locked(track)) return true; // faixa com cadeado: pula
    for (var i = 0; i < track.clips.numItems; i++) { var c = track.clips[i]; if (c.start.seconds < b - 0.0001 && c.end.seconds > a + 0.0001) return true; }
    return false;
}
function fd_addAudioTrack(seq) {
    try { app.enableQE(); var qs = qe.project.getActiveSequence(); qs.addTracks(0, 0, 1, 1, seq.audioTracks.numTracks, 0, 0, 0); return true; } catch (e) { return false; }
}
function fd_levelProp(clip) {
    for (var i = 0; i < clip.components.numItems; i++) {
        var comp = clip.components[i];
        if (!comp) continue;
        if (comp.displayName === "Volume" || /Volume/i.test(comp.matchName)) {
            for (var j = 0; j < comp.properties.numItems; j++) {
                var p = comp.properties[j];
                if (p.displayName === "Level" || p.displayName === "Nível" || p.displayName === "Nivel") return p;
            }
            if (comp.properties.numItems > 1) return comp.properties[1];
        }
    }
    return null;
}
function fd_volume(clip, db) {
    var p = fd_levelProp(clip); if (!p) return false;
    p.setValue(Math.pow(10, (Number(db) - 15) / 20), true); return true;
}
// Fade in/out: keyframes no Nível do Volume do clipe (o arquivo de áudio nunca é tocado).
// Tempo dos keyframes = tempo da mídia (in point do clipe + deslocamento).
function fd_fades(clip, fiMs, foMs) {
    var fi = Number(fiMs) / 1000 || 0, fo = Number(foMs) / 1000 || 0;
    if (!(fi > 0) && !(fo > 0)) return true;
    var p = fd_levelProp(clip); if (!p) return false;
    var a = clip.inPoint.seconds, len = clip.end.seconds - clip.start.seconds, b = a + len - 0.001;
    if (fi + fo > len) { var k = len / (fi + fo); fi *= k; fo *= k; }
    var v = p.getValue();
    try { p.setTimeVarying(true); } catch (e) {}
    var key = function (t, val) { p.addKey(t); p.setValueAtKey(t, val, true); };
    if (fi > 0) { key(a, 0); key(a + fi, v); }
    if (fo > 0) { key(b - fo, v); key(b, 0); }
    return true;
}
// Faixa "só de SFX": vazia, ou só com sons que o ForeverDeck colocou (bin ForeverDeck SFX).
// Faixas com outro áudio (jogo, microfone, Discord...) nunca recebem som, nem nos buracos.
function fd_sfxIds() { var ids = {}; try { var bin = fd_bin(); for (var i = 0; i < bin.children.numItems; i++) { var c = bin.children[i]; if (c) ids[c.nodeId] = true; } } catch (e) {} return ids; }
function fd_sfxOnly(track, ids) {
    for (var i = 0; i < track.clips.numItems; i++) { var pi = null; try { pi = track.clips[i].projectItem; } catch (e) {} if (!pi || !ids[pi.nodeId]) return false; }
    return true;
}
// O som é preparado ANTES de aplicar o preset (importa, escolhe a faixa, cria faixa se precisar) e só
// depois entra na timeline num passo único. Assim, se algo der errado, o último passo do Premiere é o preset,
// e o "desfazer seguro" desfaz exatamente ele.
var FD_PREP = null;
function fd_soundPrep(path, at, startMs, durMs, prefTrack, endMs, fiMs, foMs) {
    try {
        FD_PREP = null;
        var seq = fd_seq();
        var item = fd_item(path); if (!item) return fd_fail("Não consegui importar o som.");
        var t = Number(at); if (!(t >= 0)) t = seq.getPlayerPosition().seconds;
        var inSec = Math.max(0, Number(startMs) / 1000 || 0);
        var outSec = Number(endMs) > 0 ? Number(endMs) / 1000 : 0;
        if (outSec && outSec <= inSec + 0.02) outSec = 0;
        var len = (outSec || Number(durMs) / 1000 || 0) - inSec;
        if (!(len > 0)) { try { len = item.getOutPoint().seconds - item.getInPoint().seconds - inSec; } catch (e) { len = 1; } }
        if (!(len > 0)) len = 1;
        var idx = fd_pickTrack(seq, t, len, prefTrack);
        if (idx < 0) return fd_fail("Todas as faixas de áudio estão ocupadas e não consegui criar outra.");
        // in/out marcados AGORA, antes do preset, e sem limpar depois: assim nenhum passo invisível
        // fica no topo do histórico do Premiere (o 1º Ctrl+Z desfaz o que você vê). Vale só para o
        // item do bin do ForeverDeck, que é marcado de novo a cada uso.
        var marks = fd_marks(item, inSec, outSec, Number(durMs) / 1000 || 0);
        FD_PREP = { item: item, t: t, inSec: inSec, outSec: outSec, len: len, idx: idx, pref: prefTrack, fi: fiMs, fo: foMs, marks: marks };
        return fd_ok({ track: "A" + (idx + 1), at: t, marks: marks });
    } catch (e) { return fd_fail(e); }
}
// Faixa automática: olha SÓ o momento do som. Acha o vídeo na agulha e as faixas do áudio dele
// (A1-A3 de uma gravação, por exemplo); o som entra na primeira faixa livre logo abaixo delas.
// Música ou SFX em outros pontos da sequência não empurram o som para baixo.
function fd_videoAudioLast(seq, t, len) {
    var tol = fd_frameSec(seq) * 0.5, vids = {}, i, j, c, pi;
    for (i = 0; i < seq.videoTracks.numTracks; i++) {
        var vt = seq.videoTracks[i];
        for (j = 0; j < vt.clips.numItems; j++) { c = vt.clips[j]; if (!fd_touches(c, t, tol)) continue; pi = null; try { pi = c.projectItem; } catch (e) {} if (pi) vids[pi.nodeId] = true; }
    }
    var last = -1, ids = null, lastOther = -1;
    for (i = 0; i < seq.audioTracks.numTracks; i++) {
        var at = seq.audioTracks[i];
        for (j = 0; j < at.clips.numItems; j++) {
            c = at.clips[j];
            if (!(c.start.seconds < t + len - 0.0001 && c.end.seconds > t + 0.0001) && !fd_touches(c, t, tol)) continue;
            pi = null; try { pi = c.projectItem; } catch (e2) {}
            if (pi && vids[pi.nodeId]) { last = i; break; }
            if (!ids) ids = fd_sfxIds();
            if (!pi || !ids[pi.nodeId]) lastOther = i;
        }
    }
    if (last >= 0) return last;
    return lastOther; // vídeo sem áudio (ou sem vídeo): abaixo do último áudio que não é SFX naquele momento
}
function fd_pickTrack(seq, t, len, prefTrack) {
    var tracks = seq.audioTracks, idx = -1, i;
    if (prefTrack === "auto" || !(Number(prefTrack) > 0)) {
        var last = fd_videoAudioLast(seq, t, len);
        for (i = last + 1; i < tracks.numTracks && idx < 0; i++) if (!fd_busy(tracks[i], t, t + len)) idx = i;
    } else {
        for (i = Number(prefTrack) - 1; i < tracks.numTracks && idx < 0; i++) if (!fd_busy(tracks[i], t, t + len)) idx = i;
    }
    if (idx < 0) {
        var before = tracks.numTracks;
        if (!fd_addAudioTrack(seq)) return -1;
        if (seq.audioTracks.numTracks <= before) return -1;
        idx = seq.audioTracks.numTracks - 1;
    }
    return idx;
}
function fd_marks(item, inSec, outSec, dur) {
    // devolve quantos passos isso deixou no histórico do Premiere (para o "um Ctrl+Z desfaz tudo")
    var cur = -1, curOut = -1, n = 0, tol = 0.021; // meio frame: o Premiere arredonda o ponto marcado
    try { cur = item.getInPoint().seconds; } catch (e) {}
    try { curOut = item.getOutPoint().seconds; } catch (e2) {}
    if (inSec > 0) { if (Math.abs(cur - inSec) > tol) try { item.setInPoint(inSec, 4); n++; } catch (e3) {} }
    else if (cur > tol) { try { item.clearInPoint(); n++; } catch (e4) {} }
    if (outSec > 0) { if (Math.abs(curOut - outSec) > tol) try { item.setOutPoint(outSec, 4); n++; } catch (e5) {} }
    else if (dur > 0 && curOut > 0 && curOut < dur - 0.01) { try { item.clearOutPoint(); n++; } catch (e6) {} }
    return n;
}
function fd_soundPut(db) {
    try {
        var P = FD_PREP; FD_PREP = null;
        if (!P) return fd_fail("Som não preparado.");
        var seq = fd_seq(), tracks = seq.audioTracks;
        if (P.idx >= tracks.numTracks || fd_busy(tracks[P.idx], P.t, P.t + P.len)) return fd_fail("A faixa do som ficou ocupada.");
        tracks[P.idx].overwriteClip(P.item, P.t);
        var clip = fd_clipAt(tracks[P.idx], P.t, 0.02, true);
        if (!clip) return fd_fail("O som não entrou na timeline.");
        var vol = false; if (db !== "" && db !== null && db !== undefined) vol = fd_volume(clip, db);
        var fades = false; try { fades = fd_fades(clip, P.fi, P.fo); } catch (e5) {}
        // passos no histórico: in/out + o som (o volume não vira passo); com fade não dá para saber ao certo
        var steps = (Number(P.fi) > 0 || Number(P.fo) > 0) ? -1 : (P.marks || 0) + 1;
        return fd_ok({ track: "A" + (P.idx + 1), at: P.t, volume: vol, fades: fades, steps: steps });
    } catch (e) { return fd_fail(e); }
}
// ---------- vários sons de uma vez (preset com som em vários clipes) ----------
// A sequência é lida UMA vez (início e fim de cada clipe); a faixa de cada som sai dessa leitura, com a mesma
// regra do som sozinho (logo abaixo do áudio do vídeo naquele ponto, faixa livre, sem cadeado). Cada som posto
// entra na leitura, para o próximo não cair em cima dele. Antes, cada som lia a sequência inteira de novo.
function fd_snap(seq) {
    function rd(tracks) {
        var out = [];
        for (var i = 0; i < tracks.numTracks; i++) {
            var tr = tracks[i], L = [];
            for (var j = 0; j < tr.clips.numItems; j++) { var c = tr.clips[j]; L.push({ s: c.start.seconds, e: c.end.seconds, c: c }); }
            out.push({ L: L, lock: fd_locked(tr) });
        }
        return out;
    }
    return { tol: fd_frameSec(seq) * 0.5, v: rd(seq.videoTracks), a: rd(seq.audioTracks), ids: null };
}
function fd_snapTouch(x, t, tol) { return Math.abs(x.s - t) <= tol || (x.s <= t + tol && x.e > t + tol); }
function fd_snapBusy(T, a, b) { if (T.lock) return true; for (var i = 0; i < T.L.length; i++) if (T.L[i].s < b - 0.0001 && T.L[i].e > a + 0.0001) return true; return false; }
function fd_snapPi(x) { if (x.pi === undefined) { x.pi = null; try { x.pi = x.c ? x.c.projectItem : null; } catch (e) {} } return x.pi; }
function fd_snapLast(S, t, len) {
    var vids = {}, i, j, x, pi;
    for (i = 0; i < S.v.length; i++) for (j = 0; j < S.v[i].L.length; j++) { x = S.v[i].L[j]; if (!fd_snapTouch(x, t, S.tol)) continue; pi = fd_snapPi(x); if (pi) vids[pi.nodeId] = true; }
    var last = -1, lastOther = -1;
    for (i = 0; i < S.a.length; i++) {
        for (j = 0; j < S.a[i].L.length; j++) {
            x = S.a[i].L[j];
            if (!(x.s < t + len - 0.0001 && x.e > t + 0.0001) && !fd_snapTouch(x, t, S.tol)) continue;
            if (x.sfx) continue; // som posto agora pelo ForeverDeck
            pi = fd_snapPi(x);
            if (pi && vids[pi.nodeId]) { last = i; break; }
            if (!S.ids) S.ids = fd_sfxIds();
            if (!pi || !S.ids[pi.nodeId]) lastOther = i;
        }
        if (last >= 0) break;
    }
    return last >= 0 ? last : lastOther;
}
function fd_snapPick(seq, S, t, len, prefTrack) {
    var idx = -1, i, from = (prefTrack === "auto" || !(Number(prefTrack) > 0)) ? fd_snapLast(S, t, len) + 1 : Number(prefTrack) - 1;
    for (i = Math.max(0, from); i < S.a.length && idx < 0; i++) if (!fd_snapBusy(S.a[i], t, t + len)) idx = i;
    if (idx < 0) {
        var before = seq.audioTracks.numTracks;
        if (!fd_addAudioTrack(seq) || seq.audioTracks.numTracks <= before) return -1;
        idx = seq.audioTracks.numTracks - 1;
        while (S.a.length <= idx) S.a.push({ L: [], lock: false });
    }
    return idx;
}
// list: [{ path, at, start, dur, end, fi, fo, db, track }] (ms, como no fd_sound). Devolve um resultado por som.
function fd_soundMany(listJson) {
    try {
        var list = eval("(" + listJson + ")"), seq = fd_seq(), T0 = new Date().getTime(), ms = { leitura: 0, itens: 0, faixa: 0, por: 0, volume: 0 };
        var S = fd_snap(seq); ms.leitura = new Date().getTime() - T0;
        var items = {}, out = [], steps = 0;
        for (var k = 0; k < list.length; k++) {
            var o = list[k], r = { ok: false };
            try {
                var t1 = new Date().getTime();
                var item = items[o.path] || (items[o.path] = fd_item(o.path)); if (!item) throw new Error("Não consegui importar o som.");
                var inSec = Math.max(0, Number(o.start) / 1000 || 0), outSec = Number(o.end) > 0 ? Number(o.end) / 1000 : 0;
                if (outSec && outSec <= inSec + 0.02) outSec = 0;
                var len = (outSec || Number(o.dur) / 1000 || 0) - inSec;
                if (!(len > 0)) { try { len = item.getOutPoint().seconds - item.getInPoint().seconds - inSec; } catch (e1) { len = 1; } }
                if (!(len > 0)) len = 1;
                var marks = fd_marks(item, inSec, outSec, Number(o.dur) / 1000 || 0);
                var t2 = new Date().getTime(); ms.itens += t2 - t1;
                var t = Number(o.at), idx = fd_snapPick(seq, S, t, len, String(o.track));
                if (idx < 0) throw new Error("Todas as faixas de áudio estão ocupadas e não consegui criar outra.");
                var t3 = new Date().getTime(); ms.faixa += t3 - t2;
                var track = seq.audioTracks[idx];
                track.overwriteClip(item, t);
                var clip = fd_clipAt(track, t, 0.02, true);
                var t4 = new Date().getTime(); ms.por += t4 - t3;
                if (!clip) throw new Error("O som não entrou na timeline.");
                S.a[idx].L.push({ s: t, e: t + len, c: null, sfx: true });
                if (o.db !== "" && o.db !== null && o.db !== undefined) fd_volume(clip, o.db);
                var fades = Number(o.fi) > 0 || Number(o.fo) > 0; if (fades) { try { fd_fades(clip, o.fi, o.fo); } catch (e5) {} }
                ms.volume += new Date().getTime() - t4;
                var st = fades ? -1 : marks + 1;
                steps = steps < 0 || st < 0 ? -1 : steps + st;
                r = { ok: true, track: "A" + (idx + 1), at: t, steps: st };
            } catch (e2) { r = { ok: false, err: String(e2.message || e2) }; }
            out.push(r);
        }
        ms.total = new Date().getTime() - T0;
        return fd_ok({ list: out, steps: steps, ms: ms });
    } catch (e) { return fd_fail(e); }
}
// som sozinho (pela busca ou pela aba Sons)
function fd_sound(path, at, startMs, durMs, prefTrack, db, endMs, fiMs, foMs) {
    var r = fd_soundPrep(path, at, startMs, durMs, prefTrack, endMs, fiMs, foMs);
    if (r.indexOf('"ok":false') >= 0) return r;
    return fd_soundPut(db);
}

// ---------- som arrastado da aba Sons ----------
// Antes do arrasto o app anota quais clipes desse arquivo já estão na sequência; depois de soltar,
// só o(s) clipe(s) novo(s) recebem o volume do som. Clipes que já estavam lá nunca são tocados.
function fd_clipsOf(path) {
    try {
        var seq = fd_seq(), target = fd_norm(path), out = [];
        for (var t = 0; t < seq.audioTracks.numTracks; t++) {
            var tr = seq.audioTracks[t];
            for (var i = 0; i < tr.clips.numItems; i++) { var c = tr.clips[i], pi = null; try { pi = c.projectItem; } catch (e) {} try { if (pi && fd_norm(pi.getMediaPath()) === target) out.push(String(c.nodeId)); } catch (e2) {} }
        }
        var its = []; fd_walkItems(app.project.rootItem, target, its, 0);
        var iid = []; for (var k = 0; k < its.length; k++) iid.push(String(its[k].c.nodeId));
        return fd_ok({ ids: out.join(","), items: iid.join(",") });
    } catch (e) { return fd_fail(e); }
}
// itens do projeto com esse arquivo (com a bin onde estão), em todas as bins
function fd_walkItems(bin, target, out, depth) {
    if (depth > 14 || !bin || !bin.children) return;
    for (var i = 0; i < bin.children.numItems; i++) {
        var c = bin.children[i]; if (!c) continue;
        try {
            if (c.type === ProjectItemType.BIN) fd_walkItems(c, target, out, depth + 1);
            else if (c.type === ProjectItemType.CLIP && fd_norm(c.getMediaPath()) === target) out.push({ c: c, p: bin });
        } catch (e) {}
    }
}
// som arrastado: o item NOVO que o Premiere criou vai para a bin ForeverDeck SFX (como no "Inserir na agulha").
// Itens que já estavam no projeto antes do arrasto nunca saem do lugar. Nada é apagado.
function fd_binNew(path, before) {
    try {
        var target = fd_norm(path), old = {}, its = [], i;
        var list = String(before || "").split(","); for (i = 0; i < list.length; i++) if (list[i]) old[list[i]] = true;
        fd_walkItems(app.project.rootItem, target, its, 0);
        var fresh = []; for (i = 0; i < its.length; i++) if (!old[String(its[i].c.nodeId)]) fresh.push(its[i]);
        if (!fresh.length) return fd_ok({ n: 0 });
        if (fresh.length > 3) return fd_fail("itens novos demais: não mexi em nada");
        var bin = fd_bin(), n = 0, mv = 0;
        for (i = 0; i < fresh.length; i++) {
            if (fresh[i].p && fresh[i].p.nodeId === bin.nodeId) { n++; continue; }
            try { fresh[i].c.moveBin(bin); n++; mv++; } catch (e2) {}
        }
        return fd_ok({ n: n, found: fresh.length, moved: mv });
    } catch (e) { return fd_fail(e); }
}
function fd_tm(sec) { var t = new Time(); t.seconds = sec; return t; }
// Corte do som arrastado, pelo mesmo caminho que já funciona no som junto do preset: marca o início e o fim no item
// da bin ForeverDeck SFX e troca o clipe que acabou de cair (inteiro) pelo cortado, no mesmo ponto e na mesma faixa.
// Só mexe nesse clipe novo; o cortado é menor que o inteiro, então nunca encosta nos vizinhos.
// Devolve o clipe novo (ou null) e quantos passos isso deixou no histórico.
function fd_swapCut(c, trIdx, path, inMs, outMs) {
    var seq = fd_seq(), track = seq.audioTracks[trIdx], s0 = c.start.seconds, e0 = c.end.seconds, full = e0 - s0;
    var inSec = Math.max(0, Number(inMs) / 1000 || 0), outSec = Number(outMs) > 0 ? Number(outMs) / 1000 : 0;
    if (outSec && outSec <= inSec + 0.02) outSec = 0;
    var len = (outSec || full) - inSec;
    if (!(len > 0.02) || len > full + 0.004) return { c: null, steps: 0 };
    var item = fd_item(path); if (!item) return { c: null, steps: 0 };
    var marks = fd_marks(item, inSec, outSec, full);
    c.remove(false, false);
    track.overwriteClip(item, s0);
    var nc = fd_clipAt(track, s0, 0.02, true);
    if (nc && Math.abs((nc.end.seconds - nc.start.seconds) - len) < 0.05) return { c: nc, steps: marks + 2 };
    // não saiu como esperado: devolve o som inteiro no mesmo lugar
    try { if (nc) nc.remove(false, false); fd_marks(item, 0, 0, full); track.overwriteClip(item, s0); } catch (e) {}
    return { c: null, steps: -1, back: fd_clipAt(track, s0, 0.02, true) };
}
function fd_fixNew(path, before, db, inMs, outMs, fiMs, foMs) {
    try {
        var seq = fd_seq(), target = fd_norm(path), old = {}, fresh = [], i, t;
        var list = String(before || "").split(","); for (i = 0; i < list.length; i++) if (list[i]) old[list[i]] = true;
        for (t = 0; t < seq.audioTracks.numTracks; t++) {
            var tr = seq.audioTracks[t];
            for (i = 0; i < tr.clips.numItems; i++) { var c = tr.clips[i], pi = null; try { pi = c.projectItem; } catch (e) {} try { if (pi && fd_norm(pi.getMediaPath()) === target && !old[String(c.nodeId)]) fresh.push({ c: c, t: t }); } catch (e2) {} }
        }
        if (!fresh.length) return fd_ok({ n: 0 });
        if (fresh.length > 3) return fd_fail("clipes novos demais: não mexi em nada");
        var n = 0, cut = 0, where = "", steps = 0;
        for (i = 0; i < fresh.length; i++) {
            var ok = false;
            if (Number(inMs) > 0 || Number(outMs) > 0) {
                var sw = fd_swapCut(fresh[i].c, fresh[i].t, path, inMs, outMs);
                if (sw.c) { fresh[i].c = sw.c; cut++; ok = true; } else if (sw.back) fresh[i].c = sw.back;
                steps = steps < 0 || sw.steps < 0 ? -1 : steps + sw.steps;
            }
            if (db !== "" && db !== null && db !== undefined && fd_volume(fresh[i].c, db)) ok = true;
            if (Number(fiMs) > 0 || Number(foMs) > 0) { try { if (fd_fades(fresh[i].c, fiMs, foMs)) ok = true; } catch (e3) {} }
            if (ok) { n++; where = "A" + (fresh[i].t + 1); }
        }
        return fd_ok({ n: n || fresh.length, track: where || ("A" + (fresh[0].t + 1)), trimmed: cut > 0, steps: (Number(fiMs) > 0 || Number(foMs) > 0) ? -1 : steps, many: fresh.length });
    } catch (e) { return fd_fail(e); }
}
function fd_levelNew(path, before, db) {
    try {
        var seq = fd_seq(), target = fd_norm(path), old = {}, fresh = [], i, t;
        var list = String(before || "").split(","); for (i = 0; i < list.length; i++) if (list[i]) old[list[i]] = true;
        for (t = 0; t < seq.audioTracks.numTracks; t++) {
            var tr = seq.audioTracks[t];
            for (i = 0; i < tr.clips.numItems; i++) { var c = tr.clips[i], pi = null; try { pi = c.projectItem; } catch (e) {} try { if (pi && fd_norm(pi.getMediaPath()) === target && !old[String(c.nodeId)]) fresh.push({ c: c, t: t }); } catch (e2) {} }
        }
        if (!fresh.length) return fd_ok({ n: 0 });
        if (fresh.length > 3) return fd_fail("clipes novos demais: não mexi em nada");
        var n = 0, where = "";
        for (i = 0; i < fresh.length; i++) if (fd_volume(fresh[i].c, db)) { n++; where = "A" + (fresh[i].t + 1); }
        return fd_ok({ n: n, track: where });
    } catch (e) { return fd_fail(e); }
}

// ---------- efeitos e transições instalados ----------
function fd_list(fn) { var out = []; try { var l = fn(); if (l) for (var i = 0; i < l.length; i++) if (l[i]) out.push(String(l[i])); } catch (e) {} return out; }
function fd_fxList() {
    try {
        app.enableQE();
        return fd_ok({
            videoEffects: fd_list(function () { return qe.project.getVideoEffectList(); }),
            audioEffects: fd_list(function () { return qe.project.getAudioEffectList(); }),
            videoTransitions: fd_list(function () { return qe.project.getVideoTransitionList(); }),
            audioTransitions: fd_list(function () { return qe.project.getAudioTransitionList(); })
        });
    } catch (e) { return fd_fail(e); }
}
// o item do QE (outra "visão" do Premiere) que corresponde ao clipe
function fd_qeItem(clip, isA) {
    var seq = fd_seq(), qs = qe.project.getActiveSequence(), tracks = isA ? seq.audioTracks : seq.videoTracks;
    for (var ti = 0; ti < tracks.numTracks; ti++) {
        var tr = tracks[ti];
        for (var ci = 0; ci < tr.clips.numItems; ci++) {
            if (tr.clips[ci].nodeId !== clip.nodeId) continue;
            var qt = isA ? qs.getAudioTrackAt(ti) : qs.getVideoTrackAt(ti);
            for (var k = 0; k < qt.numItems; k++) {
                var qi = qt.getItemAt(k);
                if (qi && qi.type !== "Empty" && Math.abs(Number(qi.start.secs) - clip.start.seconds) < 0.02) return { qi: qi, track: tr };
            }
        }
    }
    return null;
}
function fd_effect(name, kind) {
    try {
        if (!FD_TARGET) return fd_fail("Sem clipe alvo.");
        app.enableQE();
        var isA = kind === "audio";
        var fx = isA ? qe.project.getAudioEffectByName(name) : qe.project.getVideoEffectByName(name);
        if (!fx) return fd_fail("Efeito não encontrado: " + name);
        var list = FD_PICKED.length ? FD_PICKED : [FD_TARGET], n = 0;
        for (var i = 0; i < list.length; i++) {
            var c = list[i], m = fd_qeItem(c, isA); if (!m) continue;
            var before = c.components.numItems;
            if (isA) m.qi.addAudioEffect(fx); else m.qi.addVideoEffect(fx);
            if (c.components.numItems > before) n++;
        }
        if (!n) return fd_fail("O Premiere não aplicou o efeito " + name + ".");
        return fd_ok({ n: n, of: list.length });
    } catch (e) { return fd_fail(e); }
}
// Transição no corte da agulha: no começo do clipe que começa ali (fica centralizada no corte)
function fd_transition(name, kind, frames) {
    try {
        app.enableQE();
        var seq = fd_seq(), isA = kind === "audio";
        var tr = isA ? qe.project.getAudioTransitionByName(name) : qe.project.getVideoTransitionByName(name);
        if (!tr) return fd_fail("Transição não encontrada: " + name);
        var t = seq.getPlayerPosition().seconds, tol = fd_frameSec(seq) * 0.5;
        var tracks = isA ? seq.audioTracks : seq.videoTracks, jobs = [], how = "", i, j;
        var sel = seq.getSelection(), mine = [], selId = {};
        for (i = 0; i < sel.length; i++) { var c0 = sel[i]; if (c0 && c0.mediaType === (isA ? "Audio" : "Video")) { mine.push(c0); selId[c0.nodeId] = true; } }
        var trackOf = function (c) { for (var a = 0; a < tracks.numTracks; a++) for (var b = 0; b < tracks[a].clips.numItems; b++) if (tracks[a].clips[b].nodeId === c.nodeId) return tracks[a]; return null; };
        var near = function (track, at, wantEnd) { for (var k = 0; k < track.clips.numItems; k++) { var x = track.clips[k]; if (Math.abs((wantEnd ? x.end.seconds : x.start.seconds) - at) <= tol) return x; } return null; };
        if (mine.length > 1) {
            // vários selecionados: só nos cortes ENTRE os selecionados (2 clipes = 1 transição no meio deles)
            how = mine.length + " selecionados";
            var left = [];
            for (i = 0; i < mine.length; i++) {
                var c = mine[i], track = trackOf(c); if (!track || fd_locked(track)) continue;
                var pv = near(track, c.start.seconds, true);
                if (pv && selId[pv.nodeId]) jobs.push({ c: c, s: true });
                else if (pv) left.push({ c: c, s: true });
            }
            if (!jobs.length) jobs = left; // selecionados sem encostar um no outro: no corte da esquerda de cada um
            if (!jobs.length) for (i = 0; i < mine.length; i++) jobs.push({ c: mine[i], s: true }); // sem vizinhos: no começo de cada um
        } else {
            if (mine.length === 1) { var c1 = mine[0]; if (Math.abs(c1.start.seconds - t) <= tol) jobs.push({ c: c1, s: true }); else if (Math.abs(c1.end.seconds - t) <= tol) jobs.push({ c: c1, s: false }); }
            for (j = tracks.numTracks - 1; j >= 0 && !jobs.length; j--) { if (fd_locked(tracks[j])) continue; var c2 = fd_clipAt(tracks[j], t, tol, true); if (c2) jobs.push({ c: c2, s: true }); }
        }
        if (!jobs.length) return fd_fail("Pare a agulha num corte (ou selecione os clipes) para pôr a transição.");
        var fps = Math.round(1 / fd_frameSec(seq)), dur = "00:00:01:00", fr = Math.round(Number(frames) || 0);
        var p2 = function (n) { return (n < 10 ? "0" : "") + n; };
        if (fr > 0 && fps > 0) dur = "00:00:" + p2(Math.floor(fr / fps)) + ":" + p2(fr % fps); // duração escolhida, em frames
        var done = 0, exact = true, first = "";
        for (i = 0; i < jobs.length; i++) {
            var m = fd_qeItem(jobs[i].c, isA); if (!m) continue;
            var count = function () { try { return m.track.transitions.numItems; } catch (e) { return -1; } };
            var before = count(), s0 = jobs[i].s;
            var tries = [
                function () { m.qi.addTransition(tr, s0, dur, "00:00:00:00", 0.5, false, true); },
                function () { m.qi.addTransition(tr, s0, dur); },
                function () { m.qi.addTransition(tr, s0); }
            ];
            for (var k = 0; k < tries.length; k++) {
                try { tries[k](); } catch (e1) { continue; }
                if (before < 0 || count() > before) { done++; if (k > 0) exact = false; if (!first) first = jobs[i].c.name; break; }
            }
        }
        if (!done) return fd_fail("O Premiere não aplicou a transição " + name + " (o clipe precisa de sobra de mídia no corte?).");
        return fd_ok({ clip: first, n: done, of: jobs.length, how: how, fps: fps, frames: fr, exact: exact });
    } catch (e) { return fd_fail(e); }
}

// transição arrastada do ForeverDeck e solta num corte: foto das transições antes, e quais entraram depois
var FD_TRS = null;
function fd_trWalk(fn) {
    var seq = fd_seq(), groups = [seq.videoTracks, seq.audioTracks], can = false;
    for (var g = 0; g < 2; g++) for (var a = 0; a < groups[g].numTracks; a++) {
        var L = null; try { L = groups[g][a].transitions; } catch (e) {}
        if (!L) continue; can = true;
        for (var b = 0; b < L.numItems; b++) fn(L[b], g === 1, a);
    }
    return can;
}
function fd_trKey(t, isA, a) { return (isA ? "A" : "V") + a + "|" + t.name + "|" + Math.round(t.start.seconds * 1000) + "|" + Math.round(t.end.seconds * 1000); }
function fd_tr0() {
    try {
        var all = {}, n = 0;
        var can = fd_trWalk(function (t, isA, a) { all[fd_trKey(t, isA, a)] = true; n++; });
        FD_TRS = all;
        return fd_ok({ n: n, can: can });
    } catch (e) { return fd_fail(e); }
}
function fd_tr1() {
    try {
        if (!FD_TRS) return fd_fail("sem foto de antes");
        var list = [];
        fd_trWalk(function (t, isA, a) { if (!FD_TRS[fd_trKey(t, isA, a)]) list.push({ name: t.name, start: t.start.seconds, end: t.end.seconds, audio: isA, track: a }); });
        return fd_ok({ list: list, fps: Math.round(1 / fd_frameSec(fd_seq())) });
    } catch (e) { return fd_fail(e); }
}
// duração escolhida (em frames) na transição que acabou de entrar, mantendo o meio dela no mesmo lugar
function fd_trFrames(isA, track, start, end, frames) {
    try {
        var seq = fd_seq(), tr = (isA === true || isA === "true" ? seq.audioTracks : seq.videoTracks)[Number(track)], fs = fd_frameSec(seq), t = null;
        for (var b = 0; b < tr.transitions.numItems; b++) { var x = tr.transitions[b]; if (Math.abs(x.start.seconds - Number(start)) < fs / 2 && Math.abs(x.end.seconds - Number(end)) < fs / 2) { t = x; break; } }
        if (!t) return fd_fail("transição não achada");
        var want = Number(frames) * fs, mid = (t.start.seconds + t.end.seconds) / 2;
        var a = new Time(); a.seconds = mid - want / 2; var z = new Time(); z.seconds = mid + want / 2;
        try { t.start = a; t.end = z; } catch (e1) {}
        var got = t.end.seconds - t.start.seconds;
        return fd_ok({ exact: Math.abs(got - want) < fs / 2 });
    } catch (e) { return fd_fail(e); }
}

// ---------- importar uma pasta de sons, com as subpastas viram bins ----------
// bins: ["Pasta", "Sub", ...] | files: caminhos (texto JSON gerado pelo app)
function fd_binPath(names) {
    var bin = fd_bin();
    for (var i = 0; i < names.length; i++) {
        var found = null;
        for (var j = 0; j < bin.children.numItems; j++) { var c = bin.children[j]; if (c && c.type === ProjectItemType.BIN && c.name === names[i]) { found = c; break; } }
        bin = found || bin.createBin(names[i]);
    }
    return bin;
}
function fd_importGroup(binsJson, filesJson) {
    try {
        var names = eval("(" + binsJson + ")"), files = eval("(" + filesJson + ")");
        var bin = fd_binPath(names), have = {};
        for (var i = 0; i < bin.children.numItems; i++) { try { var c = bin.children[i]; if (c && c.type === ProjectItemType.CLIP) have[fd_norm(c.getMediaPath())] = true; } catch (e) {} }
        var todo = [];
        for (var k = 0; k < files.length; k++) if (!have[fd_norm(files[k])]) todo.push(files[k]);
        if (todo.length) app.project.importFiles(todo, true, bin, false);
        return fd_ok({ imported: todo.length, skipped: files.length - todo.length });
    } catch (e) { return fd_fail(e); }
}
