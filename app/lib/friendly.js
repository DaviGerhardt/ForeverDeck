"use strict";
// Troca as mensagens técnicas de erro por uma frase simples dizendo o que fazer.
// A mensagem original continua guardada (no registro e no diagnóstico) para quem for ajudar.
// As mensagens que já são claras passam como estão.
const DIAG = " Se repetir, gere um diagnóstico em Configurações › Ajuda.";
const RULES = [
  [/^PAROU: o foco saiu da busca/i, "Parei sem aplicar: a busca do painel Effects perdeu o foco no meio (um clique ou uma tecla?). Tente de novo."],
  [/timeline não encontrada/i, "Não achei a Timeline na tela. Deixe a Timeline à vista e tente de novo."],
  [/nenhum clipe selecionado à vista/i, "Os clipes selecionados não estão à vista na Timeline. Role a Timeline até eles e tente de novo."],
  [/contornos demais na timeline/i, "Tem clipes selecionados demais à vista. Selecione menos clipes e tente de novo."],
  [/^o ajudante (fechou|não respondeu)/i, "O ForeverDeck se perdeu no meio e parei sem terminar. Confira o Premiere e tente de novo." + DIAG],
  [/^Ajudante do Windows não encontrado/i, "Falta um arquivo do ForeverDeck. Instale de novo (o instalador mais novo) e tente de novo."],
  [/^O Premiere não respondeu a tempo/i, "O Premiere demorou para responder. Espere ele terminar o que está fazendo e tente de novo."],
  [/^Erro no Premiere$/i, "O Premiere recusou o pedido. Confira se há uma sequência aberta e tente de novo." + DIAG]
];
// erros de programa (do Windows, do C# ou do script do Premiere): sem sentido para quem usa
const TECH = /(Object reference|NullReference|Index was outside|out of range|Exception|undefined is not|is not a function|is not an object|null is not|TypeError|ReferenceError|SyntaxError|Cannot read propert|EvalError|RangeError|\bat line \d+)/i;

function friendly(msg) {
  const m = String(msg == null ? "" : msg).trim();
  if (!m) return { msg: "Não consegui terminar. Tente de novo." + DIAG, detail: "" };
  // "Apliquei em 2 de 5 clipes e parei: <motivo>": troca só o motivo
  const pre = /^(Apliquei em \d+ de \d+ clipes e parei: |Não apliquei nada: )(.*)$/s.exec(m);
  if (pre) { const r = friendly(pre[2]); return r.detail ? { msg: pre[1] + r.msg.charAt(0).toLowerCase() + r.msg.slice(1), detail: m } : { msg: m, detail: "" }; }
  for (const [re, nice] of RULES) if (re.test(m)) return { msg: nice, detail: m };
  if (TECH.test(m)) return { msg: "Algo deu errado do meu lado e parei. Confira o Premiere e tente de novo." + DIAG, detail: m };
  return { msg: m, detail: "" };
}
module.exports = { friendly };
