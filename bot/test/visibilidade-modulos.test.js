// Aba antiga do hub (sem o módulo novo) não pode apagar o módulo que já está no banco (09/12/2026, Rede Massa).
import test from "node:test";
import assert from "node:assert/strict";
import { mesclarGravacao, manterModulosDoBanco } from "../lib/visibilidade.js";

test("módulo que existe no banco e não veio no envio é mantido", () => {
  const atual = { rec: { taroba: { A: { "2026-11": 10 } }, massa: { "TV Iguaçu": { "2026-11": 2300.74 } } }, moduleItems: { taroba: ["A"], massa: ["TV Iguaçu"] } };
  const enviado = { rec: { taroba: { A: { "2026-11": 99 } } }, moduleItems: { taroba: ["A", "B"] } };
  const { doc, mudou } = mesclarGravacao(atual, enviado, "admin");
  assert.equal(mudou, true);
  assert.equal(doc.rec.taroba.A["2026-11"], 99);
  assert.deepEqual(doc.rec.massa, atual.rec.massa);
  assert.deepEqual(doc.moduleItems, { taroba: ["A", "B"], massa: ["TV Iguaçu"] });
});

test("envio completo passa como veio; outras seções não são tocadas", () => {
  const env = { taroba: {}, massa: { X: {} } };
  assert.equal(manterModulosDoBanco("rec", { taroba: { A: 1 }, massa: { Y: 1 } }, env), env);
  const leads = { a: 1 };
  assert.equal(manterModulosDoBanco("clientesInfo", { massa: {} }, leads), leads);
  assert.deepEqual(manterModulosDoBanco("rec", null, env), env);
});
