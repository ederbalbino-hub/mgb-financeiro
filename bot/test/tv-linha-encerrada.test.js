// Card do condomínio (Tela Vertical): despesa mensal que já terminou aparece como encerrada (14/12/2026, licença de R$ 70).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const { extrair } = require("./apoio/index-funcoes.cjs");

const c = { MESES: ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"], mesLocal: () => "2026-12", Math, String };
vm.createContext(c);
vm.runInContext(["tvLinhaFim", "tvLinhaEncerrada", "tvLinhaLabel", "fmtMes"].map(extrair).join("\n"), c);

test("licença antiga (jun–set) é encerrada; a nova (out, 12 meses) vale", () => {
  const antiga = { t: "Recorrente", d: "Sistema TV", q: 5, u: 70, dataInicio: "2026-06", mesesRec: 4 };
  const nova = { t: "Recorrente", d: "Sistema TV", q: 5, u: 39.56, dataInicio: "2026-10", mesesRec: 12 };
  assert.equal(c.tvLinhaFim(antiga), "2026-09");
  assert.equal(c.tvLinhaEncerrada(antiga), true);
  assert.match(c.tvLinhaLabel(antiga), /de Jun\/2026 a Set\/2026 · ENCERRADA/);
  assert.equal(c.tvLinhaFim(nova), "2027-09");
  assert.equal(c.tvLinhaEncerrada(nova), false);
  assert.match(c.tvLinhaLabel(nova), /12 meses desde Out\/2026/);
});

test("termina no mês atual ainda vale; parcelado quitado; à vista nunca encerra", () => {
  assert.equal(c.tvLinhaEncerrada({ t: "Recorrente", dataInicio: "2026-01", mesesRec: 12 }), false);
  assert.equal(c.tvLinhaEncerrada({ t: "Parcelado", dataInicio: "2026-08", nparc: 3 }), true);
  assert.match(c.tvLinhaLabel({ t: "Parcelado", dataInicio: "2026-08", nparc: 3 }), /QUITADO/);
  assert.equal(c.tvLinhaEncerrada({ t: "À vista", venc: "2026-03" }), false);
});
