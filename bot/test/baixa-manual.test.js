// Baixa manual pela Visão Receita precisa valer no aviso de "boleto vencido" (10/12/2026, caso Vaapty JK).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const { extrair } = require("./apoio/index-funcoes.cjs");

function ctx(recPagamentos, fatEmissoes) {
  const c = { recPagamentos, fatEmissoes, Object, String, fNormNome: (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "") };
  vm.createContext(c);
  vm.runInContext(["recPagKey", "fFatPgManualConferir", "fFatEmissaoDoCliente"].map(extrair).join("\n"), c);
  return c;
}

test("baixa manual marca a emissão vencida; quem não pagou continua vencido", () => {
  const em = {
    "hub-radio-vaaptyjklondrina|2026-11": { paymentId: "p1", pg: "vencido" },
    "hub-vaapty-vaaptyjklondrina|2026-12": { paymentId: "p2", pg: "pendente" },
    "lmk|2026-11": { paymentId: "p3", pg: "vencido" },
  };
  const c = ctx({
    radio: { "Vaapty JK - Londrina": { "2026-10": { pago: true, fonte: "manual" } } },
    vaapty: { "Vaapty JK - Londrina": { "2026-11": { pago: false, fonte: "asaas" } } },
    tv: { "LMK": { _default: { fatId: "lmk" }, "2026-10": { pago: false, fonte: "asaas" } } },
  }, em);
  assert.equal(c.fFatPgManualConferir(), 1);
  assert.equal(em["hub-radio-vaaptyjklondrina|2026-11"].pgManual, true);
  assert.equal(em["hub-vaapty-vaaptyjklondrina|2026-12"].pgManual, undefined);
  assert.equal(em["lmk|2026-11"].pgManual, undefined);
  assert.equal(c.fFatPgManualConferir(), 0);
  assert.equal(c.fFatEmissaoDoCliente("radio", "Vaapty JK - Londrina", "2026-10"), em["hub-radio-vaaptyjklondrina|2026-11"]);
});

test("cobrança de várias lojas só é marcada quando todas estão pagas", () => {
  const em = { "mb|2026-11": { paymentId: "p", pg: "vencido" } };
  const rp = { mb: { A: { _default: { fatId: "mb" }, "2026-10": { pago: true, fonte: "manual" } }, B: { _default: { fatId: "mb" } } } };
  const c = ctx(rp, em);
  assert.equal(c.fFatPgManualConferir(), 0);
  rp.mb.B["2026-10"] = { pago: true, fonte: "manual" };
  assert.equal(c.fFatPgManualConferir(), 1);
});
