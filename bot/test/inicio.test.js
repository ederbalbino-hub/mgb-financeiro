// Regras do Início novo (inicio.js, na raiz do repositório).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const I = require("../../inicio.js");

test("faturamento do mês: conta só a competência pedida e separa por situação", () => {
  const emissoes = {
    "a|2026-11": { valor: 100, pg: "pago", modo: "boleto", paymentId: "p1" },
    "b|2026-11": { valor: 200, pg: "vencido", cliente: "Loja B", modo: "boleto", paymentId: "p2" },
    "c|2026-11": { valor: 300, pg: "pendente", modo: "ambos", paymentId: "p3", nf: "77" },
    "d|2026-11": { valor: 400, modo: "ambos", paymentId: "p4", cliente: "Arfix", status: "boleto-emitido" },
    "e|2026-11": { valor: 50, pg: "vencido", pgManual: true, modo: "boleto", paymentId: "p5" },
    "x|2026-10": { valor: 999, pg: "vencido" },
  };
  const r = I.resumoFaturamento(emissoes, "2026-11");
  assert.equal(r.total, 5);
  assert.equal(r.valor, 1050);
  assert.deepEqual([r.pagos, r.pendentes, r.vencidos, r.semStatus], [2, 1, 1, 1], "baixa manual conta como pago");
  assert.deepEqual(r.vencidosNomes, ["Loja B"]);
  assert.deepEqual(r.semNota, ["Arfix"], "só quem pediu nota e ainda não tem número");
});

test("próximo faturamento: dia 5 deste mês ou do próximo", () => {
  const a = I.proximoFaturamento(new Date(2026, 10, 18));
  assert.equal(a.comp, "2026-12");
  assert.equal(a.dias, 17);
  const b = I.proximoFaturamento(new Date(2026, 11, 5));
  assert.equal(b.comp, "2026-12");
  assert.equal(b.dias, 0);
  const c = I.proximoFaturamento(new Date(2026, 11, 20));
  assert.equal(c.comp, "2027-01");
});

test("funil: conta por etapa e os fechados sem cadastro", () => {
  const c = I.contarFunil([{ estagio: "novo" }, { estagio: "fechado" }, { estagio: "fechado", itemCriado: "X" }, { estagio: "perdido" }, null]);
  assert.deepEqual(c, { novo: 1, contatado: 0, negociando: 0, fechado: 2, perdido: 1, semCadastro: 1 });
});

test("saudação pela hora", () => {
  assert.equal(I.saudacao(8), "Bom dia");
  assert.equal(I.saudacao(14), "Boa tarde");
  assert.equal(I.saudacao(20), "Boa noite");
});

test("faturamento do mês: cobrança com erro vira pendência, não 'sem status'", () => {
  const r = I.resumoFaturamento({ "a|2026-11": { valor: 100, status: "erro", cliente: "Loja A" }, "b|2026-11": { valor: 50, pg: "pago" } }, "2026-11");
  assert.deepEqual(r.erros, ["Loja A"]);
  assert.equal(r.total, 1);
  assert.equal(r.semStatus, 0);
});

test("promessas de pagamento: lembra no dia e depois, some quando paga", () => {
  const prom = { "a|2026-11": { data: "2026-11-27", cliente: "Loja A" }, "b|2026-11": { data: "2026-11-25", cliente: "Loja B" }, "c|2026-11": { data: "2026-11-30" }, "d|2026-10": { data: "2026-11-20" } };
  const em = { "d|2026-10": { pg: "pago" } };
  const r = I.promessasDoDia(prom, em, "2026-11-27");
  assert.deepEqual(r.map((x) => [x.cliente, x.atrasada]), [["Loja B", true], ["Loja A", false]]);
});

test("roteiro do mês: antes do dia 4 tudo aguarda; contadores nos títulos", () => {
  const r = I.roteiroMes({ dia: 2, mesNome: "dezembro", fat: { total: 0, vencidos: 0, semNota: [] }, antesN: 0,
    aliquotaDoMes: false, merc: { janela: false }, vaapty: { janela: false }, taroba: { lancadas: 0, unidades: 4 } });
  const por = Object.fromEntries(r.map((x) => [x.id, x]));
  assert.equal(por.aliq.status, "aguarda");
  assert.equal(por.notas.status, "aguarda");
  assert.equal(por.semnota, undefined, "sem emissão não há números pra conferir");
  assert.equal(por.cobranca.status, "feito");
  assert.equal(por.taroba.status, "info");
  assert.equal(por.merc, undefined, "fora da janela de repasse");
});

test("roteiro do mês: dia 5 sem emissão cobra agir; alíquota do mês marca feito", () => {
  const r = I.roteiroMes({ dia: 5, mesNome: "dezembro", fat: { total: 0, vencidos: 2, semNota: [] }, antesN: 1,
    aliquotaDoMes: true, merc: { janela: false }, vaapty: { janela: false }, taroba: { lancadas: 1, unidades: 4 } });
  const por = Object.fromEntries(r.map((x) => [x.id, x]));
  assert.equal(por.aliq.status, "feito");
  assert.equal(por.notas.status, "fazer");
  assert.equal(por.cobranca.status, "fazer");
  assert.ok(por.cobranca.desc.indexOf("3 cobranças") === 0, "soma mês atual + anteriores");
  assert.equal(por.taroba.status, "feito");
  assert.ok(por.taroba.desc.indexOf("1 de 4") === 0);
});

test("roteiro do mês: emitiu → conferir números; janela de repasse aparece e enviado marca feito", () => {
  const r = I.roteiroMes({ dia: 7, mesNome: "dezembro", fat: { total: 12, vencidos: 0, semNota: ["Arfix"] }, antesN: 0,
    aliquotaDoMes: true, merc: { janela: true, rotulo: "novembro", enviado: true },
    vaapty: { janela: true, temBase: true, rotulo: "novembro", enviado: false }, taroba: { lancadas: 0, unidades: 4 } });
  const por = Object.fromEntries(r.map((x) => [x.id, x]));
  assert.equal(por.notas.status, "feito");
  assert.equal(por.semnota.status, "fazer");
  assert.equal(por.merc.status, "feito");
  assert.equal(por.vaapty.status, "fazer");
});

test("roteiro do mês: Vaapty sem base no mês não aparece", () => {
  const r = I.roteiroMes({ dia: 26, mesNome: "dezembro", fat: { total: 12, vencidos: 0, semNota: [] }, antesN: 0,
    aliquotaDoMes: true, merc: { janela: true, rotulo: "dezembro", enviado: false },
    vaapty: { janela: true, temBase: false, rotulo: "dezembro", enviado: false }, taroba: { lancadas: 4, unidades: 4 } });
  assert.equal(r.filter((x) => x.id === "vaapty").length, 0);
  assert.equal(r.filter((x) => x.id === "merc")[0].status, "fazer");
});

test("roteiro do dia: etapa feita aparece no dia e some no dia seguinte", () => {
  const passos = [{ id: "aliq", status: "feito" }, { id: "notas", status: "fazer" }, { id: "cobranca", status: "feito" }, { id: "taroba", status: "info" }];
  // 1º dia: tudo que está feito é visto pela primeira vez → aparece marcado e ganha a data
  const d1 = I.roteiroDoDia(passos, {}, "2026-12-06");
  assert.deepEqual(d1.passos.map((p) => p.id), ["aliq", "notas", "cobranca", "taroba"]);
  assert.deepEqual(d1.feitos, { aliq: "2026-12-06", cobranca: "2026-12-06" });
  assert.equal(d1.saiu, 0);
  // dia seguinte: as feitas saem, o que falta e o calendário ficam
  const d2 = I.roteiroDoDia(passos, d1.feitos, "2026-12-07");
  assert.deepEqual(d2.passos.map((p) => p.id), ["notas", "taroba"]);
  assert.equal(d2.saiu, 2);
  // a cobrança volta a ter vencido → reaparece e perde a data; ao resolver de novo, aparece como feita naquele dia
  const comVencido = passos.map((p) => (p.id === "cobranca" ? { id: "cobranca", status: "fazer" } : p));
  const d3 = I.roteiroDoDia(comVencido, d2.feitos, "2026-12-08");
  assert.ok(d3.passos.some((p) => p.id === "cobranca"));
  assert.equal(d3.feitos.cobranca, undefined);
  const d4 = I.roteiroDoDia(passos, d3.feitos, "2026-12-09");
  assert.ok(d4.passos.some((p) => p.id === "cobranca" && p.status === "feito"), "feita hoje aparece hoje");
});

test("roteiro: a cobrança leva os nomes e o destino (não precisa repetir embaixo)", () => {
  const r = I.roteiroMes({ dia: 8, mesNome: "dezembro", fat: { total: 5, vencidos: 0, semNota: [] }, antesN: 2,
    vencNomes: ["Arfix (novembro)", "LMK (novembro)"], irVenc: "fatmes:2026-11" });
  const c = r.find((p) => p.id === "cobranca");
  assert.equal(c.status, "fazer");
  assert.equal(c.ir, "fatmes:2026-11");
  assert.match(c.desc, /Arfix \(novembro\), LMK \(novembro\)/);
});

test("abertos de meses anteriores: mesma regra do aviso antigo (qualquer idade, vencido ou aguardando)", () => {
  const em = {
    "a|2026-11": { paymentId: "p1", pg: "vencido", cliente: "Arfix", boleto: 600 },
    "b|2026-06": { paymentId: "p2", pg: "pendente", cliente: "Antiga", boleto: 300 },     // mais de 3 meses e ainda "aguardando"
    "c|2026-11": { paymentId: "p3", pg: "pago", cliente: "Pagou" },
    "d|2026-11": { paymentId: "p4", pg: "vencido", pgManual: true, cliente: "Baixa manual" },
    "e|2026-11": { pg: "vencido", cliente: "Sem boleto" },                                 // só nota, sem paymentId
    "f|2026-12": { paymentId: "p6", pg: "vencido", cliente: "Mês atual" },
  };
  const r = I.abertosAnteriores(em, "2026-12");
  assert.deepEqual(r.map((x) => x.cliente), ["Antiga", "Arfix"]);
  assert.equal(r[1].valor, 600);
});
