// Avisos no celular (lib/pontes/avisos.js + lib/ntfy.js): contagens, regra de envio e o push em si.
import test from "node:test";
import assert from "node:assert/strict";
import avisos, { resumoCobrancas, decidirPush, rotinaDoDia, dataSP } from "../lib/pontes/avisos.js";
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

test("rotinaDoDia: cobrança diária, dia 1º, dia 4 (alíquota) e dia 5 (notas), no máximo 1 push por pessoa", () => {
  const r = resumoCobrancas(ESTADO, DEZ2); // atrasadas=4
  // Dia comum com atraso: os dois recebem a cobrança.
  const comum = rotinaDoDia(r, DEZ2);
  assert.deepEqual(comum.map((p) => p.destino), ["eder", "karen"]);
  assert.ok(comum[0].mensagem.includes("4 cobrança(s) de meses fechados"));
  assert.equal(comum[0].topicEnv, "NTFY_TOPIC");
  assert.equal(comum[1].topicEnv, "NTFY_TOPIC_KAREN");
  // Dia comum SEM atraso: ninguém recebe.
  assert.deepEqual(rotinaDoDia({ ...r, atrasadas: 0, clientesAtrasados: 0 }, DEZ2), []);
  // Dia 1º: fechamento pros dois, mesmo sem atraso.
  const dia1 = rotinaDoDia({ ...r, atrasadas: 0, clientesAtrasados: 0 }, new Date(Date.UTC(2026, 11, 1)));
  assert.equal(dia1.length, 2);
  assert.ok(dia1[0].titulo.includes("novembro/2026"));
  // Dia 4: Eder passa a alíquota, Karen pede — e a cobrança do dia vem junto na MESMA mensagem.
  const dia4 = rotinaDoDia(r, new Date(Date.UTC(2026, 11, 4)));
  assert.equal(dia4.length, 2);
  assert.ok(dia4[0].mensagem.includes("Passar a alíquota") && dia4[0].mensagem.includes("cobrança(s) de meses fechados"));
  assert.ok(dia4[1].mensagem.includes("Pedir ao Eder a alíquota"));
  // Dia 5: Karen emite as notas; sem atraso, só ela recebe.
  const dia5 = rotinaDoDia({ ...r, atrasadas: 0, clientesAtrasados: 0 }, new Date(Date.UTC(2026, 11, 5)));
  assert.deepEqual(dia5.map((p) => p.destino), ["karen"]);
  assert.ok(dia5[0].mensagem.includes("Emitir as notas fiscais"));
  // Dia 5 COM atraso: Eder recebe só a cobrança, com título de cobrança (a rotina do dia 5 é da Karen).
  const dia5c = rotinaDoDia(r, new Date(Date.UTC(2026, 11, 5)));
  assert.equal(dia5c.find((p) => p.destino === "eder").titulo, "Hub MGB — cobranças em aberto");
  assert.ok(dia5c.find((p) => p.destino === "karen").titulo.includes("rotina do dia 5"));
});

test("rotinaDoDia: o mês inteiro, nunca vaza nome/valor e nunca manda 2 pushes pra mesma pessoa", () => {
  const r = resumoCobrancas(ESTADO, DEZ2);
  for (let dia = 1; dia <= 31; dia++) {
    const pushes = rotinaDoDia(r, new Date(Date.UTC(2026, 11, dia)));
    const porDestino = pushes.map((p) => p.destino);
    assert.equal(new Set(porDestino).size, porDestino.length, `push duplicado no dia ${dia}`);
    for (const p of pushes) {
      const texto = `${p.titulo} ${p.mensagem}`;
      for (const proibido of ["Anunciante A", "Cliente B", "Cliente C", "300", "500", "1000", "R$"]) {
        assert.ok(!texto.includes(proibido), `"${proibido}" vazou no dia ${dia}: ${texto}`);
      }
    }
  }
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

test("pushNtfy: topicEnv escolhe o tópico da Karen; sem a variável dela, só loga", async () => {
  let corpo;
  const fetchCaptura = async (url, op) => ((corpo = JSON.parse(op.body)), { ok: true });
  const env = { NTFY_TOPIC: "t-eder", NTFY_TOPIC_KAREN: "t-karen" };
  assert.equal(await pushNtfy({ mensagem: "oi", topicEnv: "NTFY_TOPIC_KAREN" }, env, fetchCaptura), true);
  assert.equal(corpo.topic, "t-karen");
  // Karen sem tópico configurado: não envia e não derruba.
  assert.equal(await pushNtfy({ mensagem: "oi", topicEnv: "NTFY_TOPIC_KAREN" }, { NTFY_TOPIC: "t-eder" }, fetchCaptura), false);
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

function fetchComEstado(estado, publicados) {
  return async (url, op) => {
    if (String(url).includes("/rpc/carregar_estado")) {
      return { ok: true, text: async () => JSON.stringify([{ dados: JSON.stringify(estado), versao: 7 }]) };
    }
    if (String(url).startsWith("https://ntfy.sh")) return (publicados.push(JSON.parse(op.body)), { ok: true });
    throw new Error(`fetch inesperado: ${url}`);
  };
}

test("handler: dia comum COM atraso manda a cobrança pros dois tópicos (cobrança é diária)", async () => {
  const env = { CRON_SECRET: "cs", SUPABASE_URL: "https://sb.example", SUPABASE_SECRET_KEY: "sb_secret_x", NTFY_TOPIC: "t", NTFY_TOPIC_KAREN: "tk" };
  const publicados = [];
  const req = { method: "GET", query: {}, headers: { authorization: "Bearer cs" } };
  const res = resFalsa();
  // 2/dez/2026 11h UTC = dia comum em Brasília, mas há 4 atrasadas -> envia.
  await avisos(req, res, { env, fetchFn: fetchComEstado(ESTADO, publicados), agora: Date.UTC(2026, 11, 2, 11, 17) });
  assert.equal(res.statusCode, 200);
  assert.equal(res.corpo.atrasadas, 4);
  assert.equal(res.corpo.enviado, true);
  assert.deepEqual(res.corpo.enviados, { eder: true, karen: true });
  assert.deepEqual(publicados.map((p) => p.topic).sort(), ["t", "tk"]);
  assert.ok(publicados.every((p) => p.message.includes("meses fechados")));
});

test("handler: sem atraso e sem rotina no dia, fica quieto", async () => {
  const env = { CRON_SECRET: "cs", SUPABASE_URL: "https://sb.example", SUPABASE_SECRET_KEY: "sb_secret_x", NTFY_TOPIC: "t", NTFY_TOPIC_KAREN: "tk" };
  const publicados = [];
  const req = { method: "GET", query: {}, headers: { authorization: "Bearer cs" } };
  const res = resFalsa();
  await avisos(req, res, { env, fetchFn: fetchComEstado({}, publicados), agora: Date.UTC(2026, 11, 2, 11, 17) }); // estado vazio
  assert.equal(res.corpo.enviado, false);
  assert.equal(publicados.length, 0);
});

test("handler: Karen sem tópico configurado não derruba o push do Eder", async () => {
  const env = { CRON_SECRET: "cs", SUPABASE_URL: "https://sb.example", SUPABASE_SECRET_KEY: "sb_secret_x", NTFY_TOPIC: "t" }; // sem NTFY_TOPIC_KAREN
  const publicados = [];
  const req = { method: "GET", query: {}, headers: { authorization: "Bearer cs" } };
  const res = resFalsa();
  await avisos(req, res, { env, fetchFn: fetchComEstado(ESTADO, publicados), agora: Date.UTC(2026, 11, 7, 11, 17) });
  assert.equal(res.corpo.enviado, true);
  assert.deepEqual(res.corpo.enviados, { eder: true, karen: false });
  assert.deepEqual(publicados.map((p) => p.topic), ["t"]);
});

test("handler: sem cron e sem login, nega", async () => {
  const env = { CRON_SECRET: "cs", HUB_AUTH_SECRET: "s", HUB_USERS: "{}" };
  const req = { method: "GET", query: {}, headers: {} };
  const res = resFalsa();
  await avisos(req, res, { env, fetchFn: async () => ({ ok: true, text: async () => "[]" }) });
  assert.equal(res.statusCode, 401);
});
