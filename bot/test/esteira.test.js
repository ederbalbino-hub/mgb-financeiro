// Regras da Esteira de previsão de vendas (esteira.js, na raiz do repositório).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const E = require("../../esteira.js");

test("espalhar: valor mensal cai nos meses certos e atravessa a virada do ano", () => {
  assert.deepEqual(E.espalhar("2026-11", 4, 100, 2026), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 100, 100]);
  assert.deepEqual(E.espalhar("2026-11", 4, 100, 2027), [100, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(E.total(E.espalhar("2027-01", 12, 250, 2027)), 3000);
  assert.equal(E.total(E.espalhar("", 12, 250, 2027)), 0);
  assert.equal(E.total(E.espalhar("2027-01", 0, 250, 2027)), 0);
});

test("fechado no funil sem cadastro entra pelo contrato do lead; com cadastro sai (a receita cadastrada assume)", () => {
  const lead = { id: 1, nome: "Ótica", produto: "radio", estagio: "fechado", valor: 250, itemCriado: null, contrato: { inicio: "2026-12-15", meses: 12, paga: "2027-01" } };
  const r = E.montar(2027, [{ mod: "radio", nome: "Leo", v: [1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000] }], [lead], "2026-12");
  assert.equal(r.pendentes.length, 1);
  assert.equal(E.total(r.totPendente), 3000);
  assert.equal(E.total(r.totFechado), 15000);
  const depois = E.montar(2027, [], [{ ...lead, itemCriado: "Ótica" }], "2026-12");
  assert.equal(depois.pendentes.length, 0);
  assert.equal(E.total(depois.totFechado), 0);
});

test("fechado sem valor mensal ou sem meses (Tarobá, condomínio, lead antigo) é avisado e fica fora da conta", () => {
  const r = E.montar(2027, [], [
    { id: 2, nome: "Tirol", produto: "taroba", estagio: "fechado", valor: 380000 },
    { id: 3, nome: "Neo Ville", produto: "condo", estagio: "fechado", valor: 0, contrato: { inicio: "2026-11-01", meses: 36 } },
    { id: 4, nome: "Antigo", produto: "radio", estagio: "fechado", valor: 100 },
    { id: 5, nome: "Avulsa", produto: "radio", estagio: "fechado", valor: 600, avulsa: { mes: "2026-12" } },
  ], "2026-12");
  assert.deepEqual(r.semDados.fechados, ["Tirol", "Neo Ville", "Antigo"]);
  assert.equal(E.total(r.totFechado), 0);
});

test("previsão para entrar: lead quente pelo valor cheio nos meses da proposta; três leituras por mês", () => {
  const cem = (n) => Array.from({ length: 12 }, () => n);
  const r = E.montar(2027, [{ mod: "radio", nome: "Leo", v: cem(1000) }], [
    { id: 6, nome: "Sapiranga", produto: "vaapty", estagio: "negociando", valor: 200, proposta: { inicio: "2027-03", meses: 6 } },
    { id: 7, nome: "Sem proposta", produto: "elev", estagio: "negociando", valor: 1000 },
    { id: 8, nome: "Perdido", produto: "elev", estagio: "perdido", valor: 900 },
    { id: 9, nome: "Tirol", produto: "taroba", estagio: "negociando", valor: 380000, proposta: { inicio: "2027-01", meses: 12 } },
    { id: 10, nome: "Frio A", produto: "elev", estagio: "novo", valor: 4500 },
    { id: 11, nome: "Frio B", produto: "elev", estagio: "contatado", valor: 500 },
    { id: 12, nome: "Atrasado", produto: "elev", estagio: "negociando", valor: 300, proposta: { inicio: "2026-11", meses: 12 } },
    { id: 13, nome: "Fechou em fev", produto: "radio", estagio: "fechado", valor: 250, itemCriado: "X", fechadoEm: "2027-02-10" },
  ], "2026-12");
  assert.deepEqual(r.previstas.map((x) => x.nome), ["Sapiranga", "Atrasado"]);
  assert.deepEqual(r.previstas[0].v.slice(0, 9), [0, 0, 200, 200, 200, 200, 200, 200, 0]);   // valor cheio, sem porcentagem
  assert.equal(r.previstas[1].atrasada, true);
  assert.deepEqual(r.semProposta, ["Sem proposta"]);
  assert.deepEqual(r.semDados.abertos, ["Tirol"]);
  assert.deepEqual({ ...r.frios }, { n: 2, mensal: 5000 });
  assert.equal(r.totFechado[2], 1000);
  assert.equal(r.totPrevisto[2], 500);          // 200 + 300
  assert.equal(r.totTotal[2], 1500);
  assert.equal(r.totTotal[11], 1000);           // dez: Sapiranga acabou em ago, Atrasado em out
  assert.deepEqual([r.novasN[1], r.novas[1]], [1, 250]);
});

test("fim de contrato no ano: marca o último mês só quando acaba antes de dezembro", () => {
  assert.equal(E.fimNoAno([100, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 1);
  assert.equal(E.fimNoAno([100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100]), -1);
  assert.equal(E.fimNoAno([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), -1);
});

test("permuta não entra como dinheiro, nem fechada nem no funil aberto", () => {
  const r = E.montar(2027, [], [
    { id: 1, nome: "Permuta F", produto: "elev", estagio: "fechado", valor: 500, formaPg: "permuta", contrato: { inicio: "2027-01-01", meses: 12, paga: "2027-01" } },
    { id: 2, nome: "Permuta A", produto: "elev", estagio: "negociando", valor: 500, formaPg: "permuta", proposta: { inicio: "2027-01", meses: 12 } },
  ], "2026-12");
  assert.equal(E.total(r.totFechado) + E.total(r.totPrevisto), 0);
  assert.deepEqual([r.semDados.fechados, r.semDados.abertos], [["Permuta F"], ["Permuta A"]]);
});

test("Rádio Mercadão: local + lojas num grupo só, sem contar duas vezes a loja que já é item da rádio", () => {
  const cem = [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100];
  const linhas = [
    { mod: "radio", nome: "Mercadão Prochet", v: cem.map(() => 950) },
    { mod: "radio", nome: "Raz", v: cem },
    { mod: "radio", nome: "Chinelaria e Yellow Hand", v: cem },
    { mod: "radio", nome: "Leo Cosméticos", v: cem.map(() => 8448) },
  ];
  const cad = { "chinelaria e yellow hand": { valorMensal: 100, inicio: "2026-11", meses: 12 }, "Loja Nova": { valorMensal: 100, inicio: "2027-03", meses: 6 } };
  linhas.push({ mod: "radio", nome: "Odebrecht", v: cem }, { mod: "radio", nome: "Andrea Rocha (pago e repassado ago a jan", v: cem }, { mod: "radio", nome: "Ótica Atual - Cambé", v: cem });
  const lista = E.agruparMercadao(linhas, [], {}, 2027);   // lojas conhecidas do Mercadão, mesmo sem grade nem cadastro
  assert.deepEqual(lista.filter((l) => l.mod === "mercadao").map((l) => l.nome), ["Mercadão Prochet", "Raz", "Chinelaria e Yellow Hand", "Odebrecht", "Andrea Rocha (pago e repassado ago a jan"]);
  linhas.length = 4;
  const r = E.agruparMercadao(linhas, ["RAZ"], cad, 2027);
  const merc = r.filter((l) => l.mod === "mercadao");
  assert.deepEqual(merc.map((l) => l.nome), ["Mercadão Prochet", "Raz", "Chinelaria e Yellow Hand", "Loja Nova"]);
  assert.equal(r.find((l) => l.nome === "Leo Cosméticos").mod, "radio");
  assert.equal(E.total(merc.find((l) => l.nome === "Loja Nova").v), 600);
  const soma = (L) => L.reduce((a, l) => a + E.total(l.v), 0);
  assert.equal(soma(r), soma(linhas) + 600);   // só a loja que não era item entra a mais
});

test("sem dobro: loja com parêntese no nome x cadastro; quente que já é cliente não soma na previsão (revisão 22/12)", () => {
  const cem = Array.from({ length: 12 }, () => 100);
  const r = E.agruparMercadao([{ mod: "radio", nome: "Andrea Rocha (pago e repassado ago a jan", v: cem }], [], { "Andrea Rocha": { valorMensal: 100, inicio: "2027-01", meses: 12 } }, 2027);
  assert.equal(r.length, 1);
  const m = E.montar(2027, [{ mod: "radio", nome: "Leo", v: cem }], [{ id: 1, nome: "Leo", produto: "radio", estagio: "negociando", valor: 250, itemCriado: "Leo", proposta: { inicio: "2027-01", meses: 12 } }], "2026-12");
  assert.equal(m.totPrevisto[0], 0);
  assert.deepEqual(m.jaClientes, ["Leo"]);
});

test("Arel fica na Rádio Interna mesmo estando na grade ou no cadastro do Mercadão; a fonte da linha acompanha (22/12)", () => {
  const v = E.espalhar("2027-01", 12, 100, 2027);
  const linhas = [
    { mod: "radio", nome: "Arel", v, src: { tipo: "rec", mod: "radio", item: "Arel" } },
    { mod: "radio", nome: "Raz", v, src: { tipo: "rec", mod: "radio", item: "Raz" } },
  ];
  const out = E.agruparMercadao(linhas, ["Arel", "Raz"], { Arel: { inicio: "2027-01", meses: 12, valorMensal: 100 } }, 2027);
  assert.deepEqual(out.map((l) => l.mod + ":" + l.nome), ["radio:Arel", "mercadao:Raz"]);
  assert.deepEqual(out[1].src, { tipo: "rec", mod: "radio", item: "Raz" });
  assert.deepEqual(E.montar(2027, out, [], "2027-01").fechadas[1].src, { tipo: "rec", mod: "radio", item: "Raz" });
});
