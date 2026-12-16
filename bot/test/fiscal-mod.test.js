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

test("Tela Vertical: imposto das notas (dez/2026 em diante) e repasse só sobre o recebido (nov/2026 em diante)", () => {
  const { novoCtx } = require("./apoio/index-funcoes.cjs");
  const hoje = new Date(2026, 11, 15); // 15/12/2026
  const c = novoCtx({ notaConfig: { aliquotaMes: 2.51, simplesMes: 7.87 },
    anunciantes: [{ id: 1, nome: "A", valor: 1000, meses: 12, inicio: "2026-10", telas: ["Uptown"] }, { id: 2, nome: "LMK", valor: 400, meses: 12, inicio: "2026-10", telas: ["Uptown"] }],
    rec: { elev: { Uptown: { valor: 1400, inicio: "2026-10", meses: 12 } } },
    recPagamentos: { elev: { A: { "2026-10": { pago: true, fonte: "asaas" }, "2026-11": { pago: true, fonte: "manual" } }, LMK: { "2026-11": { pago: false, asaas: { st: "pendente" } } } } } });
  assert.equal(c.elevImpostoMes(2026, 10, 1000), 0);        // novembro: sem imposto
  assert.equal(c.elevImpostoMes(2026, 11, 1000), 78.7);     // dezembro: Simples 7,87%
  // outubro: regra antiga — ninguém é descontado, mesmo sem pagamento registrado
  assert.equal(c.elevAbertosMes(2026, 9, hoje).atrasado, 0);
  // novembro (mês encerrado): a LMK não pagou → sai da sobra
  const n = c.elevMesResumo(2026, 10, hoje);
  assert.equal(n.atrasado, 400);
  assert.equal(n.imposto, 0);
  assert.equal(n.resultado, n.rec - 400 - n.desp);
  // dezembro (mês aberto): A pagou; LMK ainda no prazo → não desconta, fica "a receber"
  const d = c.elevMesResumo(2026, 11, hoje);
  assert.equal(d.atrasado, 0);
  assert.equal(d.aReceber, 400);
  assert.equal(d.recebido, d.rec - 400);
  assert.equal(d.resultado, d.rec - d.desp - d.imposto);
  // boleto vencido no mês aberto já desconta
  c.recPagamentos.elev.LMK["2026-11"].asaas.st = "vencido";
  assert.equal(c.elevMesResumo(2026, 11, hoje).atrasado, 400);
  // inadimplência acumulada até dezembro: LMK de novembro e de dezembro
  assert.equal(c.elevInadimplentes(2026, 11, hoje).map((x) => x.cliente + (x.mes + 1)).join(","), "LMK11,LMK12");
  // pagou novembro depois: volta para a sobra
  c.recPagamentos.elev.LMK["2026-10"] = { pago: true, fonte: "manual" };
  assert.equal(c.elevMesResumo(2026, 10, hoje).atrasado, 0);
});
