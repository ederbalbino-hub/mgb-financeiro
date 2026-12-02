// Avisos no celular (lib/pontes/avisos.js + lib/ntfy.js): contagens, regra de envio e o push em si.
import test from "node:test";
import assert from "node:assert/strict";
import avisos, { resumoCobrancas, decidirPush, dataSP } from "../lib/pontes/avisos.js";
import { pushNtfy } from "../lib/ntfy.js";

// Estado mínimo no formato do hub: 1 anunciante dos Elevadores + 1 contrato de módulo + Tarobá mês a mês.
// Pagamentos usam a chave `${ano}-${mesIndice0a11}` (igual ao index.html).
const ESTADO = {
  anunciantes: [{ nome: "Anunciante A", valor: 300, inicio: "2026-10", meses: 6 }],
  rec: {
    mb: { "Cliente B": { valor: 500, inicio: "2026-09", meses: 12 } },
    taroba: { "Cliente C": { "2026-11": 1000 } },
    radioops: { "Famiglia Venturelli": { valor: 999, inicio: "2026-01", meses: 24 } }, // fica de fora
  },
  // Avulsas (Nova receita) e receita manual do mês, como o hub guarda (coletaClientesMes):
  receitasAvulsas: [
    { id: 7, mes: "2026-11", valor: 250, cliente: "Cliente D", servico: "loc" }, // nov, paga
    { id: 12, mes: "2026-10", valor: 150, cliente: "Cliente E", servico: "loc" }, // out, SEM baixa
  ],
  fin: { 2026: { 9: { receita: 400 } } }, // receita manual de out/2026 (mês 0-11), SEM baixa
  recPagamentos: {
    elev: { "Anunciante A": { "2026-9": { pago: true }, "2026-10": { pago: true } } }, // out e nov pagos
    mb: { "Cliente B": { "2026-8": { pago: true }, "2026-9": { pago: true } } }, // set e out pagos; nov NÃO
    _avulsa: { "Locução · Cliente D #7": { "2026-10": { pago: true } } }, // avulsa de nov paga (e não casa com #17/#107)
  },
};

// 2 de dezembro de 2026 (quarta): meses encerrados = jun..nov; mês corrente = dez.
const DEZ2 = new Date(Date.UTC(2026, 11, 2));

test("resumoCobrancas conta atrasos de meses fechados e pendências do mês, sem o bureau", () => {
  const r = resumoCobrancas(ESTADO, DEZ2);
  // Atrasadas (meses jun..nov fechados):
  //   Anunciante A: elev pagou 2026-9(out) e 2026-10(nov) -> ok.
  //   Cliente B: set(8) e out(9) pagos, nov(10) sem baixa -> 1.
  //   Cliente C (Tarobá): só nov/2026 digitada, sem pagamento -> 1.
  //   Avulsa #7 (nov): paga -> ok. Avulsa #12 (out): sem baixa -> 1.
  //   Manual out/2026 (fin[2026][9]): sem baixa -> 1.
  assert.equal(r.atrasadas, 4);
  assert.equal(r.clientesAtrasados, 4);
  // Dezembro: Anunciante A (out+6m vai até mar/2027) e Cliente B ativos; Tarobá/avulsa/manual sem valor em dez.
  assert.equal(r.totalMes, 2);
  assert.equal(r.pendentesMes, 2);
});

test("Tarobá em formato legado {valor, inicio} ainda conta (backup antigo restaurado)", () => {
  const legado = { rec: { taroba: { "Cliente L": { valor: 800, inicio: "2026-10", meses: 3 } } } };
  const r = resumoCobrancas(legado, DEZ2); // out e nov fechados sem baixa + dez corrente
  assert.equal(r.atrasadas, 2);
  assert.equal(r.totalMes, 1);
  assert.equal(r.pendentesMes, 1);
});

test("decidirPush: quieto em dia comum, fala na segunda com atraso e no dia 1º", () => {
  const r = { atrasadas: 2, clientesAtrasados: 2, pendentesMes: 1, totalMes: 5 };
  assert.equal(decidirPush(r, DEZ2), null); // quarta, dia 2
  const seg = decidirPush(r, new Date(Date.UTC(2026, 11, 7))); // segunda 07/12
  assert.ok(seg && seg.mensagem.includes("2 cobrança(s) de meses fechados"));
  assert.equal(decidirPush({ ...r, atrasadas: 0, clientesAtrasados: 0 }, new Date(Date.UTC(2026, 11, 7))), null); // segunda sem atraso
  const dia1 = decidirPush(r, new Date(Date.UTC(2026, 11, 1)));
  assert.ok(dia1 && dia1.titulo.includes("novembro/2026"));
  const forcado = decidirPush(r, DEZ2, true); // ?enviar=sim em dia comum
  assert.ok(forcado && forcado.mensagem.includes("1 de 5"));
});

test("mensagens nunca levam nome de cliente nem valor", () => {
  const r = resumoCobrancas(ESTADO, DEZ2);
  for (const data of [new Date(Date.UTC(2026, 11, 1)), new Date(Date.UTC(2026, 11, 7))]) {
    const p = decidirPush(r, data, true);
    const texto = `${p.titulo} ${p.mensagem}`;
    for (const proibido of ["Anunciante A", "Cliente B", "Cliente C", "300", "500", "1000", "R$"]) {
      assert.ok(!texto.includes(proibido), `"${proibido}" vazou na mensagem: ${texto}`);
    }
  }
});

test("pushNtfy: sem NTFY_TOPIC não envia; com tópico publica JSON com acentos", async () => {
  let chamadas = 0;
  const fetchFalso = async () => (chamadas++, { ok: true });
  assert.equal(await pushNtfy({ titulo: "x", mensagem: "y" }, {}, fetchFalso), false);
  assert.equal(chamadas, 0);
  let corpo;
  const fetchCaptura = async (url, op) => ((corpo = JSON.parse(op.body)), { ok: true });
  assert.equal(await pushNtfy({ titulo: "Olá", mensagem: "ação", tags: ["tada"] }, { NTFY_TOPIC: "t-secreto" }, fetchCaptura), true);
  assert.deepEqual(corpo, { topic: "t-secreto", title: "Olá", message: "ação", tags: ["tada"] });
});

test("dataSP converte pra horário de Brasília (UTC-3)", () => {
  // 11h17 UTC do cron = 8h17 em Brasília, mesmo dia.
  const d = dataSP(Date.UTC(2026, 11, 7, 11, 17));
  assert.equal(d.getUTCDate(), 7);
  assert.equal(d.getUTCDay(), 1); // segunda
  // 1h UTC do dia 8 ainda é dia 7 às 22h em Brasília.
  assert.equal(dataSP(Date.UTC(2026, 11, 8, 1, 0)).getUTCDate(), 7);
});

function resFalsa() {
  return {
    headers: {}, statusCode: null, corpo: undefined,
    setHeader(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.corpo = b; return this; },
    send(b) { this.corpo = b; return this; },
    end() { return this; },
  };
}

test("handler: cron lê o estado do banco e responde as contagens (quieto em dia comum)", async () => {
  const env = { CRON_SECRET: "cs", SUPABASE_URL: "https://sb.example", SUPABASE_SECRET_KEY: "sb_secret_x", NTFY_TOPIC: "t" };
  const fetchFalso = async (url) => {
    if (String(url).includes("/rpc/carregar_estado")) {
      return { ok: true, text: async () => JSON.stringify([{ dados: JSON.stringify(ESTADO), versao: 7 }]) };
    }
    throw new Error(`fetch inesperado: ${url}`);
  };
  const req = { method: "GET", query: {}, headers: { authorization: "Bearer cs" } };
  const res = resFalsa();
  // 2/dez/2026 11h UTC = dia comum em Brasília -> calcula e não envia.
  await avisos(req, res, { env, fetchFn: fetchFalso, agora: Date.UTC(2026, 11, 2, 11, 17) });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.enviado, false);
  assert.equal(res.corpo.atrasadas, 4);
});

test("handler: na segunda o cron envia o push pro ntfy", async () => {
  const env = { CRON_SECRET: "cs", SUPABASE_URL: "https://sb.example", SUPABASE_SECRET_KEY: "sb_secret_x", NTFY_TOPIC: "t" };
  let publicado;
  const fetchFalso = async (url, op) => {
    if (String(url).includes("/rpc/carregar_estado")) {
      return { ok: true, text: async () => JSON.stringify([{ dados: JSON.stringify(ESTADO), versao: 7 }]) };
    }
    if (String(url).startsWith("https://ntfy.sh")) return ((publicado = JSON.parse(op.body)), { ok: true });
    throw new Error(`fetch inesperado: ${url}`);
  };
  const req = { method: "GET", query: {}, headers: { authorization: "Bearer cs" } };
  const res = resFalsa();
  await avisos(req, res, { env, fetchFn: fetchFalso, agora: Date.UTC(2026, 11, 7, 11, 17) }); // segunda 07/12
  assert.equal(res.corpo.enviado, true);
  assert.equal(publicado.topic, "t");
  assert.ok(publicado.message.includes("meses fechados"));
});

test("handler: sem cron e sem login, nega", async () => {
  const env = { CRON_SECRET: "cs", HUB_AUTH_SECRET: "s", HUB_USERS: "{}" };
  const req = { method: "GET", query: {}, headers: {} };
  const res = resFalsa();
  await avisos(req, res, { env, fetchFn: async () => ({ ok: true, text: async () => "[]" }) });
  assert.equal(res.statusCode, 401);
});
