// ForeverDeck - by revmpt. Mantém a conexão com o app e executa no Premiere o que ele pedir.
(function () {
  var cep = window.__adobe_cep__;
  var box = document.getElementById("b"), txt = document.getElementById("t");
  var ws = null, retry = 0;
  function status(on, msg) { box.className = "b" + (on ? " on" : ""); txt.textContent = msg; }
  function evalJsx(code, cb) { cep.evalScript(code, function (r) { cb(r); }); }
  function q(s) { return JSON.stringify(String(s)); }
  function connect() {
    try { ws = new WebSocket("ws://127.0.0.1:47860/panel"); } catch (e) { later(); return; }
    ws.onopen = function () {
      retry = 0;
      evalJsx("fd_ping()", function (r) {
        var info = {}; try { info = JSON.parse(r); } catch (e) {}
        ws.send(JSON.stringify({ hello: { premiere: info.version || "", project: info.project || "" } }));
        status(true, "ForeverDeck conectado");
      });
    };
    ws.onmessage = function (ev) {
      var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      var args = (m.args || []).map(function (a) { return typeof a === "number" ? String(a) : q(a); }).join(",");
      evalJsx(m.fn + "(" + args + ")", function (r) {
        var d = null; try { d = JSON.parse(r); } catch (e) { ws.send(JSON.stringify({ id: m.id, ok: false, error: String(r) })); return; }
        ws.send(JSON.stringify({ id: m.id, ok: true, data: d }));
      });
    };
    ws.onclose = function () { status(false, "ForeverDeck: abra o app"); later(); };
    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  }
  function later() { retry = Math.min(retry + 1, 6); setTimeout(connect, 400 * retry); }
  connect();
})();
