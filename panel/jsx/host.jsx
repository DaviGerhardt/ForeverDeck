// ForeverDeck - by revmpt
// Lado do Premiere (ExtendScript, ES3). Cada fd_* devolve um texto JSON.

var FD_BIN = "ForeverDeck SFX";
var FD_TARGET = null; // último clipe escolhido como alvo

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
function fd_clipAt(track, t, tol, startOnly) {
    for (var i = 0; i < track.clips.numItems; i++) {
        var c = track.clips[i]; var s = c.start.seconds, e = c.end.seconds;
        if (startOnly) { if (Math.abs(s - t) <= tol) return c; }
        else if (s <= t + tol && e > t + tol) return c;
    }
    return null;
}

// mode: "cut" (clipe que começa na agulha, senão o selecionado, senão o da agulha) | "sel"
// track: "auto" (a de cima que tiver clipe) ou o número da trilha; kind: "video" | "audio"
function fd_target(mode, track, kind) {
    try {
        var seq = fd_seq();
        var t = seq.getPlayerPosition().seconds, tol = fd_frameSec(seq) * 0.5;
        var tracks = kind === "audio" ? seq.audioTracks : seq.videoTracks;
        var order = [];
        if (track && track !== "auto") order.push(Number(track) - 1);
        else for (var i = tracks.numTracks - 1; i >= 0; i--) order.push(i);
        var clip = null, ti = -1, how = "";
        if (mode === "cut") {
            for (var a = 0; a < order.length && !clip; a++) { if (order[a] < tracks.numTracks) { clip = fd_clipAt(tracks[order[a]], t, tol, true); ti = order[a]; } }
            if (clip) how = "corte";
        }
        if (!clip) {
            var sel = seq.getSelection();
            for (var b = 0; b < sel.length; b++) { if (sel[b] && sel[b].mediaType === (kind === "audio" ? "Audio" : "Video")) { clip = sel[b]; how = "selecionado"; break; } }
        }
        if (!clip && mode === "cut") {
            for (var c = 0; c < order.length && !clip; c++) { if (order[c] < tracks.numTracks) { clip = fd_clipAt(tracks[order[c]], t, tol, false); ti = order[c]; } }
            if (clip) how = "agulha";
        }
        if (!clip) return fd_fail(mode === "sel" ? "Selecione um clipe na timeline." : "Não há clipe na agulha nem selecionado.");
        fd_deselectAll(seq);
        clip.setSelected(true, true);
        FD_TARGET = clip;
        var sg = fd_sig(clip);
        return fd_ok({ name: clip.name, track: (kind === "audio" ? "A" : "V") + (ti >= 0 ? ti + 1 : "?"), how: how, start: clip.start.seconds, comps: sg.comps, keys: sg.keys, sig: sg.sig });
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
function fd_comps() {
    try { if (!FD_TARGET) return fd_fail("sem alvo"); return fd_ok(fd_sig(FD_TARGET)); } catch (e) { return fd_fail(e); }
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
function fd_locked(track) { try { return !!track.isLocked(); } catch (e) { return false; } }
function fd_busy(track, a, b) {
    if (fd_locked(track)) return true; // faixa com cadeado: pula
    for (var i = 0; i < track.clips.numItems; i++) { var c = track.clips[i]; if (c.start.seconds < b - 0.0001 && c.end.seconds > a + 0.0001) return true; }
    return false;
}
function fd_addAudioTrack(seq) {
    try { app.enableQE(); var qs = qe.project.getActiveSequence(); qs.addTracks(0, 0, 1, 1, seq.audioTracks.numTracks, 0, 0, 0); return true; } catch (e) { return false; }
}
function fd_volume(clip, db) {
    var level = Math.pow(10, (Number(db) - 15) / 20);
    for (var i = 0; i < clip.components.numItems; i++) {
        var comp = clip.components[i];
        if (!comp) continue;
        if (comp.displayName === "Volume" || /Volume/i.test(comp.matchName)) {
            for (var j = 0; j < comp.properties.numItems; j++) {
                var p = comp.properties[j];
                if (p.displayName === "Level" || p.displayName === "Nível" || p.displayName === "Nivel") { p.setValue(level, true); return true; }
            }
            if (comp.properties.numItems > 1) { comp.properties[1].setValue(level, true); return true; }
        }
    }
    return false;
}
// at: segundos (ou -1 = agulha) | startMs: onde o som realmente começa | prefTrack: 1..n | db: volume
function fd_sound(path, at, startMs, durMs, prefTrack, db) {
    try {
        var seq = fd_seq();
        var item = fd_item(path); if (!item) return fd_fail("Não consegui importar o som.");
        var t = Number(at); if (!(t >= 0)) t = seq.getPlayerPosition().seconds;
        var inSec = Math.max(0, Number(startMs) / 1000 || 0);
        var len = (Number(durMs) / 1000 || 0) - inSec;
        if (!(len > 0)) { try { len = item.getOutPoint().seconds - item.getInPoint().seconds - inSec; } catch (e) { len = 1; } }
        if (!(len > 0)) len = 1;
        var tracks = seq.audioTracks, idx = Math.max(0, (Number(prefTrack) || 2) - 1);
        while (idx < tracks.numTracks && fd_busy(tracks[idx], t, t + len)) idx++;
        if (idx >= tracks.numTracks) { if (!fd_addAudioTrack(seq)) return fd_fail("Todas as faixas de áudio estão ocupadas."); tracks = seq.audioTracks; if (idx >= tracks.numTracks) return fd_fail("Todas as faixas de áudio estão ocupadas."); }
        if (inSec > 0) { try { item.setInPoint(inSec, 4); } catch (e1) {} }
        tracks[idx].overwriteClip(item, t);
        if (inSec > 0) { try { item.clearInPoint(); } catch (e2) {} }
        var clip = fd_clipAt(tracks[idx], t, 0.02, true);
        var vol = false; if (clip && db !== "" && db !== null && db !== undefined) vol = fd_volume(clip, db);
        return fd_ok({ track: "A" + (idx + 1), at: t, volume: vol });
    } catch (e) { return fd_fail(e); }
}

// ---------- efeitos instalados (valores padrão, sem macro) ----------
function fd_effect(name, kind) {
    try {
        if (!FD_TARGET) return fd_fail("Sem clipe alvo.");
        app.enableQE();
        var seq = fd_seq(); var qs = qe.project.getActiveSequence();
        var isA = kind === "audio";
        var fx = isA ? qe.project.getAudioEffectByName(name) : qe.project.getVideoEffectByName(name);
        if (!fx) return fd_fail("Efeito não encontrado: " + name);
        var tracks = isA ? seq.audioTracks : seq.videoTracks;
        for (var ti = 0; ti < tracks.numTracks; ti++) {
            var tr = tracks[ti];
            for (var ci = 0; ci < tr.clips.numItems; ci++) {
                var c = tr.clips[ci];
                if (c.nodeId === FD_TARGET.nodeId) {
                    var qt = isA ? qs.getAudioTrackAt(ti) : qs.getVideoTrackAt(ti);
                    for (var k = 0; k < qt.numItems; k++) {
                        var qi = qt.getItemAt(k);
                        if (qi && qi.type !== "Empty" && Math.abs(Number(qi.start.secs) - c.start.seconds) < 0.02) {
                            if (isA) qi.addAudioEffect(fx); else qi.addVideoEffect(fx);
                            return fd_ok({ comps: FD_TARGET.components.numItems });
                        }
                    }
                }
            }
        }
        return fd_fail("Não achei o clipe para o efeito.");
    } catch (e) { return fd_fail(e); }
}

// ---------- cortar na agulha (para "corta + aplica") ----------
function fd_cut() {
    try {
        app.enableQE(); var qs = qe.project.getActiveSequence();
        qs.razor(qs.CTI.timecode);
        return fd_ok({});
    } catch (e) { return fd_fail(e); }
}
