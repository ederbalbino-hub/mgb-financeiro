// Avisos do hub no celular (push via ntfy — lib/ntfy.js).
//
//   GET /api/avisos              -> calcula o resumo de cobranças e decide se avisa (Vercel Cron, diário ~8h de Brasília)
//   GET /api/avisos?enviar=sim   -> envia o resumo agora, fora da regra (admin/financeiro logado)
//   GET /api/avisos?teste=1      -> push de teste no celular do Eder; ?teste=karen no da Karen (logado)
//
// Rotina financeira do cron (pedida pelo Eder em 02/12 — cobrança é DIÁRIA):
//   · todo dia: se houver cobrança de mês encerrado sem baixa, Eder e Karen recebem a contagem;
//   · dia 1º: fechamento do mês (Eder e Karen);
//   · dia 4: alíquota — Eder passa, Karen pede (as notas saem dia 5);
//   · dia 5: Karen — emitir as notas fiscais do mês;
//   · no máximo UM push por pessoa por dia (as linhas do dia são juntadas numa mensagem só).
// Sem atraso e sem rotina no dia, fica quieto (a resposta JSON mostra o resumo mesmo assim).
// Agenda do Google fica fora: o CRM já cria os eventos de follow-up e o app do Google avisa.
//
// As mensagens levam SÓ contagens (nada de nome de cliente nem valor): o tópico do ntfy é
// secreto, mas trafega pelo servidor público ntfy.sh. Ver lib/ntfy.js.
//
// Quem pode chamar: o Vercel Cron (Authorization: Bearer <CRON_SECRET>) ou admin/financeiro logado.
// Variáveis: CRON_SECRET, NTFY_TOPIC (Eder), NTFY_TOPIC_KAREN (+ as de lib/estado.js).

import crypto from "node:crypto";
import { cors, exigirLogin, PAPEIS_FINANCEIRO } from "../http.js";
import { lerEstado } from "../estado.js";
import { pushNtfy } from "../ntfy.js";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function ehCron(req, env) {
  const s = env.CRON_SECRET;
  const h = req.headers.authorization || "";
  if (!s || !h.startsWith("Bearer ")) return false;
  const a = Buffer.from(h.slice(7));
  const b = Buffer.from(s);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Horário de Brasília sem depender de fuso do servidor (UTC-3 fixo; o Brasil não tem mais horário de verão).
export const dataSP = (agora = Date.now()) => new Date(agora - 3 * 3600 * 1000);

// Mesma leitura de "cobrança do mês" do hub (coletaClientesMes no index.html): anunciantes dos
// Elevadores + contratos dos módulos + receitas avulsas (_avulsa) + receita manual do mês (_manual).
// Tarobá é digitada mês a mês (com fallback pro formato legado {valor, inicio}); Rádio Moinho/bureau
// vem do Rádio Ops e fica de fora — por isso a contagem pode diferir do rodapé do hub em 1 item.
const ativoNoMes = (inicio, meses, ano, mes) => {
  if (!inicio) return false;
  const [a0, m0] = String(inicio).split("-").map(Number);
  for (let k = 0; k < (meses || 12); k++) {
    if (a0 + Math.floor((m0 - 1 + k) / 12) === ano && (m0 - 1 + k) % 12 === mes) return true;
  }
  return false;
};

function linhasMes(d, ano, mes) {
  const out = [];
  const chave = `${ano}-${mes}`;
  const ym = `${ano}-${String(mes + 1).padStart(2, "0")}`;
  const pago = (mod, item) => !!(((d.recPagamentos || {})[mod] || {})[item] || {})[chave]?.pago;
  for (const a of d.anunciantes || []) {
    if (a?.valor && ativoNoMes(a.inicio, a.meses || 1, ano, mes)) out.push({ item: a.nome, pago: pago("elev", a.nome) });
  }
  for (const mod of Object.keys(d.rec || {})) {
    if (mod === "elev" || mod === "radioops") continue;
    for (const [item, ro] of Object.entries(d.rec[mod] || {})) {
      const legado = mod === "taroba" && ro && "valor" in ro; // formato antigo da Tarobá, caso um backup velho volte
      const valor =
        mod === "taroba" && !legado ? ro?.[ym] || 0 : ro?.valor && ativoNoMes(ro.inicio, ro.meses, ano, mes) ? ro.valor : 0;
      if (valor) out.push({ item, pago: pago(mod, item) });
    }
  }
  // Receitas avulsas (Nova receita): a chave em recPagamentos._avulsa é "Serviço · Cliente #id";
  // casamos pelo " #id" do fim pra não precisar portar o catálogo de serviços do front.
  const avPg = (d.recPagamentos || {})._avulsa || {};
  for (const x of d.receitasAvulsas || []) {
    if (!x || x.mes !== ym || !(x.valor > 0)) continue;
    const pagoAv = Object.entries(avPg).some(([k, reg]) => k.endsWith(` #${x.id}`) && reg?.[chave]?.pago);
    out.push({ item: `_avulsa #${x.id}`, pago: pagoAv });
  }
  // Receita manual do mês (fin[ano][mes].receita), com baixa em recPagamentos._manual
  const manual = ((d.fin || {})[ano] || {})[mes]?.receita || 0;
  if (manual > 0) out.push({ item: `_manual ${ym}`, pago: pago("_manual", "Receita avulsa") });
  return out;
}

// Contagens de jun/2026 até a data: cobranças de meses ENCERRADOS sem baixa + pendências do mês corrente.
export function resumoCobrancas(estado, data) {
  const ano = data.getUTCFullYear();
  const mes = data.getUTCMonth();
  const clientes = new Set();
  let atrasadas = 0;
  let pendentesMes = 0;
  let totalMes = 0;
  for (let a = 2026, m = 5; a < ano || (a === ano && m <= mes); m === 11 ? (a++, m = 0) : m++) {
    const linhas = linhasMes(estado, a, m);
    if (a === ano && m === mes) {
      totalMes = linhas.length;
      pendentesMes = linhas.filter((x) => !x.pago).length;
    } else {
      for (const x of linhas.filter((x) => !x.pago)) {
        atrasadas++;
        clientes.add(x.item);
      }
    }
  }
  return { atrasadas, clientesAtrasados: clientes.size, pendentesMes, totalMes };
}

// O que mandar (ou null pra ficar quieto). `forcar` = pedido manual (?enviar=sim).
export function decidirPush(resumo, data, forcar = false) {
  const dia1 = data.getUTCDate() === 1;
  const segunda = data.getUTCDay() === 1;
  if (!forcar && !dia1 && !segunda) return null;
  if (!forcar && segunda && !dia1 && !resumo.atrasadas) return null;
  const pend = `${resumo.pendentesMes} de ${resumo.totalMes} cobrança(s) do mês ainda sem baixa.`;
  if (dia1) {
    const fechado = new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth() - 1, 1));
    const rotulo = `${MESES[fechado.getUTCMonth()]}/${fechado.getUTCFullYear()}`;
    const corpo = resumo.atrasadas
      ? `${resumo.atrasadas} cobrança(s) de meses fechados sem baixa (${resumo.clientesAtrasados} cliente(s)). ${pend}`
      : `Nenhuma cobrança de mês fechado em aberto ✓ ${pend}`;
    return { titulo: `Hub MGB — fechamento de ${rotulo}`, mensagem: corpo + " Confira no hub.", tags: ["calendar"] };
  }
  if (resumo.atrasadas) {
    return {
      titulo: "Hub MGB — cobranças em aberto",
      mensagem: `${resumo.atrasadas} cobrança(s) de meses fechados sem baixa (${resumo.clientesAtrasados} cliente(s)). ${pend} Confira no hub.`,
      tags: ["moneybag"],
    };
  }
  return { titulo: "Hub MGB", mensagem: `Nenhum atraso de mês fechado ✓ ${pend}`, tags: ["white_check_mark"] };
}

// Rotina do dia: no máximo um push por pessoa, juntando as linhas que valem hoje.
// destino "eder" usa NTFY_TOPIC; "karen" usa NTFY_TOPIC_KAREN.
export function rotinaDoDia(resumo, data) {
  const dia = data.getUTCDate();
  const cobranca = resumo.atrasadas
    ? `${resumo.atrasadas} cobrança(s) de meses fechados sem baixa (${resumo.clientesAtrasados} cliente(s)).`
    : "";
  const pend = `${resumo.pendentesMes} de ${resumo.totalMes} cobrança(s) do mês ainda sem baixa.`;
  // Título e tag são por pessoa: quem só tem cobrança no dia recebe título de cobrança,
  // mesmo que a outra pessoa tenha rotina (ex.: dia 5 é tarefa só da Karen).
  const d = {
    eder: { linhas: [], titulo: "Hub MGB — cobranças em aberto", tags: ["moneybag"] },
    karen: { linhas: [], titulo: "Hub MGB — cobranças em aberto", tags: ["moneybag"] },
  };
  const rotula = (p, titulo) => ((p.titulo = titulo), (p.tags = ["spiral_calendar"]));

  if (dia === 1) {
    const fechado = new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth() - 1, 1));
    const corpo = cobranca || "Nenhuma cobrança de mês fechado em aberto ✓";
    for (const p of [d.eder, d.karen]) {
      p.titulo = `Hub MGB — fechamento de ${MESES[fechado.getUTCMonth()]}/${fechado.getUTCFullYear()}`;
      p.tags = ["calendar"];
      p.linhas.push(corpo, pend);
    }
  } else {
    if (dia === 4) {
      rotula(d.eder, "Hub MGB — rotina do dia 4");
      rotula(d.karen, "Hub MGB — rotina do dia 4");
      d.eder.linhas.push("Passar a alíquota do mês pra Karen (as notas saem dia 5).");
      d.karen.linhas.push("Pedir ao Eder a alíquota do mês (as notas saem dia 5).");
    }
    if (dia === 5) {
      rotula(d.karen, "Hub MGB — rotina do dia 5");
      d.karen.linhas.push(`Emitir as notas fiscais do mês. ${pend}`);
    }
    if (cobranca) {
      // Cobrança é diária: entra todo dia em que houver mês fechado sem baixa.
      d.eder.linhas.push(cobranca);
      d.karen.linhas.push(cobranca);
    }
  }

  const monta = (destino) =>
    d[destino].linhas.length
      ? { destino, titulo: d[destino].titulo, mensagem: `${d[destino].linhas.join(" ")} Confira no hub.`, tags: d[destino].tags, topicEnv: destino === "karen" ? "NTFY_TOPIC_KAREN" : "NTFY_TOPIC" }
      : null;
  return [monta("eder"), monta("karen")].filter(Boolean);
}

export default async function handler(req, res, { env = process.env, fetchFn = fetch, agora = Date.now() } = {}) {
  if (cors(req, res, { metodos: "GET,OPTIONS", env })) return;
  const cron = ehCron(req, env);
  if (!cron && !(await exigirLogin(req, res, PAPEIS_FINANCEIRO, env, fetchFn))) return;

  try {
    const teste = !cron && String(req.query?.teste || "");
    if (teste) {
      // ?teste=1 testa o celular do Eder; ?teste=karen testa o da Karen.
      const topicEnv = teste === "karen" ? "NTFY_TOPIC_KAREN" : "NTFY_TOPIC";
      const ok = await pushNtfy(
        { titulo: "Hub MGB — teste", mensagem: "Push de teste: se chegou no celular, os avisos estão funcionando.", tags: ["tada"], topicEnv },
        env,
        fetchFn
      );
      return res.status(200).json({ ok: true, enviado: ok, motivo: ok ? "teste enviado" : `falta ${topicEnv} no Vercel (ou o ntfy falhou)` });
    }

    const { estado } = await lerEstado(env, fetchFn);
    const data = dataSP(agora);
    const resumo = resumoCobrancas(estado, data);
    const forcar = !cron && String(req.query?.enviar) === "sim";
    const pushes = forcar ? [{ ...decidirPush(resumo, data, true), destino: "eder" }] : rotinaDoDia(resumo, data);
    if (!pushes.length) return res.status(200).json({ ok: true, ...resumo, enviado: false, motivo: "sem atraso e sem rotina hoje" });

    const resultados = await Promise.all(pushes.map((p) => pushNtfy(p, env, fetchFn)));
    const enviados = Object.fromEntries(pushes.map((p, i) => [p.destino, resultados[i]]));
    for (const [i, p] of pushes.entries()) console.log(`avisos: push p/ ${p.destino} ${resultados[i] ? "enviado" : "NÃO enviado"} — ${p.mensagem}`);
    return res.status(200).json({ ok: true, ...resumo, enviado: resultados.some(Boolean), enviados });
  } catch (e) {
    console.error("avisos:", e.message || e);
    return res.status(502).json({ ok: false, error: "Não consegui calcular os avisos." });
  }
}
