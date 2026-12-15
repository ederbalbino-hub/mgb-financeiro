// Rede Massa tem alíquota própria (15/12/2026, contador): ISS 2,01% na nota e Simples 6%; o resto segue a alíquota geral.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const { extrair } = require("./apoio/index-funcoes.cjs");

function ctx(recMassa) {
  const c = { notaConfig: { aliquotaMes: 2.51, simplesMes: 7.87 }, Number, Object, Math,
    FISCAL_MOD: { massa: { iss: 2.01, simples: 6 } }, FAT_MOD_MENSAL: { "Tarobá": "taroba", "Rede Massa": "massa" },
    recModMes: (mid) => (mid === "massa" ? recMassa : 0) };
  vm.createContext(c);
  vm.runInContext(["fFatModMensal", "fFatAliqIss", "fFatBoleto", "impostoSimples", "impostoAliq", "impostoDoMes"].map(extrair).join("\n"), c);
  return c;
}

test("nota da Rede Massa usa 2,01%; os outros usam a alíquota do mês", () => {
  const c = ctx(0);
  assert.equal(c.fFatAliqIss({ hubMod: "massa" }), 2.01);
  assert.equal(c.fFatAliqIss({ modulo: "Rede Massa" }), 2.01);
  assert.equal(c.fFatAliqIss({ hubMod: "taroba", modulo: "Tarobá" }), 2.51);
  assert.equal(c.fFatAliqIss({ modulo: "TV Interna" }), 2.51);
  // TV Cidade (Londrina retém): 941,08 − 2,01% = 922,16
  assert.equal(c.fFatBoleto({ valor: 941.08, issRetido: true, modo: "ambos", hubMod: "massa" }), 922.16);
});

test("Simples do mês: Rede Massa a 6%, resto na alíquota geral", () => {
  const c = ctx(1000);
  assert.ok(Math.abs(c.impostoDoMes(2026, 11, 3000) - (2000 * 0.0787 + 1000 * 0.06)) < 1e-9);
  assert.ok(Math.abs(ctx(0).impostoDoMes(2026, 11, 3000) - 3000 * 0.0787) < 1e-9);
  // receita oficial menor que a da Massa: nunca passa do total
  assert.ok(Math.abs(c.impostoDoMes(2026, 11, 500) - 500 * 0.06) < 1e-9);
});
