"use strict";
// Fala com o "ForeverDeck Helper.exe" (teclado, mouse, foco e captura de tela no Windows) por linhas JSON.
const { spawn } = require("child_process");
const fs = require("fs");
const { EventEmitter } = require("events");

// Além das respostas, o ajudante manda avisos sozinho (as teclas dos presets): {"ev":"hotkey",...} -> evento "event".
class Helper extends EventEmitter {
  constructor(exe) { super(); this.exe = exe; this.p = null; this.seq = 0; this.wait = new Map(); this.buf = ""; }
  get available() { return fs.existsSync(this.exe); }
  ensure() {
    if (this.p) return;
    if (!this.available) throw new Error("Ajudante do Windows não encontrado: " + this.exe);
    this.p = spawn(this.exe, [], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
    this.p.stdout.setEncoding("utf8");
    this.p.stdout.on("data", (d) => {
      this.buf += d; let i;
      while ((i = this.buf.indexOf("\n")) >= 0) {
        const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
        if (!line) continue;
        let m; try { m = JSON.parse(line); } catch (e) { continue; }
        if (m.ev) { this.emit("event", m); continue; }
        const w = this.wait.get(m.id); if (!w) continue;
        this.wait.delete(m.id); clearTimeout(w.timer);
        if (m.ok === false && !w.full) w.reject(new Error(m.error || "erro no ajudante")); else w.resolve(m);
      }
    });
    const me = this.p;
    const dead = () => { if (this.p !== me) return; this.p = null; for (const [, w] of this.wait) w.reject(new Error("o ajudante fechou")); this.wait.clear(); this.emit("dead"); };
    this.p.on("exit", dead); this.p.on("error", dead);
    this.p.stdin.on("error", () => {});
    setImmediate(() => this.emit("spawn"));
  }
  cmd(cmd, args, ms) {
    return new Promise((resolve, reject) => {
      try { this.ensure(); } catch (e) { reject(e); return; }
      const id = ++this.seq;
      const timer = setTimeout(() => { this.wait.delete(id); reject(new Error("o ajudante não respondeu (" + cmd + ")")); }, ms || 5000);
      this.wait.set(id, { resolve, reject, timer, full: cmd === "macro" }); // a macro devolve a falha inteira (etapa, se já soltou)
      this.p.stdin.write(JSON.stringify(Object.assign({ id, cmd }, args || {})) + "\n");
    });
  }
  stop() { this.stopped = true; try { if (this.p) this.p.kill(); } catch (e) {} this.p = null; }
}

module.exports = { Helper };
