// Contas do index.html que divergiam entre telas (auditoria de 24/11, corrigidas em 27/11).
// As funções são lidas do próprio index.html (test/apoio/index-funcoes.cjs) e rodam num contexto isolado.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { novoCtx } = require("./apoio/index-funcoes.cjs");
const F = require("../../financeiro.js");

const base = () => ({
  notaConfig: { aliquotaMes: 2.37 },
  rec: { mb: { Benjamin: { valor: 10000, inicio: "2026-01", meses: 12 } } },
  receitasAvulsas: [{ id: 1, cliente: "Loja", valor: 2000, mes: "2026-11" }],
});

test("relatório anual: receita do mês é a mesma da Visão Geral (contratos + avulsas)", () => {
  const c = novoCtx(base());
  const rel = c.relAnualDados(2026);
  assert.equal(c.finGetRec(2026, 10), 12000);
  assert.equal(rel.recPorMes[10], 12000);
  // as linhas continuam somando o total: a avulsa aparece numa linha própria
  const somaLinhas = rel.porModulo.reduce((a, m) => a + m.receitas[10], 0);
  assert.equal(somaLinhas, 12000);
  assert.equal(rel.porModulo.find((m) => m.id === "_outras").receitas[10], 2000);
});

test("relatório anual: mês fechado pelas notas usa o valor das notas", () => {
  const c = novoCtx(base());
  c.notaConfig.fechamentos = { "2026-11": { receitaNotas: 11500 } };
  const rel = c.relAnualDados(2026);
  assert.equal(rel.recPorMes[10], 11500);
  assert.equal(rel.porModulo.find((m) => m.id === "_outras").receitas[10], 1500); // 11.500 − 10.000 de contrato
  assert.equal(rel.recGrandTotal, rel.recPorMes.reduce((a, b) => a + b, 0));
});

test("Resumo do Financeiro: a linha de avulsas fecha a tabela por módulo com o total do topo", () => {
  const linhas = [{ id: "mb", r: 10000, d: 0 }, { id: "", rot: "Empresa", r: 0, d: 740 }];
  const extra = F.linhaOutrasReceitas(12000, linhas);
  assert.equal(extra.r, 2000);
  assert.equal(linhas.reduce((a, l) => a + l.r, 0) + extra.r, 12000);
  assert.equal(F.linhaOutrasReceitas(10000, linhas), null); // nada a mais: sem linha extra
  assert.equal(F.linhaOutrasReceitas(9500, linhas).r, -500); // mês fechado abaixo da previsão
});

test("Tela Vertical: 'Investido' do condomínio não soma despesa; total da CC não desconta despesa sem 'pago por'", () => {
  const c = novoCtx({ elevInvestimentos: [
    { id: 1, item: "Histórico", valor: 25000, pagoPor: "eder" },
    { id: 2, item: "Histórico", valor: 23000, pagoPor: "jadson" },
    { id: 3, item: "Uptown", valor: 120.5, pagoPor: "jadson", data: "2026-11-30", tipo: "despesa" },
    { id: 4, item: "Uptown", valor: 800, pagoPor: "eder", tipo: "investimento" },
  ] });
  assert.equal(c.elevInvestidoDoItem("Uptown"), 800);
  assert.equal(c.elevInvestTotais().total, 48800);
  c.elevInvestimentos.push({ id: 5, item: "Geral", valor: 100, pagoPor: "", tipo: "despesa" });
  assert.equal(c.elevInvestTotais().total, 48800);
});

test("mês de hoje é o do horário de Brasília, não o UTC (30/11 às 21h30)", () => {
  const tz = process.env.TZ;
  process.env.TZ = "America/Sao_Paulo";
  try {
    const c = novoCtx();
    const noite = new Date(2026, 10, 30, 21, 30); // 30/11/2026 21h30 local = 01/12 00h30 UTC
    assert.equal(noite.toISOString().slice(0, 7), "2026-12"); // o jeito antigo errava
    assert.equal(c.mesLocal(noite), "2026-11");
    assert.equal(c.diaLocal(noite), "2026-11-30");
  } finally {
    if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
  }
});

test("ninguém voltou a usar toISOString() para o mês ou o dia de hoje no front", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const raiz = path.resolve(import.meta.dirname, "../..");
  const arquivos = ["index.html", ...fs.readdirSync(raiz).filter((n) => n.endsWith(".js"))];
  const achados = [];
  for (const n of arquivos) {
    fs.readFileSync(path.join(raiz, n), "utf8").split("\n").forEach((l, i) => {
      if (/new Date\(\)\.toISOString\(\)\.(slice\(0, ?(7|10)\)|split\('T'\))/.test(l) || /hoje\.toISOString\(\)\.slice\(0, ?7\)/.test(l)) achados.push(`${n}:${i + 1}`);
    });
  }
  assert.deepEqual(achados, []);
});

test("Faturamento: regravar a emissão (sincronizar com o Asaas) não apaga a baixa manual", () => {
  let salvou = 0;
  const c = novoCtx({
    document: { getElementById: (id) => (id === "f-fat-comp" ? { value: "2026-11" } : null) },
    fatEmissoes: { "c7|2026-11": { status: "aguardando-nota", paymentId: "pay_1", pgManual: true } },
    scheduleSave: () => { salvou++; },
  });
  // a nota foi autorizada: a sincronização regrava o registro com o status novo
  c.fFatGuardar({ id: "c7", status: "emitida", modo: "ambos", valor: 500, paymentId: "pay_1", nfNumero: "123", emitidoEm: "2026-11-05T12:00:00Z" });
  const e = c.fatEmissoes["c7|2026-11"];
  assert.equal(e.status, "emitida");
  assert.equal(e.nf, "123");
  assert.equal(e.pgManual, true);
  assert.equal(salvou, 1);
  // sem baixa manual antes, continua sem
  c.fFatGuardar({ id: "c8", status: "emitida", modo: "ambos", valor: 300 });
  assert.equal(c.fatEmissoes["c8|2026-11"].pgManual, undefined);
});

test("Tarobá: gravar valor/inicio por cima do mapa NÃO apaga o histórico mês a mês (08/12)", () => {
  const c = novoCtx(base());
  // o que as telas genéricas deixavam: o mapa mês a mês com valor/inicio/meses grudados por cima
  c.rec.taroba = { "Rádio Tarobá Londrina": { "2026-09": 1500, "2026-10": 1700.5, "2026-11": 1586.14, valor: 1800, inicio: "2026-12", meses: 12 } };
  assert.equal(c.recTarobaGetMes("Rádio Tarobá Londrina", 2026, 8), 1500);
  assert.equal(c.recTarobaGetMes("Rádio Tarobá Londrina", 2026, 9), 1700.5);
  assert.equal(c.recTarobaGetMes("Rádio Tarobá Londrina", 2026, 10), 1586.14);
  assert.equal(c.recTarobaGetMes("Rádio Tarobá Londrina", 2026, 11), 1800, "o mês de início entra");
  assert.equal("valor" in c.rec.taroba["Rádio Tarobá Londrina"], false);
  // mês de início já lançado: o valor digitado no mês vale
  assert.deepEqual({ ...c.tarobaLimparMapa({ "2026-12": 900, valor: 1800, inicio: "2026-12" }) }, { "2026-12": 900 });
  // formato antigo puro continua migrando
  assert.deepEqual({ ...c.tarobaLimparMapa({ valor: 500, inicio: "2026-08", meses: 12 }) }, { "2026-08": 500 });
  assert.deepEqual({ ...c.tarobaLimparMapa({ valor: 0, inicio: "", meses: 12 }) }, {});
  c.recTarobaSetMes("Rádio Tarobá Londrina", 2027, 0, 2000);
  assert.equal(c.recTarobaGetMes("Rádio Tarobá Londrina", 2026, 8), 1500);
});

test("lead fechado: contrato exige início, meses e 1º pagamento; último mês = 1º + meses − 1 (08/12)", () => {
  const c = novoCtx(base());
  const ok = c.leadContratoLer("2026-12-15", "12", "2027-01");
  assert.equal(ok.ok, true);
  assert.deepEqual({ ...ok.contrato }, { inicio: "2026-12-15", meses: 12, paga: "2027-01" });
  assert.equal(c.leadContratoUltimoMes("2027-01", 12), "2027-12");
  assert.equal(c.leadContratoUltimoMes("2026-11", 3), "2027-01");
  assert.equal(c.leadContratoLer("", "12", "2027-01").ok, false);
  assert.equal(c.leadContratoLer("2026-12-15", "0", "2027-01").ok, false);
  assert.equal(c.leadContratoLer("2026-12-15", "12", "").ok, false);
  assert.equal(c.leadContratoLer("2026-12-15", "12", "2026-11").ok, false, "1º pagamento antes do início");
  assert.equal(c.leadContratoLer("2026-12-15", "12", "2026-12").ok, true, "pode pagar no mesmo mês do início");
});

test("condomínio: vigência padrão 36, quantidade livre e por extenso no contrato (08/12)", () => {
  const c = novoCtx(base());
  const padrao = c.leadContratoLer("2026-12-15", "", "", true);
  assert.equal(padrao.ok, true); assert.equal(padrao.contrato.meses, 36); assert.equal(padrao.contrato.paga, "");
  assert.equal(c.leadContratoLer("2026-12-15", "26", "", true).contrato.meses, 26);
  assert.equal(c.leadContratoLer("", "26", "", true).ok, false);
  assert.equal(c.numExtensoAte120(36), "trinta e seis");
  assert.equal(c.numExtensoAte120(24), "vinte e quatro");
  assert.equal(c.numExtensoAte120(12), "doze");
  assert.equal(c.numExtensoAte120(26), "vinte e seis");
  assert.equal(c.numExtensoAte120(30), "trinta");
  assert.equal(c.numExtensoAte120(100), "cem");
  assert.equal(c.numExtensoAte120(115), "cento e quinze");
  assert.equal(c.numExtensoAte120(1), "um");
});

test("Rede Massa: comissão mês a mês como a Tarobá, sem misturar os módulos", () => {
  const c = novoCtx();
  c.recMensalSet("massa", "TV Iguaçu", 2026, 10, 2300.74);
  c.recTarobaSetMes("Rádio Tarobá Londrina", 2026, 10, 1332.64);
  assert.equal(c.recOfMes("massa", "TV Iguaçu", 2026, 10), 2300.74);
  assert.equal(c.recOfMes("massa", "TV Iguaçu", 2026, 11), 0);
  assert.equal(c.recModMes("massa", 2026, 10), 2300.74);
  assert.equal(c.recModMes("taroba", 2026, 10), 1332.64);
  const rel = c.relAnualDados(2026);
  assert.equal(rel.porModulo.find((m) => m.id === "massa").receitas[10], 2300.74);
});

test("contrato que muda de valor: o histórico fica com o valor antigo (Léo, 32ª loja)", () => {
  const c = novoCtx();
  c.rec.radio = { "Leo Cosméticos": { valor: 8184, inicio: "2026-06", meses: 120 } };
  assert.equal(c.recAjustarValor("radio", "Leo Cosméticos", 8448, "2026-12"), true);
  assert.equal(c.recOfMes("radio", "Leo Cosméticos", 2026, 10), 8184);
  assert.equal(c.recOfMes("radio", "Leo Cosméticos", 2026, 5), 8184);
  assert.equal(c.recOfMes("radio", "Leo Cosméticos", 2026, 11), 8448);
  assert.equal(c.recOfMes("radio", "Leo Cosméticos", 2027, 3), 8448);
  assert.equal(c.recOfMes("radio", "Leo Cosméticos", 2026, 4), 0);
  assert.equal(c.rec.radio["Leo Cosméticos"].valor, 8448);
  // segundo aumento depois: cada faixa mantém o seu valor
  assert.equal(c.recAjustarValor("radio", "Leo Cosméticos", 8712, "2027-03"), true);
  assert.equal(c.recOfMes("radio", "Leo Cosméticos", 2026, 10), 8184);
  assert.equal(c.recOfMes("radio", "Leo Cosméticos", 2027, 1), 8448);
  assert.equal(c.recOfMes("radio", "Leo Cosméticos", 2027, 2), 8712);
  assert.equal(c.recAjustarValor("radio", "Leo Cosméticos", 8712, "2027-04"), false);
});

test("comissão do vendedor: digita R$ ou %, o outro lado sai da base (21/12)", () => {
  const c = novoCtx(base());
  assert.deepEqual({ ...c.leadComissaoCalc("valor", 25, 250) }, { tipo: "valor", num: 25, valor: 25, pct: 10 });
  assert.deepEqual({ ...c.leadComissaoCalc("pct", 10, 250) }, { tipo: "pct", num: 10, pct: 10, valor: 25 });
  assert.equal(c.leadComissaoCalc("valor", 50, 149.9).pct, 33.36);
  assert.equal(c.leadComissaoCalc("valor", 50, 0).pct, 0);          // sem valor do lead não inventa porcentagem
  assert.equal(c.leadComissaoCalc("pct", 0, 250).tipo, "");          // vazio = sem comissão
  // o valor do lead mudou depois: o que foi digitado fica, o outro lado acompanha
  assert.equal(c.leadComissaoDe({ vendedor: "Leandro", valor: 500, comissao: { tipo: "pct", num: 10 } }).valor, 50);
  assert.equal(c.leadComissaoDe({ valor: 500, comissao: { tipo: "pct", num: 10 } }).valor, 0);   // sem vendedor, sem comissão
});

test("comissão do vendedor vira despesa: só com cliente cadastrado, nos meses do contrato a partir do 1º pagamento (21/12)", () => {
  const c = novoCtx(base());
  const l = { estagio: "fechado", vendedor: "Keila", valor: 250, itemCriado: "Ótica", comissao: { tipo: "pct", num: 10 }, contrato: { inicio: "2026-12-15", meses: 12, paga: "2027-01" } };
  assert.equal(c.leadComissaoNoMes(l, 2026, 11), 0);                     // antes do 1º pagamento
  assert.equal(c.leadComissaoNoMes(l, 2027, 0), 25);
  assert.equal(c.leadComissaoNoMes(l, 2027, 11), 25);
  assert.equal(c.leadComissaoNoMes(l, 2028, 0), 0);                      // acabou o contrato
  assert.equal(c.leadComissaoNoMes({ ...l, itemCriado: null }, 2027, 0), 0);          // ainda não cadastrado: sem receita, sem despesa
  assert.equal(c.leadComissaoNoMes({ ...l, estagio: "negociando" }, 2027, 0), 0);
  assert.equal(c.leadComissaoNoMes({ ...l, vendedor: "" }, 2027, 0), 0);
  const uma = { ...l, comissao: { tipo: "valor", num: 100, quando: "uma" } };
  assert.equal(c.leadComissaoNoMes(uma, 2027, 0), 100);
  assert.equal(c.leadComissaoNoMes(uma, 2027, 1), 0);
  const avulsa = { estagio: "fechado", vendedor: "Leandro", valor: 600, itemCriado: "Nota #2", comissao: { tipo: "pct", num: 5 }, avulsa: { mes: "2026-12" } };
  assert.equal(c.leadComissaoNoMes(avulsa, 2026, 11), 30);
  assert.equal(c.leadComissaoNoMes(avulsa, 2027, 0), 0);
});

test("proposta do lead quente: início (mês) e meses; incompleta = sem proposta (22/12)", () => {
  const c = novoCtx(base());
  assert.deepEqual({ ...c.leadPropostaLer("2027-02", "6") }, { inicio: "2027-02", meses: 6 });
  assert.equal(c.leadPropostaLer("", "6"), null);
  assert.equal(c.leadPropostaLer("2027-02", "0"), null);
  assert.equal(c.leadPropostaLer("2027-02", ""), null);
});

test("previsão: mudar um mês do contrato grava na fonte sem mexer nos outros meses (22/12)", () => {
  const c = novoCtx(base());
  const ro = { valor: 600, inicio: "2027-01", meses: 12 };
  const mes = (r, a, m) => { c.rec.mb = { Benjamin: r }; return c.recOfMes("mb", "Benjamin", a, m); };
  const ano = (r) => Array.from({ length: 12 }, (_, m) => mes(r, 2027, m));
  // só março
  let r = c.recEditarMes(ro, "2027-03", 750, "mes").ro;
  assert.deepEqual(ano(r), [600, 600, 750, 600, 600, 600, 600, 600, 600, 600, 600, 600]);
  assert.equal(r.valor, 600); assert.equal(r.meses, 12); assert.equal(r.inicio, "2027-01");
  // de julho em diante, em cima da mudança de março
  r = c.recEditarMes(r, "2027-07", 800.5, "diante").ro;
  assert.deepEqual(ano(r), [600, 600, 750, 600, 600, 600, 800.5, 800.5, 800.5, 800.5, 800.5, 800.5]);
  assert.equal(mes(r, 2028, 0), 0);
  // desfazer março volta a ficar sem degrau ali
  r = c.recEditarMes(r, "2027-03", 600, "mes").ro;
  assert.equal(JSON.stringify(r.valorAntes), JSON.stringify([{ ate: "2027-06", valor: 600 }]));
  // estica um mês no fim e um no começo; encurta zerando as pontas
  r = c.recEditarMes(ro, "2028-01", 650, "mes").ro; assert.equal(r.meses, 13); assert.equal(mes(r, 2028, 0), 650); assert.equal(mes(r, 2027, 11), 600);
  r = c.recEditarMes(ro, "2026-12", 500, "mes").ro; assert.equal(r.inicio, "2026-12"); assert.equal(mes(r, 2026, 11), 500); assert.equal(mes(r, 2027, 11), 600); assert.equal(mes(r, 2028, 0), 0);
  r = c.recEditarMes(ro, "2027-12", 0, "mes").ro; assert.equal(r.meses, 11); assert.equal(mes(r, 2027, 11), 0); assert.equal(mes(r, 2027, 10), 600);
  r = c.recEditarMes(ro, "2027-01", 0, "mes").ro; assert.equal(r.inicio, "2027-02"); assert.equal(mes(r, 2027, 0), 0); assert.equal(mes(r, 2027, 11), 600);
  r = c.recEditarMes(ro, "2027-09", 0, "diante").ro; assert.equal(r.meses, 8); assert.equal(mes(r, 2027, 7), 600); assert.equal(mes(r, 2027, 8), 0);
  // o que não dá: buraco no meio, mês solto longe do contrato, apagar tudo, cliente sem contrato
  assert.ok(c.recEditarMes(ro, "2027-05", 0, "mes").erro);
  assert.ok(c.recEditarMes(ro, "2028-06", 600, "mes").erro);
  assert.ok(c.recEditarMes(ro, "2027-01", 0, "diante").erro);
  assert.ok(c.recEditarMes({ valor: 0, inicio: "" }, "2027-01", 100, "mes").erro);
  // o original não é alterado
  assert.deepEqual(ro, { valor: 600, inicio: "2027-01", meses: 12 });
});
