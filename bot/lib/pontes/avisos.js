// Avisos do hub no celular (push via ntfy — lib/ntfy.js).
//
//   GET /api/avisos              -> calcula o resumo de cobranças e decide se avisa (Vercel Cron, diário ~8h de Brasília)
//   GET /api/avisos?enviar=sim   -> envia o resumo agora, fora da regra (admin/financeiro logado)
//   GET /api/avisos?teste=1      -> push de teste pra conferir se o celular recebe (admin/financeiro logado)
//
// Regra de envio do cron (pra não virar ruído diário e acabar silenciado):
//   · dia 1º: fechamento do mês — quantas cobranças de meses encerrados ficaram sem baixa;
//   · segunda-feira: lembrete, só se houver cobrança de mês encerrado sem baixa;
//   · demais dias: calcula e não envia (a resposta JSON mostra o resumo mesmo assim).
//
// As mensagens levam SÓ contagens (nada de nome de cliente nem valor): o tópico do ntfy é
// secreto, mas trafega pelo servidor público ntfy.sh. Ver lib/ntfy.js.
//
// Quem pode chamar: o Vercel Cron (Authorization: Bearer <CRON_SECRET>) ou admin/financeiro logado.
// Variáveis: CRON_SECRET, NTFY_TOPIC (+ as de lib/estado.js pra ler o estado).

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

export default async function handler(req, res, { env = process.env, fetchFn = fetch, agora = Date.now() } = {}) {
  if (cors(req, res, { metodos: "GET,OPTIONS", env })) return;
  const cron = ehCron(req, env);
  if (!cron && !(await exigirLogin(req, res, PAPEIS_FINANCEIRO, env, fetchFn))) return;

  try {
    if (!cron && String(req.query?.teste) === "1") {
      const ok = await pushNtfy(
        { titulo: "Hub MGB — teste", mensagem: "Push de teste: se chegou no celular, os avisos estão funcionando.", tags: ["tada"] },
        env,
        fetchFn
      );
      return res.status(200).json({ ok: true, enviado: ok, motivo: ok ? "teste enviado" : "falta NTFY_TOPIC no Vercel (ou o ntfy falhou)" });
    }

    const { estado } = await lerEstado(env, fetchFn);
    const data = dataSP(agora);
    const resumo = resumoCobrancas(estado, data);
    const forcar = !cron && String(req.query?.enviar) === "sim";
    const push = decidirPush(resumo, data, forcar);
    if (!push) return res.status(200).json({ ok: true, ...resumo, enviado: false, motivo: "fora do dia de aviso (dia 1º ou segunda com atraso)" });

    const ok = await pushNtfy(push, env, fetchFn);
    console.log(`avisos: push ${ok ? "enviado" : "NÃO enviado"} — ${push.mensagem}`);
    return res.status(200).json({ ok: true, ...resumo, enviado: ok, motivo: ok ? undefined : "falta NTFY_TOPIC no Vercel (ou o ntfy falhou)" });
  } catch (e) {
    console.error("avisos:", e.message || e);
    return res.status(502).json({ ok: false, error: "Não consegui calcular os avisos." });
  }
}
