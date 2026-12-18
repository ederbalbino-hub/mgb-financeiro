// Números da rede no relatório da Vaapty (18/12/2026): pontos ativos, Tela Vertical por dia e crescimento só com histórico.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const { novoCtx, extrair, REPO } = require("./apoio/index-funcoes.cjs");
const TV_REDE = require(REPO + "/telavertical/rede-tela-vertical.js");

function ctx(db, rede, rec) {
  const c = novoCtx({ db, rec: rec || {}, TV_REDE, tvRedeHub: () => rede });
  vm.runInContext(extrair("mgbRedeNumeros"), c);
  return c;
}
const REDE = [
  { tipo: "residencial", pessoas: 1000, telas: 5 },
  { tipo: "comercial", pessoas: 30000, telas: 2 },
];
const L = (d, f, q, dataInicio, dataFim) => ({ t: "Recorrente", d, f, q, dataInicio, dataFim });

test("conta pontos pelas licenças (1 contrato pode ter várias lojas) e a Tela Vertical por dia", () => {
  const c = ctx({
    radio: { "Leo Cosméticos": [L("Sistema", "Listen", 28, "2026-06"), L("Sistema", "Listen", 31, "2026-10")],
             "Rádio Vaapty": [L("Radio Boss", "Radio Boss", 2, "2026-06")] },
    mb: { "Calçadão": [L("Sistema TV", "", 1, "2026-10"), L("Rádio", "", 1, "2026-10")] },
    tv: { "Santarém": [L("Sistema TV", "", 7, "2026-06")], "Encerrada": [L("Sistema TV", "", 3, "2026-06", "2026-09")] },
    vaapty: { "Vaapty JK": [L("4yousee", "", 1, "2026-08")] },
    elev: { "Lagoa Dourada": [L("Sistema TV", "", 7, "2026-06")] },
  }, REDE);
  const n = c.mgbRedeNumeros(2026, 11, { fluxoLoja: 40, unidades: 1 });
  assert.equal(n.radio, 32);                              // 31 do Léo + 1 da MB; Radio Boss não é ponto
  assert.equal(n.tv, 9); assert.equal(n.vaapty, 1);       // 1 MB + 7 Santarém + 1 Vaapty; a encerrada e o elevador ficam fora
  assert.equal(n.pontos, 41); assert.equal(n.telas, 7); assert.equal(n.total, 48); assert.equal(n.condos, 2);
  assert.equal(n.pessoasDia, 2000);                       // 1.000 moradores + 30.000/30
  assert.equal(n.impactosDia, Math.round((1000 * 1.2 * 3.5 * 30 + 30000 * 2) / 30));
  assert.equal(n.pontosAntes, 38);                        // junho: 28 + 7 + 3
  assert.equal(n.cresceu, true); assert.equal(n.rotAntes, "junho/2026"); assert.equal(n.fluxoLojas, 40);
});

test("sem licença no mês de comparação não afirma crescimento; sem fluxo não mostra clientes", () => {
  const c = ctx({ vaapty: { "Vaapty JK": [L("4yousee", "", 1, "2026-11")] } }, REDE);
  const n = c.mgbRedeNumeros(2026, 11);
  assert.equal(n.pontos, 1); assert.equal(n.pontosAntes, 0); assert.equal(n.cresceu, false); assert.equal(n.fluxoLojas, 0);
});

test("contrato encerrado sai da contagem mesmo com a licença ainda lançada", () => {
  const db = { tv: { "Emagrecentro": [L("Sistema TV", "", 1, "2026-06"), L("Rádio", "", 1, "2026-10")], "Santarém": [L("Sistema TV", "", 7, "2026-06")] } };
  const rec = { tv: { "Emagrecentro": { valor: 500, inicio: "2026-07", meses: 5 }, "Santarém": { valor: 2450, inicio: "2026-06", meses: 120 } } };
  const c = ctx(db, REDE, rec);
  assert.equal(c.mgbRedeNumeros(2026, 10).pontos, 9);     // novembro: último mês do contrato, ainda conta
  assert.equal(c.mgbRedeNumeros(2026, 11).pontos, 7);     // dezembro: acabou
});
