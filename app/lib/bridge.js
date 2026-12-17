"use strict";
// Ponte com o painel do Premiere: um servidor só em 127.0.0.1.
//  - WebSocket /panel: o painel principal fica conectado e executa os comandos do app (ExtendScript).
//  - POST /slot/<n>: antigo (atalhos-ponte do painel). As teclas agora ficam no próprio app; fica só por compatibilidade.
const http = require("http");
const crypto = require("crypto");
const { EventEmitter } = require("events");

const PORT = 47860;

function frame(text) {
  const p = Buffer.from(text, "utf8");
  let h;
  if (p.length < 126) h = Buffer.from([0x81, p.length]);
  else if (p.length < 65536) { h = Buffer.alloc(4); h[0] = 0x81; h[1] = 126; h.writeUInt16BE(p.length, 2); }
  else { h = Buffer.alloc(10); h[0] = 0x81; h[1] = 127; h.writeBigUInt64BE(BigInt(p.length), 2); }
  return Buffer.concat([h, p]);
}

// Só o Premiere fala com o app: sites abertos no navegador chegam com Origin http(s) e são recusados,
// e o endereço tem que ser este PC (protege contra sites que se passam por "localhost").
function trusted(req) {
  const host = String(req.headers.host || "").toLowerCase();
  if (host && host !== "127.0.0.1:" + PORT && host !== "localhost:" + PORT) return false;
  const origin = String(req.headers.origin || "").toLowerCase();
  if (/^(https?|wss?):/.test(origin) && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return false;
  return true;
}

class Bridge extends EventEmitter {
  constructor() {
    super();
    this.sock = null; this.seq = 0; this.wait = new Map(); this.info = null;
  }
  get connected() { return !!this.sock; }
  start() {
    this.server = http.createServer((req, res) => {
      if (!trusted(req)) { res.statusCode = 403; res.end(); return; }
      const m = req.url.match(/^\/slot\/([a-z0-9]+)/i);
      if (m) { this.emit("slot", m[1].toLowerCase(), Date.now()); res.end("ok"); return; }
      if (req.url === "/ping") { res.end("foreverdeck"); return; }
      res.statusCode = 404; res.end();
    });
    this.server.on("upgrade", (req, socket) => this.upgrade(req, socket));
    this.server.on("error", (e) => this.emit("error", e));
    this.server.listen(PORT, "127.0.0.1");
  }
  upgrade(req, socket) {
    if (!trusted(req)) { socket.destroy(); return; }
    const key = req.headers["sec-websocket-key"];
    if (!key || !/^\/panel/.test(req.url)) { socket.destroy(); return; }
    const accept = crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
    socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
    socket.setNoDelay(true);
    if (this.sock) try { this.sock.destroy(); } catch (e) {}
    this.sock = socket;
    let buf = Buffer.alloc(0);
    socket.on("data", (d) => {
      buf = Buffer.concat([buf, d]);
      for (;;) {
        if (buf.length < 2) return;
        const op = buf[0] & 0x0f, masked = buf[1] & 0x80;
        let len = buf[1] & 0x7f, off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        const mo = off; if (masked) off += 4;
        if (buf.length < off + len) return;
        const p = Buffer.from(buf.subarray(off, off + len));
        if (masked) for (let i = 0; i < p.length; i++) p[i] ^= buf[mo + (i % 4)];
        buf = buf.subarray(off + len);
        if (op === 8) { socket.destroy(); return; }
        if (op === 9) { socket.write(Buffer.from([0x8a, 0])); continue; }
        if (op === 1) this.onText(p.toString("utf8"));
      }
    });
    const gone = () => {
      if (this.sock !== socket) return;
      this.sock = null; this.info = null;
      for (const [, w] of this.wait) w.reject(new Error("O painel do Premiere desconectou."));
      this.wait.clear();
      this.emit("status", false);
    };
    socket.on("close", gone); socket.on("error", gone);
  }
  onText(t) {
    let m; try { m = JSON.parse(t); } catch (e) { return; }
    if (m.hello) { this.info = m.hello; this.emit("status", true, m.hello); return; }
    const w = this.wait.get(m.id); if (!w) return;
    this.wait.delete(m.id); clearTimeout(w.timer);
    if (m.ok) w.resolve(m.data); else w.reject(new Error(m.error || "Erro no Premiere"));
  }
  // chama uma função do host.jsx: call("fd_target", ["cut", "auto"])
  call(fn, args, ms) {
    return new Promise((resolve, reject) => {
      if (!this.sock) { reject(new Error("Abra o painel do ForeverDeck no Premiere (Janela > Extensões > ForeverDeck).")); return; }
      const id = ++this.seq;
      const timer = setTimeout(() => { this.wait.delete(id); reject(new Error("O Premiere não respondeu a tempo.")); }, ms || 8000);
      this.wait.set(id, { resolve, reject, timer });
      this.sock.write(frame(JSON.stringify({ id, fn, args: args || [] })));
    });
  }
}

module.exports = { Bridge, PORT };
