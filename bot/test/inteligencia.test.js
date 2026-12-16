// Regras da aba 📊 Inteligência (inteligencia.js, na raiz do repositório).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const I = require("../../inteligencia.js");

test("atrasosPorModulo: conta por módulo, cliente único, e deixa o bureau de fora", () => {
  const meses = [
    [
      { modId: "mb", item: "Cliente B", pago: false, valor: 500 },
      { modId: "elev", item: "Anunciante A", pago: true, valor: 300 },
      { modId: "radioops", item: "Famiglia", pago: false, valor: 999 }, // bureau: fora
    ],
    [
      { modId: "mb", item: "Cliente B", pago: false, valor: 500 }, // mesmo cliente, outro mês
      { modId: "taroba", item: "Cliente C", pago: false, valor: 1000 },
    ],
  ];
  const r = I.atrasosPorModulo(meses);
  assert.equal(r.total, 3);
  const semItens = ({ itens, ...resto }) => resto; // a lista detalhada tem teste próprio
  assert.deepEqual(semItens(r.porMod.mb), { atrasadas: 2, valor: 1000, clientes: 1 });
  assert.deepEqual(semItens(r.porMod.taroba), { atrasadas: 1, valor: 1000, clientes: 1 });
  assert.equal(r.porMod.radioops, undefined);
  assert.equal(r.porMod.elev, undefined); // pago não é atraso
});

test("resumoLeads: condomínio fica fora; permuta conta no nº mas não em R$", () => {
  const leads = [
    { produto: "elev", estagio: "negociando", valor: 800 },
    { produto: "elev", estagio: "novo", valor: 400, formaPg: "permuta" },
    { produto: "elev", estagio: "fechado", valor: 900 },
    { produto: "elev", estagio: "perdido", valor: 100 },
    { produto: "condo", estagio: "novo", valor: 0 }, // oferta, não venda
    { produto: "mercadao", estagio: "contatado", valor: 139.9 },
  ];
  const r = I.resumoLeads(leads);
  assert.deepEqual(r.elev, { abertos: 2, abertosValor: 800, fechados: 1, perdidos: 1, criados: 4 });
  assert.equal(r.mercadao.abertos, 1);
  assert.equal(r.condo, undefined);
});

test("montarSaude: resultado total fecha com receita − despesa (empresa inclusa) e mercadão vira linha extra", () => {
  const mods = [
    { id: "mb", label: "MB — Móveis Brasília", icon: "🏪" },
    { id: "elev", label: "Tela Vertical", icon: "🛗" },
  ];
  const dados = {
    receita: { mb: 1000, elev: 600 },
    despesa: { mb: 200, elev: 100 },
    despesaEmpresa: 300,
    linhasMes: [
      { modId: "mb", item: "Cliente B", pago: true, valor: 1000 },
      { modId: "elev", item: "Anunciante A", pago: false, valor: 600 },
      { modId: "_manual", item: "Receita avulsa do mês", pago: false, valor: 250 }, // sem módulo
    ],
    atrasos: I.atrasosPorModulo([[{ modId: "mb", item: "Cliente B", pago: false, valor: 500 }]]),
    crm: I.resumoLeads([
      { produto: "elev", estagio: "novo", valor: 400 },
      { produto: "mercadao", estagio: "novo", valor: 139.9 },
    ]),
  };
  const s = I.montarSaude(mods, dados);
  assert.equal(s.linhas.length, 2);
  const mb = s.linhas[0];
  assert.equal(mb.resultado, 800);
  assert.equal(mb.atrasadas, 1);
  assert.equal(mb.ticket, 1000);
  assert.equal(s.linhas[1].crm.abertos, 1);
  assert.equal(s.soltas.receita, 250); // avulsa/manual não some
  assert.deepEqual(s.extras.map((x) => x.id), ["mercadao"]);
  // total: 1000+600+250 − (200+100+300) = 1250
  assert.equal(s.total.receita, 1850);
  assert.equal(s.total.despesa, 600);
  assert.equal(s.total.resultado, 1250);
  assert.equal(s.total.clientes, 3);
  assert.equal(s.total.emAberto, 2);
});

test("radarContratos: janelas por fimKey, novos por iniKey, mensais fora do radar", () => {
  const ref = 2026 * 12 + 11; // dez/2026
  const c = (nome, iniKey, fimKey, meses) => ({ nome, origem: "Rádio Interna", valor: 100, meses, iniKey, fimKey });
  const lista = [
    c("Vence agora", ref - 11, ref, 12),
    c("Vence mês que vem", ref - 11, ref + 1, 12),
    c("Vence em 3", ref - 9, ref + 3, 12),
    c("Longe ainda", ref - 1, ref + 10, 12),
    c("Novo do mês", ref, ref + 11, 12),
    c("Encerrou mês passado", ref - 12, ref - 1, 12),
    c("Anunciante mensal", ref, ref, 1), // tácita: só no contador
  ];
  const r = I.radarContratos(lista, ref);
  assert.deepEqual(r.esteMes.map((x) => x.nome), ["Vence agora"]);
  assert.deepEqual(r.proxMes.map((x) => x.nome), ["Vence mês que vem"]);
  assert.deepEqual(r.em2a3.map((x) => x.nome), ["Vence em 3"]);
  assert.deepEqual(r.novos.map((x) => x.nome), ["Novo do mês"]);
  assert.deepEqual(r.encerrados.map((x) => x.nome), ["Encerrou mês passado"]);
  assert.equal(r.mensais, 1);
});

test("barrasSaude: ordena por receita, Empresa por último, barras na mesma escala", () => {
  const b = I.barrasSaude([
    { id: "mb", label: "MB — Mercadão", icon: "🏪", receita: 3500, despesa: 626.58 },
    { id: "radio", label: "Rádio Interna", receita: 17224, despesa: 2903.44 },
    { id: "elev", label: "Tela Vertical", receita: 3066.67, despesa: 5842.94 },
    { id: "vazio", label: "Sem movimento", receita: 0, despesa: 0 },
  ], 6737.87);
  assert.deepEqual(b.map((x) => x.id), ["radio", "mb", "elev", "_empresa"]);
  assert.equal(b[0].pctRec, 100);
  assert.equal(b[1].nome, "MB");
  assert.equal(b[2].resultado < 0, true);
  assert.equal(b[3].pctRec, 0);
  assert.equal(b[3].pctDesp, Math.round(6737.87 / 17224 * 1000) / 10);
  assert.deepEqual(I.barrasSaude([], 0), []);
});

test("atrasosPorModulo: leva a lista com cliente, mês e valor (detalhe clicável, 08/12)", () => {
  const r = I.atrasosPorModulo(
    [[{ modId: "radio", item: "Loja A", pago: false, valor: 100 }, { modId: "radio", item: "Loja B", pago: true, valor: 50 }], [{ modId: "radio", item: "Loja A", pago: false, valor: 100 }]],
    null, [{ ano: 2026, mes: 7 }, { ano: 2026, mes: 8 }]);
  assert.equal(r.porMod.radio.atrasadas, 2);
  assert.deepEqual(r.porMod.radio.itens, [{ item: "Loja A", valor: 100, ano: 2026, mes: 7 }, { item: "Loja A", valor: 100, ano: 2026, mes: 8 }]);
});

test("comparaMeses: separa o que aumentou do que diminuiu e fecha o total", () => {
  const atual = { linhas: [{ id: "radio", label: "Rádio Interna — x", receita: 1200, despesa: 300 }, { id: "elev", label: "Tela Vertical", receita: 500, despesa: 450 }, { id: "tv", label: "TV", receita: 100, despesa: 0 }], soltas: { receita: 600 } };
  const ant = { linhas: [{ id: "radio", label: "Rádio Interna — x", receita: 1000, despesa: 300 }, { id: "elev", label: "Tela Vertical", receita: 700, despesa: 400 }, { id: "tv", label: "TV", receita: 100, despesa: 0 }], soltas: { receita: 0 } };
  const c = I.comparaMeses(atual, ant, 900, 1000);
  assert.deepEqual(c.total.receita, { de: 1800, para: 2400, delta: 600, pct: 33.3 });
  assert.equal(c.total.despesa.delta, -50);          // 700+1000 → 750+900
  assert.equal(c.total.resultado.delta, 650);
  assert.deepEqual(c.subiu.map((x) => [x.id, x.tipo, x.delta, x.bom]), [["_soltas", "receita", 600, true], ["radio", "receita", 200, true], ["elev", "despesa", 50, false]]);
  assert.deepEqual(c.caiu.map((x) => [x.id, x.tipo, x.delta, x.bom]), [["elev", "receita", -200, false], ["_empresa", "despesa", -100, true]]);
  assert.equal(c.porMod.tv.resultado.delta, 0);
  assert.equal(c.porMod.radio.nome, undefined);
  assert.equal(c.subiu[1].nome, "Rádio Interna");
  assert.equal(I.comparaMeses(atual, { linhas: [] }, 0, 0).total.receita.pct, null); // sem mês anterior não inventa %
});
