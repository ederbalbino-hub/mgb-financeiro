// Nota avulsa direto no lead (15/12/2026, Eder): venda única, sem contrato e sem despesa.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const { extrair } = require("./apoio/index-funcoes.cjs");

const c = { String, Number, Math };
vm.createContext(c);
vm.runInContext(["leadAvulsaLer", "leadAvulsaSituacao"].map(extrair).join("\n"), c);

test("nota avulsa exige valor, descrição e mês", () => {
  const ok = c.leadAvulsaLer(" Locução de campanha ", "2026-12", 600);
  assert.equal(ok.ok, true);
  assert.equal(ok.dados.desc, "Locução de campanha");
  assert.equal(ok.dados.mes, "2026-12");
  assert.equal(ok.dados.valor, 600);
  const ruim = c.leadAvulsaLer("", "2026-13", 0);
  assert.equal(ruim.ok, false);
  assert.equal(ruim.falta.length, 3);
  assert.equal(c.leadAvulsaLer("x", "", 10).falta[0], "o mês da nota");
});

test("situação: já lançada não lança de novo; cliente com contrato não aceita avulsa", () => {
  assert.equal(c.leadAvulsaSituacao(null), "");
  assert.equal(c.leadAvulsaSituacao({ nome: "A", estagio: "novo" }), "");
  // marcada mas ainda sem lançamento (ou o lançamento falhou): pode tentar de novo
  assert.equal(c.leadAvulsaSituacao({ avulsa: { desc: "x" }, estagio: "fechado", itemCriado: null }), "");
  // Rádio Moinho grava itemCriado = nome ao fechar: isso NÃO pode valer como "lançada"
  assert.equal(c.leadAvulsaSituacao({ avulsa: { desc: "x" }, estagio: "fechado", itemCriado: "A" }), "");
  assert.equal(c.leadAvulsaSituacao({ avulsa: { desc: "x", item: "Venda avulsa · A #3" }, itemCriado: "Venda avulsa · A #3" }), "lancada");
  assert.equal(c.leadAvulsaSituacao({ itemCriado: "Loja A" }), "bloqueada");
  assert.equal(c.leadAvulsaSituacao({ estagio: "fechado", itemCriado: null }), ""); // fechado sem cadastro: pode trocar o contrato por nota avulsa
  assert.equal(c.leadAvulsaSituacao({ estagio: "proposta", itemCriado: "None" }), "");
});
