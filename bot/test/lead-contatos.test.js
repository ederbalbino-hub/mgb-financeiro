// Vários contatos no mesmo lead (14/12/2026): representante → gerente regional → marketing.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const { extrair } = require("./apoio/index-funcoes.cjs");

const c = { String, Set };
vm.createContext(c);
vm.runInContext(["leadContatosLimpar", "leadContatosErro", "leadContatoEsc", "leadContatosAnivOrfaos", "leadEmailsOk"].map(extrair).join("\n"), c);
const plano = (x) => JSON.parse(JSON.stringify(x));

test("limpa espaços e descarta linha vazia", () => {
  const r = plano(c.leadContatosLimpar([
    { nome: " Ana ", funcao: "Gerente regional", tel: "44 99838-0002", email: "", aniversario: "" },
    { nome: "", funcao: " ", tel: "", email: "", aniversario: "" },
    { nome: "Bia", funcao: "Marketing" },
  ]));
  assert.deepEqual(r, [
    { nome: "Ana", funcao: "Gerente regional", tel: "44 99838-0002", email: "", aniversario: "", anivEventId: null },
    { nome: "Bia", funcao: "Marketing", tel: "", email: "", aniversario: "", anivEventId: null },
  ]);
  assert.deepEqual(plano(c.leadContatosLimpar(undefined)), []);
});

test("valida telefone, e-mail e aniversário e aponta o campo", () => {
  const ok = { nome: "Ana", funcao: "", tel: "44998380002", email: "ana@x.com.br", aniversario: "25/03" };
  assert.equal(c.leadContatosErro([ok]), null);
  assert.deepEqual([c.leadContatosErro([ok, { ...ok, tel: "9983" }])].map((e) => [e.i, e.campo]), [[1, "tel"]]);
  assert.equal(c.leadContatosErro([{ ...ok, email: "ana@" }]).campo, "email");
  assert.equal(c.leadContatosErro([{ ...ok, aniversario: "31/13" }]).campo, "aniversario");
  assert.match(c.leadContatosErro([{ ...ok, nome: "", tel: "1" }]).msg, /contato 2/);
});

test("nome com aspas não quebra o campo", () => {
  assert.equal(c.leadContatoEsc('Zé "Mkt" <b>'), "Zé &quot;Mkt&quot; &lt;b&gt;");
});

test("aniversário na Agenda: mantém o id do evento e acha os que sobraram", () => {
  const antes = [{ nome: "Ana", anivEventId: "e1" }, { nome: "Bia", anivEventId: "e2" }, { nome: "Caio" }];
  const depois = plano(c.leadContatosLimpar([{ nome: "Ana", aniversario: "25/03", anivEventId: "e1" }, { nome: "Caio" }]));
  assert.equal(depois[0].anivEventId, "e1");
  assert.deepEqual(plano(c.leadContatosAnivOrfaos(antes, depois)), ["e2"]);
  // linha esvaziada, só com o id escondido: some da lista e o evento vira órfão
  assert.deepEqual(plano(c.leadContatosAnivOrfaos(antes, c.leadContatosLimpar([{ nome: "", anivEventId: "e1" }]))), ["e1", "e2"]);
  assert.deepEqual(plano(c.leadContatosAnivOrfaos([], [])), []);
});

test("e-mail do lead aceita vários endereços separados por vírgula", () => {
  assert.equal(c.leadEmailsOk("a@x.com.br"), true);
  assert.equal(c.leadEmailsOk("a@x.com.br, b@y.com.br; c@z.com"), true);
  assert.equal(c.leadEmailsOk("a@x.com.br, b@"), false);
  assert.equal(c.leadEmailsOk(" , "), false);
});
