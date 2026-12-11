// Notas do Léo: o status vem do Asaas pela referência (loja + mês), mesmo sem invoiceId salvo no hub (10/12/2026).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const { extrair } = require("./apoio/index-funcoes.cjs");

function ctx(leoUnidades) {
  const c = { leoUnidades };
  vm.createContext(c);
  vm.runInContext(extrair("fLeoAplicarRefs"), c);
  return c;
}
const u = (id, status, invoiceId) => ({ id, status, invoiceId: invoiceId || null, pdfUrl: null, erro: null });
const ref = (id, status, extra) => ({ invoice: { id, status, numero: "1", pdfUrl: "pdf-" + id, ...extra } });

test("pendente sem id e emitindo viram emitida quando o Asaas já autorizou", () => {
  const l = [u("leo-901", "pendente"), u("leo-902", "emitindo", "i2"), u("leo-903", "pendente"), u("leo-904", "pendente")];
  const c = ctx(l);
  const n = c.fLeoAplicarRefs({
    "leo-leo-901-Dez/2026": ref("i1", "AUTHORIZED"),
    "leo-leo-902-Dez/2026": ref("i2", "AUTHORIZED"),
    "leo-leo-903-Dez/2026": ref("i3", "SCHEDULED"),
    "leo-leo-904-Nov/2026": ref("i4", "AUTHORIZED"), // outro mês não conta
  }, "Dez/2026");
  assert.equal(n, 3);
  assert.deepEqual(l.map((x) => x.status), ["emitida", "emitida", "emitindo", "pendente"]);
  assert.equal(l[0].invoiceId, "i1");
  assert.equal(l[0].pdfUrl, "pdf-i1");
  assert.equal(l[2].invoiceId, "i3");
  assert.equal(c.fLeoAplicarRefs({ "leo-leo-901-Dez/2026": ref("i1", "AUTHORIZED") }, "Dez/2026"), 0); // repetir não muda nada
});

test("não rebaixa enviada nem emitida; cancelada é ignorada; erro aparece", () => {
  const l = [u("a", "enviada", "x"), u("b", "emitida", "y"), u("c", "pendente"), u("d", "emitindo", "z")];
  const c = ctx(l);
  c.fLeoAplicarRefs({
    "leo-a-Dez/2026": ref("x2", "SCHEDULED"),
    "leo-b-Dez/2026": ref("y", "SYNCHRONIZED"),
    "leo-c-Dez/2026": ref("k", "CANCELED"),
    "leo-d-Dez/2026": ref("z", "ERROR"),
  }, "Dez/2026");
  assert.deepEqual(l.map((x) => x.status), ["enviada", "emitida", "pendente", "erro"]);
  assert.equal(l[0].invoiceId, "x");
  assert.ok(l[3].erro);
});
