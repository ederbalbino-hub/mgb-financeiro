// Proposta → lead no CRM (fila mgb_lead_fila). Regras de 08/12/2026: montar a proposta já registra,
// reprocessar a fila pendente não duplica e simulação não mexe no valor de lead avançado.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const { extrair } = require("./apoio/index-funcoes.cjs");

function ctxNovo(leads) {
  const MODULES = [{ id: "elev", label: "Tela Vertical", items: ["Cliente Antigo"] }, { id: "vaapty", label: "Vaapty", items: [] }];
  const ctx = {
    leads: leads || [], leadNextId: 100, MODULES,
    LEAD_ACOES: { pdf: "Proposta gerada (PDF)", whatsapp: "Proposta enviada pelo WhatsApp", montada: "Proposta montada" },
    LEAD_ORIGENS: ["Outro", "Prospecção ativa"],
    leadModPor: (id) => MODULES.find((m) => m.id === id),
    fNormNome: (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(),
    leadHoje: () => "2026-12-08", Number, String,
  };
  vm.createContext(ctx);
  vm.runInContext(extrair("leadFilaAplicar"), ctx);
  return ctx;
}
const item = (o) => Object.assign({ cliente: "Supermercados Tonhão", produto: "elev", valor: 300, acao: "montada", obs: "Mídia kit", ts: 1000 }, o);

test("proposta montada cria o lead (qualquer produto)", () => {
  const c = ctxNovo();
  assert.equal(c.leadFilaAplicar(item(), "08/12"), "criado");
  assert.equal(c.leads[0].nome, "Supermercados Tonhão");
  assert.equal(c.leads[0].valor, 300);
  assert.equal(c.leadFilaAplicar(item({ cliente: "Auto Center", produto: "vaapty", ts: 1001 }), "08/12"), "criado");
});

test("reprocessar a mesma fila não duplica lead nem histórico", () => {
  const c = ctxNovo();
  const fila = [item(), item({ acao: "pdf", ts: 2000 })];
  fila.forEach((d) => c.leadFilaAplicar(d, "08/12"));
  assert.equal(c.leads.length, 1);
  assert.equal(c.leads[0].historico.length, 2);
  assert.deepEqual(fila.map((d) => c.leadFilaAplicar(d, "08/12")), ["", ""]);
  assert.equal(c.leads[0].historico.length, 2);
});

test("ajustes seguidos da montagem atualizam a mesma linha", () => {
  const c = ctxNovo();
  c.leadFilaAplicar(item(), "08/12");
  assert.equal(c.leadFilaAplicar(item({ valor: 450, ts: 1500 }), "08/12"), "atualizado");
  assert.equal(c.leads[0].historico.length, 1);
  assert.equal(c.leads[0].valor, 450);
});

test("simulação não mexe no valor de lead em negociação; PDF mexe", () => {
  const c = ctxNovo([{ id: 1, nome: "Supermercados Tonhão", produto: "elev", estagio: "negociando", valor: 900, historico: [] }]);
  c.leadFilaAplicar(item(), "08/12");
  assert.equal(c.leads[0].valor, 900);
  c.leadFilaAplicar(item({ acao: "pdf", ts: 3000 }), "08/12");
  assert.equal(c.leads[0].valor, 300);
});

test("quem já é cliente no módulo não vira lead; sem nome não faz nada", () => {
  const c = ctxNovo();
  assert.equal(c.leadFilaAplicar(item({ cliente: "Cliente Antigo" }), "08/12"), "");
  assert.equal(c.leadFilaAplicar(item({ cliente: "  " }), "08/12"), "");
  assert.equal(c.leads.length, 0);
});

function hubTab(mem) {
  const c = ctxNovo();
  Object.assign(c, {
    _cargaSheetsOk: true, JSON, Date, Array, salvos: 0,
    localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } },
    buildLeads() {}, leadToast() {}, scheduleSave() { c.salvos++; },
  });
  vm.runInContext(["leadFilaLer", "leadFilaPendTexto", "leadFilaConfirmar", "leadFilaProcessar"].map(extrair).join("\n"), c);
  return c;
}

test("fila pendente: só some com o save confirmado; página fechada antes reprocessa na abertura", () => {
  const mem = {};
  const c = hubTab(mem);
  mem.mgb_lead_fila = JSON.stringify([item()]);
  c.leadFilaProcessar();
  assert.equal(c.leads.length, 1);
  assert.equal(mem.mgb_lead_fila, undefined);
  assert.ok(mem.mgb_lead_fila_pend, "fica pendente até o save");
  // página fechou antes do save: hub reaberto (sem o lead) recria a partir da pendência
  const reaberto = hubTab(mem);
  reaberto.leadFilaProcessar(true);
  assert.equal(reaberto.leads.length, 1);
  // save confirmado apaga a pendência
  const antes = reaberto.leadFilaPendTexto();
  reaberto.leadFilaConfirmar(antes);
  assert.equal(mem.mgb_lead_fila_pend, undefined);
  // item novo chegou durante um save: a confirmação antiga não apaga a pendência nova
  mem.mgb_lead_fila = JSON.stringify([item({ acao: "pdf", ts: 5000 })]);
  reaberto.leadFilaProcessar();
  reaberto.leadFilaConfirmar(antes);
  assert.ok(mem.mgb_lead_fila_pend);
  assert.equal(reaberto.leads[0].historico.length, 2);
});

test("outra aba do hub aberta não recria o lead pendente (só a abertura lê a pendência)", () => {
  const mem = {};
  const a = hubTab(mem), b = hubTab(mem);
  mem.mgb_lead_fila = JSON.stringify([item()]);
  a.leadFilaProcessar();          // aba A cria e fica aguardando o save
  b.leadFilaProcessar();          // aba B recebe o evento da fila esvaziada
  assert.equal(b.leads.length, 0);
  assert.equal(b.salvos, 0);
  assert.ok(mem.mgb_lead_fila_pend, "a pendência da aba A continua lá");
});

test("abertura com pendência já salva limpa a pendência sem mexer em nada", () => {
  const mem = {};
  const c = hubTab(mem);
  c.leads.push({ id: 1, nome: "Supermercados Tonhão", produto: "elev", estagio: "novo", valor: 300, historico: [{ data: "x", texto: "y" }], filaTs: 1000 });
  mem.mgb_lead_fila_pend = JSON.stringify([item()]);
  c.leadFilaProcessar(true);
  assert.equal(mem.mgb_lead_fila_pend, undefined);
  assert.equal(c.salvos, 0);
  assert.equal(c.leads[0].historico.length, 1);
});
