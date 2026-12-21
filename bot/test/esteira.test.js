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

test("funil aberto: valor × chance da etapa, a partir do mês seguinte ao retorno; perdido não conta", () => {
  const r = E.montar(2027, [], [
    { id: 6, nome: "Sapiranga", produto: "vaapty", estagio: "negociando", valor: 200, lembrete: "2027-01-07T10:00" },
    { id: 7, nome: "Atrasado", produto: "elev", estagio: "novo", valor: 1000, lembrete: "2026-10-13" },
    { id: 8, nome: "Perdido", produto: "elev", estagio: "perdido", valor: 900 },
    { id: 9, nome: "Italac", produto: "taroba", estagio: "contatado", valor: 217000 },
  ], "2026-12");
  const s = r.previstas.find((x) => x.nome === "Sapiranga");
  assert.equal(s.inicio, "2027-02");
  assert.deepEqual(s.v.slice(0, 3), [0, 100, 100]);
  assert.equal(r.previstas.find((x) => x.nome === "Atrasado").inicio, "2027-01");   // retorno vencido: conta do mês que vem
  assert.equal(r.previstas.length, 2);
  assert.deepEqual(r.semDados.abertos, ["Italac"]);
  assert.equal(E.total(r.totFechado), 0);   // funil aberto nunca entra no fechado
});

test("fim de contrato no ano: marca o último mês só quando acaba antes de dezembro", () => {
  assert.equal(E.fimNoAno([100, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 1);
  assert.equal(E.fimNoAno([100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100]), -1);
  assert.equal(E.fimNoAno([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), -1);
});

test("permuta não entra como dinheiro, nem fechada nem no funil aberto", () => {
  const r = E.montar(2027, [], [
    { id: 1, nome: "Permuta F", produto: "elev", estagio: "fechado", valor: 500, formaPg: "permuta", contrato: { inicio: "2027-01-01", meses: 12, paga: "2027-01" } },
    { id: 2, nome: "Permuta A", produto: "elev", estagio: "negociando", valor: 500, formaPg: "permuta" },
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
  const r = E.agruparMercadao(linhas, ["RAZ"], cad, 2027);
  const merc = r.filter((l) => l.mod === "mercadao");
  assert.deepEqual(merc.map((l) => l.nome), ["Mercadão Prochet", "Raz", "Chinelaria e Yellow Hand", "Loja Nova"]);
  assert.equal(r.find((l) => l.nome === "Leo Cosméticos").mod, "radio");
  assert.equal(E.total(merc.find((l) => l.nome === "Loja Nova").v), 600);
  const soma = (L) => L.reduce((a, l) => a + E.total(l.v), 0);
  assert.equal(soma(r), soma(linhas) + 600);   // só a loja que não era item entra a mais
});
