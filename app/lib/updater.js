"use strict";
// Atualizações pelo GitHub (Releases do ForeverDeck). Sem cache: o instalador vai para a pasta temporária
// e é apagado depois. Nunca instala sozinho: só quando a pessoa clica em "Atualizar agora" (pode com o Premiere aberto) ou sozinho quando o Premiere fecha.
const E = () => require("electron"); // só dentro do app (os testes rodam sem ele)
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");
const { EventEmitter } = require("events");

const REPO = "DaviGerhardt/ForeverDeck";
const num = (v) => String(v).replace(/^v/, "").split(/[.-]/).map((x) => parseInt(x, 10) || 0);
function newer(a, b) { const x = num(a), y = num(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; }

// caminho reserva: o latest.json do repositório diz a versão, e o instalador vem do link fixo de download
async function latestJson() {
  const res = await E().net.fetch("https://raw.githubusercontent.com/" + REPO + "/main/latest.json?t=" + Date.now(), { headers: { "User-Agent": "ForeverDeck" } });
  if (!res.ok) throw new Error("GitHub respondeu " + res.status);
  const j = await res.json(), v = String(j.version || "").replace(/^v/, "");
  if (!/^\d+\.\d+\.\d+$/.test(v)) throw new Error("versão inválida no GitHub");
  const name = "ForeverDeck-Setup-v" + v + ".exe";
  return { tag_name: "v" + v, body: String(j.notes || ""), asset: { name, guess: true, browser_download_url: "https://github.com/" + REPO + "/releases/download/v" + v + "/" + name } };
}

class Updater extends EventEmitter {
  constructor({ config, isPremiereOpen }) {
    super();
    this.config = config; this.isPremiereOpen = isPremiereOpen;
    this.state = { status: "idle", version: "", notes: "", error: "", checkedAt: 0, progress: 0 };
    this.file = ""; this.timer = null; this.waitTimer = null;
  }
  get prefs() { return this.config.data.prefs; }
  set(patch) { Object.assign(this.state, patch); this.emit("state", this.state); }
  // procura 25 s depois de abrir e depois a cada 30 min (o app fica aberto na bandeja por dias, então 6 h era pouco)
  start() {
    setTimeout(() => this.check(false), 25e3);
    this.timer = setInterval(() => this.check(false), 30 * 60e3);
  }
  // ao abrir a janela do app: procura de novo se a última busca já tem mais de 5 min
  soon() { if (Date.now() - (this.state.checkedAt || 0) > 5 * 60e3) this.check(false); }
  // manual = clicou em "Procurar atualização" (mostra o resultado e ignora o "pular esta versão")
  async check(manual) {
    if (!manual && !this.prefs.autoUpdate) return;
    if (["checking", "downloading", "installing"].includes(this.state.status)) return;
    this.set({ status: "checking", error: "" });
    try {
      const res = await E().net.fetch("https://api.github.com/repos/" + REPO + "/releases?per_page=10", { headers: { Accept: "application/vnd.github+json", "User-Agent": "ForeverDeck" } });
      let best = null;
      if (res.ok) {
        const list = (await res.json()).filter((r) => !r.draft);
        for (const r of list) {
          const asset = (r.assets || []).find((a) => /^ForeverDeck-Setup-v[\d.]+\.exe$/.test(a.name));
          if (asset && (!best || newer(r.tag_name, best.tag_name))) best = Object.assign({}, r, { asset });
        }
      } else if (res.status === 403 || res.status === 429) {
        // o GitHub limita essa consulta a 60 por hora por internet: aí lê o latest.json do repositório, que não tem esse limite
        best = await latestJson();
      } else throw new Error("GitHub respondeu " + res.status);
      const cur = E().app.getVersion();
      if (!best || !newer(best.tag_name, cur)) { this.set({ status: "uptodate", version: cur, checkedAt: Date.now() }); return; }
      const v = best.tag_name.replace(/^v/, "");
      if (!manual && this.prefs.skipVersion === v) { this.set({ status: "skipped", version: v, checkedAt: Date.now() }); return; }
      // já baixada e pronta: não baixa de novo a cada busca
      if (this.ready === v && this.file && fs.existsSync(this.file)) { this.set({ status: "ready", version: v, checkedAt: Date.now() }); return; }
      this.release = best;
      this.set({ status: "available", version: v, notes: String(best.body || "").slice(0, 600), checkedAt: Date.now() });
      if (this.prefs.autoUpdate || manual) await this.download();
    } catch (e) {
      // a versão acabou de sair e o instalador ainda está sendo montado: tenta de novo mais tarde, sem erro
      if (e.notYet) { this.set({ status: manual ? "error" : "idle", error: manual ? "A versão " + e.notYet + " está sendo preparada. Tente de novo em alguns minutos." : "", checkedAt: Date.now() }); return; }
      this.set({ status: "error", error: "Não consegui procurar atualização (" + e.message + ").", checkedAt: Date.now() });
    }
  }
  async download() {
    const a = this.release && this.release.asset; if (!a) return;
    if (!/^https:\/\/github\.com\/DaviGerhardt\/ForeverDeck\/releases\/download\//.test(a.browser_download_url)) throw new Error("endereço inesperado");
    this.set({ status: "downloading", progress: 0 });
    const out = path.join(os.tmpdir(), a.name);
    const res = await E().net.fetch(a.browser_download_url, { headers: { "User-Agent": "ForeverDeck" } });
    if (res.status === 404 && a.guess) { const e = new Error("ainda não publicado"); e.notYet = this.release.tag_name.replace(/^v/, ""); this.set({ status: "idle" }); throw e; }
    if (!res.ok) throw new Error("download respondeu " + res.status);
    const total = Number(res.headers.get("content-length")) || a.size || 0;
    const reader = res.body.getReader(); const chunks = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(Buffer.from(value)); got += value.length; if (total) { const pc = Math.round((got / total) * 100); if (pc !== this.state.progress) this.set({ progress: pc }); } }
    const buf = Buffer.concat(chunks);
    if (a.size && buf.length !== a.size) throw new Error("download incompleto");
    if (!a.size && total && buf.length !== total) throw new Error("download incompleto");
    if (buf.length < 1e6 || buf.slice(0, 2).toString() !== "MZ") throw new Error("o arquivo baixado não é o instalador");
    if (a.digest && /^sha256:/.test(a.digest)) { const h = crypto.createHash("sha256").update(buf).digest("hex"); if ("sha256:" + h !== a.digest) throw new Error("arquivo diferente do publicado"); }
    fs.writeFileSync(out, buf);
    this.file = out; this.ready = this.release.tag_name.replace(/^v/, "");
    this.set({ status: "ready", progress: 100 });
  }
  // só quando a pessoa clica em "Atualizar agora"
  async installNow() {
    if (this.state.status !== "ready") return { ok: false, error: "Nada para instalar." };
    this.state.error = "";
    // pode com o Premiere aberto: o painel reconecta sozinho e o app recarrega o script dele
    this.install(); return { ok: true };
  }
  install() {
    if (!this.file || !fs.existsSync(this.file)) return;
    this.set({ status: "installing" });
    // o instalador fecha o ForeverDeck, atualiza app e painel, e abre o app de novo (o app apaga o instalador da pasta temporária ao abrir)
    // se der certo, o instalador fecha este app antes de terminar; se ele terminar e o app ainda estiver aqui, não instalou
    let p; try { p = spawn(this.file, ["/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/RELAUNCH=1"], { detached: true, stdio: "ignore", windowsHide: true }); }
    catch (e) { this.set({ status: "ready", error: "não consegui abrir o instalador" }); return; }
    p.on("error", () => this.set({ status: "ready", error: "não consegui abrir o instalador" }));
    p.on("exit", (code) => { if (this.state.status === "installing") this.set({ status: "ready", error: "a instalação não terminou" + (code ? " (código " + code + ")" : "") + ", tente de novo" }); });
    p.unref();
  }
  skip() { if (this.state.version) { this.prefs.skipVersion = this.state.version; this.config.save(); this.set({ status: "skipped" }); } }
}

module.exports = { Updater, newer };
