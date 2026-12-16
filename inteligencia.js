/* Hub MGB — 📊 Inteligência (02–03/12/2026, pedido do Eder): visão cruzada por módulo
 * (financeiro × CRM × cobrança) + radar de renovação de contratos. Página SÓ do admin
 * (acesso.js: 'inteligencia' nas páginas dos perfis admin-*).
 *
 * Só LÊ dados — nunca grava, nunca chama scheduleSave. Reusa as contas que o hub já tem:
 * recModMes / despesaTotalMesMod (financeiro.js), coletaClientesMes (index.html — a MESMA
 * conta do aviso ntfy no celular, desde jun/2026 e sem o bureau) e contratosLista (index.html).
 * O vencimento aqui é pelo cadastro (início + meses); o aviso "Renovar por telefone" da Home
 * refina pela data de assinatura — por isso a contagem pode diferir em 1 contrato.
 *
 * Regras puras no topo, testadas em bot/test/inteligencia.test.js (padrão do inicio.js).
 */
(function (global) {
  'use strict';
  var doc = global.document;

  // ── Regras puras ─────────────────────────────────────────────────────────

  // Atrasos por módulo em meses FECHADOS. mesesLinhas = [[{modId,item,pago,valor}...], ...]
  // (uma lista por mês, no formato de coletaClientesMes). Bureau fica fora (dados no Rádio Ops).
  // 08/12 (Eder: "8 atrasadas que dá 2.990, o que é?"): cada módulo leva também a LISTA (itens) com cliente, mês e valor,
  // pra tabela abrir o detalhe e levar direto à Visão Receita daquele mês. `refs` = [{ano,mes}] na mesma ordem dos meses.
  function atrasosPorModulo(mesesLinhas, ignorar, refs) {
    var fora = ignorar || ['radioops'];
    var porMod = {}, nomes = {}, total = 0;
    (mesesLinhas || []).forEach(function (linhas, iMes) {
      (linhas || []).forEach(function (l) {
        if (!l || l.pago || fora.indexOf(l.modId) !== -1) return;
        var p = porMod[l.modId] || (porMod[l.modId] = { atrasadas: 0, valor: 0, clientes: 0, itens: [] });
        var rf = (refs || [])[iMes] || {};
        p.itens.push({ item: l.item, valor: Number(l.valor) || 0, ano: rf.ano, mes: rf.mes });
        var n = nomes[l.modId] || (nomes[l.modId] = {});
        p.atrasadas++; p.valor += Number(l.valor) || 0; total++;
        if (!n[l.item]) { n[l.item] = 1; p.clientes++; }
      });
    });
    return { porMod: porMod, total: total };
  }

  // CRM por produto. Leads de condomínio são oferta (prédio novo), não venda: ficam fora.
  // Permuta conta no nº de leads mas não soma no pipeline em R$.
  function resumoLeads(leads) {
    var por = {};
    (leads || []).forEach(function (l) {
      if (!l || l.produto === 'condo') return;
      var p = por[l.produto] || (por[l.produto] = { abertos: 0, abertosValor: 0, fechados: 0, perdidos: 0, criados: 0 });
      p.criados++;
      if (l.estagio === 'fechado') p.fechados++;
      else if (l.estagio === 'perdido') p.perdidos++;
      else { p.abertos++; if (l.formaPg !== 'permuta') p.abertosValor += Number(l.valor) || 0; }
    });
    return por;
  }

  // Linhas da tabela de saúde. mods = MODULES ({id,label,icon}); dados = {receita:{mod:v},
  // despesa:{mod:v}, despesaEmpresa, linhasMes (coletaClientesMes do mês atual), atrasos
  // (de atrasosPorModulo), crm (de resumoLeads)}. Devolve {linhas, extras (produtos do CRM
  // sem módulo, ex. mercadão), total} — total.resultado fecha com o Financeiro do mês.
  function montarSaude(mods, dados) {
    var porModMes = {};
    (dados.linhasMes || []).forEach(function (l) {
      if (!l) return;
      var p = porModMes[l.modId] || (porModMes[l.modId] = { clientes: 0, emAberto: 0, receita: 0 });
      p.clientes++; p.receita += Number(l.valor) || 0;
      if (!l.pago) p.emAberto++;
    });
    var usados = {};
    var linhas = (mods || []).map(function (m) {
      usados[m.id] = 1;
      var mes = porModMes[m.id] || { clientes: 0, emAberto: 0, receita: 0 };
      var receita = dados.receita && dados.receita[m.id] != null ? Number(dados.receita[m.id]) || 0 : mes.receita;
      var despesa = Number((dados.despesa || {})[m.id]) || 0;
      var atraso = (dados.atrasos && dados.atrasos.porMod[m.id]) || { atrasadas: 0, valor: 0, clientes: 0 };
      return {
        id: m.id, label: m.label, icon: m.icon, parcial: m.id === 'radioops',
        receita: receita, despesa: despesa, resultado: receita - despesa,
        clientes: mes.clientes, emAberto: mes.emAberto,
        atrasadas: atraso.atrasadas, atrasoValor: atraso.valor, atrasoItens: atraso.itens || [],
        ticket: mes.clientes ? receita / mes.clientes : 0,
        crm: (dados.crm || {})[m.id] || null
      };
    });
    // Receitas que não são de módulo (avulsas, manual…): uma linha só, pra bater com o Financeiro.
    var soltas = { clientes: 0, emAberto: 0, receita: 0 };
    Object.keys(porModMes).forEach(function (id) {
      if (usados[id]) return;
      soltas.clientes += porModMes[id].clientes; soltas.emAberto += porModMes[id].emAberto; soltas.receita += porModMes[id].receita;
    });
    // Produtos do CRM sem módulo (ex.: mercadão): linha própria, só com o funil.
    var extras = Object.keys(dados.crm || {}).filter(function (id) { return !usados[id]; }).map(function (id) {
      return { id: id, crm: dados.crm[id] };
    });
    var total = { receita: soltas.receita, despesa: Number(dados.despesaEmpresa) || 0, clientes: soltas.clientes, emAberto: soltas.emAberto, atrasadas: (dados.atrasos || { total: 0 }).total };
    linhas.forEach(function (l) { total.receita += l.receita; total.despesa += l.despesa; total.clientes += l.clientes; total.emAberto += l.emAberto; });
    total.resultado = total.receita - total.despesa;
    return { linhas: linhas, soltas: soltas, extras: extras, total: total };
  }

  // Radar de contratos. contratos no formato de contratosLista() ({nome,origem,valor,meses,
  // fimKey,iniKey}); ref = ano*12+mes do mês atual. Mensais (1 mês = renovação tácita) ficam
  // num contador à parte pra não entupir o radar todo mês.
  function radarContratos(contratos, ref) {
    var r = { esteMes: [], proxMes: [], em2a3: [], novos: [], encerrados: [], mensais: 0 };
    (contratos || []).forEach(function (c) {
      if (!c) return;
      if ((parseInt(c.meses, 10) || 12) <= 1) { r.mensais++; return; }
      if (c.iniKey === ref) r.novos.push(c);
      if (c.fimKey == null) return;
      if (c.fimKey === ref) r.esteMes.push(c);
      else if (c.fimKey === ref + 1) r.proxMes.push(c);
      else if (c.fimKey === ref + 2 || c.fimKey === ref + 3) r.em2a3.push(c);
      else if (c.fimKey === ref - 1) r.encerrados.push(c);
    });
    var ord = function (a, b) { return (a.fimKey || 0) - (b.fimKey || 0) || String(a.nome).localeCompare(String(b.nome)); };
    ['esteMes', 'proxMes', 'em2a3', 'novos', 'encerrados'].forEach(function (k) { r[k].sort(ord); });
    return r;
  }

  // Gráfico "Receita × despesa por módulo" (08/12, Eder): uma linha por módulo com movimento, maior receita primeiro,
  // a Empresa (só despesa) por último. As larguras são % do maior valor do mês, na MESMA escala para as duas barras.
  function barrasSaude(linhas, despesaEmpresa) {
    var L = (linhas || []).filter(function (l) { return (l.receita || 0) > 0 || (l.despesa || 0) > 0; }).map(function (l) {
      return { id: l.id, nome: String(l.label || '').split('—')[0].trim(), icon: l.icon || '', receita: l.receita || 0, despesa: l.despesa || 0, resultado: (l.receita || 0) - (l.despesa || 0) };
    }).sort(function (a, b) { return b.receita - a.receita || b.despesa - a.despesa; });
    if (despesaEmpresa > 0) L.push({ id: '_empresa', nome: 'Empresa', icon: '🏢', receita: 0, despesa: despesaEmpresa, resultado: -despesaEmpresa });
    var max = L.reduce(function (m, l) { return Math.max(m, l.receita, l.despesa); }, 0);
    L.forEach(function (l) {
      l.pctRec = max ? Math.round(l.receita / max * 1000) / 10 : 0;
      l.pctDesp = max ? Math.round(l.despesa / max * 1000) / 10 : 0;
    });
    return L;
  }

  // Raio-x "este mês × mês passado" (16/12/2026, Eder): o que aumentou e o que diminuiu, por módulo, em receita e
  // em despesa. atual/anterior = retorno de montarSaude; empAtual/empAnt = despesas gerais da Empresa.
  // Devolve {total:{receita,despesa,resultado} cada um {de,para,delta,pct}, porMod:{id:{receita,despesa,resultado}},
  // subiu[], caiu[]} — itens {id,nome,tipo,de,para,delta,bom}; "bom" = receita que sobe ou despesa que cai.
  function comparaMeses(atual, anterior, empAtual, empAnt) {
    var c2 = function (v) { return Math.round((Number(v) || 0) * 100) / 100; };
    var par = function (de, para) { de = c2(de); para = c2(para); var d = c2(para - de); return { de: de, para: para, delta: d, pct: de ? Math.round(d / Math.abs(de) * 1000) / 10 : null }; };
    var mapa = {}, ordem = [];
    var poe = function (lado, id, nome, rec, desp) {
      if (!mapa[id]) { mapa[id] = { id: id, nome: nome, a: { r: 0, d: 0 }, b: { r: 0, d: 0 } }; ordem.push(id); }
      mapa[id][lado].r += Number(rec) || 0; mapa[id][lado].d += Number(desp) || 0;
    };
    var carrega = function (lado, sd, emp) {
      ((sd && sd.linhas) || []).forEach(function (l) { poe(lado, l.id, String(l.label || l.id).split('—')[0].trim(), l.receita, l.despesa); });
      if (sd && sd.soltas && sd.soltas.receita) poe(lado, '_soltas', 'Avulsas e manuais', sd.soltas.receita, 0);
      if (Number(emp) > 0) poe(lado, '_empresa', 'Empresa', 0, emp);
    };
    carrega('b', atual, empAtual); carrega('a', anterior, empAnt);
    var subiu = [], caiu = [], porMod = {}, tot = { ar: 0, ad: 0, br: 0, bd: 0 };
    ordem.forEach(function (id) {
      var m = mapa[id];
      tot.ar += m.a.r; tot.ad += m.a.d; tot.br += m.b.r; tot.bd += m.b.d;
      var r = par(m.a.r, m.b.r), d = par(m.a.d, m.b.d);
      porMod[id] = { receita: r, despesa: d, resultado: par(m.a.r - m.a.d, m.b.r - m.b.d) };
      [['receita', r], ['despesa', d]].forEach(function (x) {
        if (Math.abs(x[1].delta) < 0.01) return;
        var it = { id: id, nome: m.nome, tipo: x[0], de: x[1].de, para: x[1].para, delta: x[1].delta, bom: x[0] === 'receita' ? x[1].delta > 0 : x[1].delta < 0 };
        (x[1].delta > 0 ? subiu : caiu).push(it);
      });
    });
    var ord = function (a, b) { return Math.abs(b.delta) - Math.abs(a.delta) || String(a.nome).localeCompare(String(b.nome)); };
    subiu.sort(ord); caiu.sort(ord);
    return { total: { receita: par(tot.ar, tot.br), despesa: par(tot.ad, tot.bd), resultado: par(tot.ar - tot.ad, tot.br - tot.bd) }, porMod: porMod, subiu: subiu, caiu: caiu };
  }

  var regras = { atrasosPorModulo: atrasosPorModulo, resumoLeads: resumoLeads, montarSaude: montarSaude, radarContratos: radarContratos, barrasSaude: barrasSaude, comparaMeses: comparaMeses };
  if (typeof module !== 'undefined' && module.exports) module.exports = regras;
  if (!doc) return;

  // ── Tela (só navegador daqui pra baixo) ──────────────────────────────────
  var MESES_N = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ler(nome, padrao) { try { var v = Function('return typeof ' + nome + "!=='undefined'?" + nome + ':undefined')(); return v === undefined ? padrao : v; } catch (e) { return padrao; } }
  function tenta(nome) { try { var fn = global[nome]; return typeof fn === 'function' ? fn.apply(global, Array.prototype.slice.call(arguments, 1)) : undefined; } catch (e) { return undefined; } }
  function ver() { return !!ler('valuesVisible', false); }
  function brl(v) { return 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function din(v) { return ver() ? brl(v) : 'R$ •••'; } // acompanha o olhinho 👁 do hub (togglePrivate)

  function nomeProduto(id) {
    var m = tenta('leadModPor', id);
    if (m && m.label) return String(m.label).split('—')[0].trim();
    return id === 'mercadao' ? 'Mercadão' : id;
  }

  function estilos() {
    if (doc.getElementById('int2-css')) return;
    var s = doc.createElement('style'); s.id = 'int2-css';
    s.textContent =
      '#page-inteligencia{padding:28px 28px 40px;box-sizing:border-box}#page-inteligencia>*{max-width:1180px;margin-left:auto;margin-right:auto}#page-inteligencia>*+*{margin-top:16px}' +
      '.int2-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}' +
      '.int2-kpi{background:var(--card-bg,#fff);border:1px solid var(--card-line,#E4DFF0);border-radius:14px;padding:14px 16px}' +
      '.int2-kpi b{display:block;font-size:19px;margin-top:3px}.int2-kpi span{font-size:11.5px;color:var(--muted,#5a6474)}' +
      '.int2-card{background:var(--card-bg,#fff);border:1px solid var(--card-line,#E4DFF0);border-radius:14px;padding:16px 18px}' +
      '.int2-gcab{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}' +
      '.int2-leg{display:flex;gap:14px;font-size:11.5px;color:var(--muted,#5a6474)}.int2-leg span{display:inline-flex;align-items:center;gap:6px}.int2-leg i{width:10px;height:10px;border-radius:3px;display:inline-block}' +
      '.int2-graf{display:flex;flex-direction:column;margin-top:6px}' +
      '.int2-gl{display:grid;grid-template-columns:minmax(110px,170px) 1fr minmax(96px,auto);align-items:center;gap:14px;padding:9px 6px;border-bottom:1px solid var(--card-line2,#F0EDF8);border-radius:8px}' +
      '.int2-gl:last-child{border-bottom:0}.int2-gl:hover{background:rgba(78,56,178,.06)}' +
      '.int2-gn{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.int2-gb{display:flex;flex-direction:column;gap:3px;min-width:0}.int2-gb i{display:block;height:9px;min-width:2px;border-radius:0 4px 4px 0}' +
      '.int2-br{background:#4E38B2}.int2-bd{background:#E0A458}.int2-gb i[style="width:0%"]{visibility:hidden}' +
      '.int2-gr{font-size:12.5px;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}' +
      '@media (max-width:640px){.int2-gl{grid-template-columns:1fr auto;gap:6px 10px}.int2-gb{grid-column:1/-1;order:3}}' +
      '.int2-card h3{margin:0 0 4px;font-size:14.5px}.int2-sub{font-size:11.5px;color:var(--muted,#5a6474);margin:0 0 10px}' +
      '.int2-tabwrap{overflow-x:auto}.int2-tab{width:100%;border-collapse:collapse;font-size:13px;min-width:720px;font-variant-numeric:tabular-nums}' +
      '.int2-tab td>.int2-meta{display:block;margin-top:2px}.int2-tab tbody tr:hover>td{background:rgba(78,56,178,.04)}' +
      '.int2-d{display:inline-block;font-size:10.5px;font-weight:600;border-radius:999px;padding:1px 7px;white-space:nowrap}' +
      '.int2-d.b{background:rgba(29,122,70,.12);color:var(--green,#1d7a46)}.int2-d.r{background:rgba(192,57,43,.11);color:var(--red,#C0392B)}.int2-d.n{background:rgba(90,100,116,.1);color:var(--muted,#5a6474)}' +
      '.int2-cmp{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:10px 0 14px}' +
      '.int2-cmpk{border:1px solid var(--card-line,#E4DFF0);border-radius:12px;padding:12px 14px;min-width:0}' +
      '.int2-cmpk>span{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted,#5a6474)}' +
      '.int2-cmpk>b{display:block;font-size:19px;margin:3px 0 4px;font-variant-numeric:tabular-nums}.int2-cmpk>small{display:block;font-size:11.5px;color:var(--muted,#5a6474);margin-top:5px}' +
      '.int2-mov{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}' +
      '.int2-movc{border:1px solid var(--card-line,#E4DFF0);border-radius:12px;padding:12px 14px;min-width:0}' +
      '.int2-movc h4{margin:0 0 8px;font-size:12.5px}.int2-movc ul{list-style:none;margin:0;padding:0}' +
      '.int2-movc li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;align-items:baseline;padding:7px 0;border-bottom:1px solid var(--card-line2,#F0EDF8);font-size:12.5px}' +
      '.int2-movc li:last-child{border-bottom:0}.int2-movc li>b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.int2-movc li>strong{font-variant-numeric:tabular-nums;white-space:nowrap}.int2-movc li>small{grid-column:1/-1;font-size:11px;color:var(--muted,#5a6474)}' +
      '.int2-tipo{font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--muted,#5a6474);margin-left:6px}' +
      '.int2-como{margin-top:10px;font-size:11.5px;color:var(--muted,#5a6474)}.int2-como summary{cursor:pointer;font-weight:600}.int2-como p{margin:6px 0 0}' +
      '@media (max-width:760px){.int2-cmp,.int2-mov{grid-template-columns:1fr}}' +
      '.int2-tab th{text-align:right;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted,#5a6474);padding:6px 8px;border-bottom:1px solid var(--card-line,#E4DFF0);white-space:nowrap}' +
      '.int2-tab th:first-child,.int2-tab td:first-child{text-align:left}' +
      '.int2-tab td{padding:10px 8px;vertical-align:top;border-bottom:1px solid var(--card-line2,#F0EDF8);text-align:right;white-space:nowrap}' +
      '.int2-tab tr:last-child td{border-bottom:0}.int2-tab .int2-tot td{font-weight:700;border-top:2px solid var(--card-line,#E4DFF0)}' +
      '.int2-lk{all:unset;cursor:pointer;border-radius:6px}.int2-lk:hover{text-decoration:underline}.int2-lk:focus-visible,.int2-detl:focus-visible{outline:2px solid #6C55DB;outline-offset:2px}' +
      '.int2-tab .int2-det td{text-align:left;white-space:normal;background:rgba(192,57,43,.04);padding:10px 12px}' +
      '.int2-detbox{display:flex;flex-direction:column;gap:2px;max-width:640px}.int2-detbox>b{font-size:12px;margin-bottom:4px}' +
      '.int2-detl{all:unset;cursor:pointer;display:grid;grid-template-columns:1fr 110px 100px 60px;gap:10px;align-items:center;padding:6px 8px;border-radius:8px;font-size:12.5px}' +
      '.int2-detl:hover{background:rgba(78,56,178,.08)}.int2-detl span:nth-child(3){text-align:right;font-variant-numeric:tabular-nums}.int2-ir{color:#4E38B2;font-weight:600;text-align:right}' +
      '.int2-pos{color:var(--green,#1d7a46);font-weight:600}.int2-neg{color:var(--red,#C0392B);font-weight:600}' +
      '.int2-alerta{color:var(--red,#C0392B);font-weight:700}.int2-zero{opacity:.45}' +
      '.int2-meta{font-size:10.5px;color:var(--muted,#5a6474);font-weight:400}' +
      '.int2-radar{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}' +
      '.int2-rcol{border:1px solid var(--card-line,#E4DFF0);border-radius:12px;padding:10px 12px;min-height:70px}' +
      '.int2-rcol h4{margin:0 0 6px;font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted,#5a6474)}' +
      '.int2-rcol h4 b{font-size:14px;color:inherit}.int2-rcol ul{list-style:none;margin:0;padding:0;font-size:12px}' +
      '.int2-rcol li{padding:3px 0;border-bottom:1px dashed var(--card-line2,#F0EDF8)}.int2-rcol li:last-child{border-bottom:0}' +
      '.int2-rcol li span{display:block;font-size:10.5px;color:var(--muted,#5a6474)}' +
      '.int2-urgente{border-color:var(--red,#C0392B)}.int2-urgente h4{color:var(--red,#C0392B)}' +
      '.int2-olho{border:1px solid var(--card-line,#E4DFF0);background:var(--card-bg,#fff);border-radius:10px;padding:7px 12px;font-size:12px;cursor:pointer;color:inherit}' +
      '@media (max-width:760px){#page-inteligencia{padding:18px 16px 32px}}';
    doc.head.appendChild(s);
  }

  function menu() {
    if (doc.getElementById('nav-inteligencia')) return;
    var ancora = doc.getElementById('nav-home');
    if (!ancora) return;
    var n = doc.createElement('div');
    n.className = 'sb-nav-item'; n.id = 'nav-inteligencia'; n.title = 'Inteligência';
    n.setAttribute('onclick', "goPage('inteligencia')");
    n.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>Inteligência';
    ancora.parentNode.insertBefore(n, ancora.nextSibling);
  }

  function pagina() {
    if (doc.getElementById('page-inteligencia')) return;
    var home = doc.getElementById('page-home');
    if (!home) return;
    var pg = doc.createElement('div');
    pg.id = 'page-inteligencia'; pg.style.display = 'none';
    home.parentNode.appendChild(pg);
  }

  function dadosDoMes(ano, mes, leve) {
    var MODS = ler('MODULES', []);
    var receita = {}, despesa = {};
    MODS.forEach(function (m) {
      receita[m.id] = tenta('recModMes', m.id, ano, mes) || 0;
      despesa[m.id] = tenta('despesaTotalMesMod', m.id, ano, mes) || 0;
    });
    var linhasMes = tenta('coletaClientesMes', ano, mes) || [];
    if (leve) return { receita: receita, despesa: despesa, despesaEmpresa: tenta('despesaTotalMesMod', '_empresa', ano, mes) || 0, linhasMes: linhasMes, atrasos: null, crm: {} };
    // Meses FECHADOS desde jun/2026 (mesmo corte do aviso ntfy no celular)
    var meses = [], refs = [];
    for (var a = 2026, m = 5; a < ano || (a === ano && m < mes); (m === 11 ? (a++, m = 0) : m++)) {
      meses.push(tenta('coletaClientesMes', a, m) || []); refs.push({ ano: a, mes: m });
    }
    return {
      receita: receita, despesa: despesa,
      despesaEmpresa: tenta('despesaTotalMesMod', '_empresa', ano, mes) || 0,
      linhasMes: linhasMes,
      atrasos: atrasosPorModulo(meses, null, refs),
      crm: resumoLeads(ler('leads', []))
    };
  }

  function desenhar() {
    var pg = doc.getElementById('page-inteligencia');
    if (!pg) return;
    var hoje = new Date(), ano = hoje.getFullYear(), mes = hoje.getMonth();
    var d = dadosDoMes(ano, mes);
    var MODS = ler('MODULES', []);
    var saude = montarSaude(MODS, d);
    var radar = radarContratos(tenta('contratosLista') || [], ano * 12 + mes);
    var pipeTotal = 0, pipeN = 0;
    Object.keys(d.crm).forEach(function (k) { pipeTotal += d.crm[k].abertosValor; pipeN += d.crm[k].abertos; });
    var venc90 = radar.esteMes.length + radar.proxMes.length + radar.em2a3.length;

    var kpis =
      '<div class="int2-kpis">' +
      '<div class="int2-kpi"><span>Receita de ' + MESES_N[mes] + '</span><b>' + din(saude.total.receita) + '</b></div>' +
      '<div class="int2-kpi"><span>Resultado do mês</span><b class="' + (saude.total.resultado >= 0 ? 'int2-pos' : 'int2-neg') + '">' + din(saude.total.resultado) + '</b></div>' +
      '<div class="int2-kpi"><span>Cobranças atrasadas</span><b class="' + (saude.total.atrasadas ? 'int2-alerta' : 'int2-pos') + '">' + saude.total.atrasadas + '</b></div>' +
      '<div class="int2-kpi"><span>Funil em aberto</span><b>' + pipeN + ' <span class="int2-meta">' + din(pipeTotal) + '</span></b></div>' +
      '<div class="int2-kpi"><span>Contratos vencendo (90 dias)</span><b class="' + (venc90 ? 'int2-alerta' : 'int2-pos') + '">' + venc90 + '</b></div>' +
      '</div>';

    var barras = barrasSaude(saude.linhas, d.despesaEmpresa);
    var grafico = barras.length
      ? '<div class="int2-card"><div class="int2-gcab"><h3>Receita × despesa por módulo — ' + MESES_N[mes] + '/' + ano + '</h3>' +
        '<div class="int2-leg"><span><i style="background:#4E38B2"></i>receita</span><span><i style="background:#E0A458"></i>despesa</span></div></div>' +
        '<p class="int2-sub">Barras na mesma escala. À direita, o que sobrou (ou faltou) em cada módulo. Os números completos estão na tabela abaixo.</p>' +
        '<div class="int2-graf" role="img" aria-label="Gráfico de barras: receita e despesa de cada módulo no mês. Os valores estão na tabela abaixo.">' +
        barras.map(function (b) {
          var tip = b.nome + ' — receita ' + din(b.receita) + ' · despesa ' + din(b.despesa) + ' · resultado ' + din(b.resultado);
          return '<div class="int2-gl" title="' + esc(tip) + '"><div class="int2-gn">' + esc(b.icon ? b.icon + ' ' : '') + esc(b.nome) + '</div>' +
            '<div class="int2-gb"><i class="int2-br" style="width:' + b.pctRec + '%"></i><i class="int2-bd" style="width:' + b.pctDesp + '%"></i></div>' +
            '<div class="int2-gr ' + (b.resultado >= 0 ? 'int2-pos' : 'int2-neg') + '">' + (b.resultado >= 0 ? '▲ ' : '▼ ') + din(Math.abs(b.resultado)) + '</div></div>';
        }).join('') + '</div></div>'
      : '';

    // Este mês × mês passado (16/12/2026, Eder): raio-x do que aumentou e do que diminuiu
    var mesAnt = mes === 0 ? 11 : mes - 1, anoAnt = mes === 0 ? ano - 1 : ano;
    var dAnt = dadosDoMes(anoAnt, mesAnt, true);
    var cmp = comparaMeses(saude, montarSaude(MODS, dAnt), d.despesaEmpresa, dAnt.despesaEmpresa);
    var sinal = function (v) { return !ver() ? 'R$ •••' : (v > 0 ? '+' : v < 0 ? '−' : '') + brl(Math.abs(v)); };
    var pct = function (x) { return x.pct == null ? '' : ' · ' + (x.delta > 0 ? '+' : x.delta < 0 ? '−' : '') + String(Math.abs(x.pct)).replace('.', ',') + '%'; };
    // chip da variação: bom (verde) quando a receita/resultado sobe ou a despesa cai
    var chip = function (x, despesa) {
      if (Math.abs(x.delta) < 0.01) return '<span class="int2-d n">igual a ' + MESES_N[mesAnt] + '</span>';
      var bom = despesa ? x.delta < 0 : x.delta > 0;
      return '<span class="int2-d ' + (bom ? 'b' : 'r') + '">' + (x.delta > 0 ? '▲ ' : '▼ ') + sinal(x.delta) + pct(x) + '</span>';
    };
    var cmpK = function (rot, x, despesa) {
      return '<div class="int2-cmpk"><span>' + rot + '</span><b>' + din(x.para) + '</b>' + chip(x, despesa) + '<small>' + MESES_N[mesAnt] + ': ' + din(x.de) + '</small></div>';
    };
    var movLista = function (lista, vazio) {
      if (!lista.length) return '<p class="int2-sub" style="margin:0">' + vazio + '</p>';
      return '<ul>' + lista.map(function (it) {
        return '<li><b>' + esc(it.nome) + '<span class="int2-tipo">' + it.tipo + '</span></b>' +
          '<strong class="' + (it.bom ? 'int2-pos' : 'int2-neg') + '">' + sinal(it.delta) + '</strong>' +
          '<small>' + din(it.de) + ' em ' + MESES_N[mesAnt] + ' → ' + din(it.para) + ' em ' + MESES_N[mes] + (it.tipo === 'despesa' ? (it.bom ? ' · gastou menos' : ' · gastou mais') : '') + '</small></li>';
      }).join('') + '</ul>';
    };
    var comparativo =
      '<div class="int2-card"><h3>' + MESES_N[mes].charAt(0).toUpperCase() + MESES_N[mes].slice(1) + ' × ' + MESES_N[mesAnt] + ' — o que mudou</h3>' +
      '<p class="int2-sub">' + MESES_N[mes].charAt(0).toUpperCase() + MESES_N[mes].slice(1) + ' ainda está em andamento: a receita é a prevista para o mês inteiro. Verde é bom para o caixa (receita que sobe ou despesa que cai); vermelho é o contrário.</p>' +
      '<div class="int2-cmp">' + cmpK('Receita', cmp.total.receita, false) + cmpK('Despesa', cmp.total.despesa, true) + cmpK('Resultado', cmp.total.resultado, false) + '</div>' +
      '<div class="int2-mov">' +
      '<div class="int2-movc"><h4>▲ O que aumentou <span class="int2-meta">(' + cmp.subiu.length + ')</span></h4>' + movLista(cmp.subiu, 'Nada aumentou em relação a ' + MESES_N[mesAnt] + '.') + '</div>' +
      '<div class="int2-movc"><h4>▼ O que diminuiu <span class="int2-meta">(' + cmp.caiu.length + ')</span></h4>' + movLista(cmp.caiu, 'Nada diminuiu em relação a ' + MESES_N[mesAnt] + '.') + '</div>' +
      '</div></div>';

    var funil = function (c) {
      if (!c) return '<td class="int2-zero">—</td>';
      return '<td>' + (c.abertos ? c.abertos + ' em aberto<span class="int2-meta">' + din(c.abertosValor) + '</span>' : '<span class="int2-zero">0</span>') +
        (c.criados ? '<span class="int2-meta">' + c.fechados + ' de ' + c.criados + ' fechados</span>' : '') + '</td>';
    };
    var linhas = saude.linhas.map(function (l) {
      var elev = l.id === 'elev';
      var vazio = !l.receita && !l.despesa && !l.clientes && !l.atrasadas && !(l.crm && l.crm.criados);
      var v = cmp.porMod[l.id];
      var det = (l.atrasoItens || []).length
        ? '<tr class="int2-det" id="int2-det-' + esc(l.id) + '" hidden><td colspan="7"><div class="int2-detbox"><b>Cobranças atrasadas — ' + esc(String(l.label).split('—')[0].trim()) + '</b>' +
          l.atrasoItens.map(function (x) {
            return '<button type="button" class="int2-detl" data-int="rec:' + x.ano + '-' + x.mes + '" title="Abrir a Visão Receita de ' + MESES_N[x.mes] + ' para cobrar ou dar baixa">' +
              '<span>' + esc(x.item) + '</span><span class="int2-meta">' + MESES_N[x.mes] + '/' + x.ano + '</span><span>' + din(x.valor) + '</span><span class="int2-ir">abrir ›</span></button>';
          }).join('') + '</div></td></tr>'
        : '';
      return '<tr' + (vazio ? ' class="int2-zero"' : '') + '><td><button type="button" class="int2-lk" data-int="mod:' + esc(l.id) + '" title="Abrir o módulo"><b>' + esc(l.icon ? l.icon + ' ' : '') + esc(String(l.label).split('—')[0].trim()) + '</b></button>' +
        (l.parcial ? ' <span class="int2-meta" style="display:inline" title="Os números do bureau vivem no Rádio Ops — aqui entra só o que está no hub">parcial</span>' : '') + '</td>' +
        '<td>' + din(l.receita) + (l.clientes ? '<span class="int2-meta">ticket ' + din(l.ticket) + '</span>' : '') + '</td>' +
        '<td>' + din(l.despesa) + '</td>' +
        '<td class="' + (l.resultado >= 0 ? 'int2-pos' : 'int2-neg') + '">' + din(l.resultado) +
        (v && !vazio ? '<div style="margin-top:3px">' + chip(v.resultado, false) + '</div>' : '') +
        (elev && l.resultado ? '<span class="int2-meta" title="Divisão 50/50 com o Jadson, como no Relatório Anual">sua metade: ' + din(l.resultado / 2) + '</span>' : '') + '</td>' +
        '<td>' + (l.clientes || '<span class="int2-zero">0</span>') + (l.emAberto ? '<span class="int2-meta">' + l.emAberto + ' em aberto</span>' : '') + '</td>' +
        '<td>' + (l.atrasadas ? '<button type="button" class="int2-lk" data-int="atr:' + esc(l.id) + '" title="Ver quais são"><span class="int2-alerta">' + l.atrasadas + '</span> ▾<span class="int2-meta" style="display:block">' + din(l.atrasoValor) + '</span></button>' : '<span class="int2-pos">✓</span>') + '</td>' +
        funil(l.crm) + '</tr>' + det;
    }).join('');
    var soltas = saude.soltas.clientes
      ? '<tr><td><b>➕ Avulsas e manuais</b></td><td>' + din(saude.soltas.receita) + '</td><td class="int2-zero">—</td><td>' + din(saude.soltas.receita) + '</td>' +
        '<td>' + saude.soltas.clientes + (saude.soltas.emAberto ? '<span class="int2-meta">' + saude.soltas.emAberto + ' em aberto</span>' : '') + '</td><td class="int2-zero">—</td><td class="int2-zero">—</td></tr>'
      : '';
    var extras = saude.extras.map(function (x) {
      return '<tr><td><b>🛒 ' + esc(nomeProduto(x.id)) + '</b> <span class="int2-meta" style="display:inline">só CRM</span></td><td class="int2-zero" colspan="5">—</td>' + funil(x.crm) + '</tr>';
    }).join('');
    var emp = d.despesaEmpresa
      ? '<tr><td><button type="button" class="int2-lk" data-int="emp" title="Abrir Financeiro › Empresa e ver cada despesa"><b>🏢 Empresa</b></button> <span class="int2-meta" style="display:inline">despesas gerais</span></td><td class="int2-zero">—</td><td>' + din(d.despesaEmpresa) + '</td><td class="int2-neg">−' + din(d.despesaEmpresa) + '</td><td class="int2-zero" colspan="3">—</td></tr>'
      : '';
    var tabela =
      '<div class="int2-card"><h3>Saúde por módulo — ' + MESES_N[mes] + '/' + ano + '</h3>' +
      '<p class="int2-sub">Clique no nome do módulo para abrir e no número de atrasadas para ver quais são. A etiqueta abaixo do resultado compara com ' + MESES_N[mesAnt] + '.</p>' +
      '<div class="int2-tabwrap"><table class="int2-tab"><thead><tr><th>Módulo</th><th>Receita</th><th>Despesa</th><th>Resultado</th><th>Clientes</th><th>Atrasadas</th><th>Funil</th></tr></thead><tbody>' +
      linhas + soltas + extras + emp +
      '<tr class="int2-tot"><td>Total</td><td>' + din(saude.total.receita) + '</td><td>' + din(saude.total.despesa) + '</td>' +
      '<td class="' + (saude.total.resultado >= 0 ? 'int2-pos' : 'int2-neg') + '">' + din(saude.total.resultado) + '</td>' +
      '<td>' + saude.total.clientes + '<span class="int2-meta">' + saude.total.emAberto + ' em aberto</span></td><td>' + (saude.total.atrasadas || '✓') + '</td><td></td></tr>' +
      '</tbody></table></div>' +
      '<details class="int2-como"><summary>Como ler estes números</summary>' +
      '<p>A receita é a PREVISTA do mês (como a Visão Receita); num mês já fechado o Financeiro usa as notas emitidas e pode diferir. Atrasadas são cobranças de meses fechados sem baixa desde jun/2026, sem o bureau (a mesma conta do aviso no celular). O funil não conta leads de condomínio, e permuta não soma em R$.</p>' +
      '<p><b>Empresa</b> não tem receita própria: são as despesas gerais (imposto, contador, equipe, pró-labore), pagas com o que os módulos faturam — por isso a linha fica negativa. O que sobra para a empresa no mês é o <b>Total</b>.</p></details></div>';

    function rcol(titulo, lista, urgente, dicaVazio) {
      var itens = lista.length
        ? '<ul>' + lista.map(function (c) {
            return '<li><b>' + esc(c.nome) + '</b><span>' + esc(c.origem) + ' · ' + din(c.valor) + '/mês · ' + (parseInt(c.meses, 10) || 12) + ' meses</span></li>';
          }).join('') + '</ul>'
        : '<div class="int2-meta">' + esc(dicaVazio || 'Nenhum') + '</div>';
      return '<div class="int2-rcol' + (urgente && lista.length ? ' int2-urgente' : '') + '"><h4><b>' + lista.length + '</b> · ' + esc(titulo) + '</h4>' + itens + '</div>';
    }
    var radarHtml =
      '<div class="int2-card"><h3>Radar de renovação</h3>' +
      '<p class="int2-sub">Vencimento pelo cadastro (início + meses) — confirme o telefone/aditivo pelo aviso "Renovar" da Home, que refina pela data de assinatura. ' +
      (radar.mensais ? radar.mensais + ' contrato(s) mensais (renovação tácita) ficam fora do radar. ' : '') +
      'Contrato sem prazo preenchido assume 12 meses.</p>' +
      '<div class="int2-radar">' +
      rcol('vencem em ' + MESES_N[mes], radar.esteMes, true, 'Nenhum — mês tranquilo') +
      rcol('vencem em ' + MESES_N[(mes + 1) % 12], radar.proxMes, true) +
      rcol('vencem em 2–3 meses', radar.em2a3, false) +
      rcol('novos em ' + MESES_N[mes], radar.novos, false, 'Nenhum contrato novo este mês') +
      rcol('encerraram em ' + MESES_N[(mes + 11) % 12], radar.encerrados, false, 'Nenhum — ninguém saiu') +
      '</div></div>';

    pg.innerHTML =
      '<header style="display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap"><div style="flex:1;min-width:240px"><div class="page-title">📊 Inteligência</div><div class="page-sub">Cada módulo cruzado com o financeiro, a cobrança e o funil — e os contratos que precisam da sua atenção.</div></div>' +
      '<button type="button" class="int2-olho" onclick="try{togglePrivate()}catch(e){};MGBInteligencia.desenhar()" title="Mostrar/ocultar os valores em R$">👁 ' + (ver() ? 'Ocultar valores' : 'Mostrar valores') + '</button></header>' +
      kpis + comparativo + grafico + tabela + radarHtml;
    if (!pg._int2Clique) {
      pg._int2Clique = true;
      pg.addEventListener('click', function (ev) {
        var b = ev.target.closest ? ev.target.closest('[data-int]') : null; if (!b) return;
        var ac = b.getAttribute('data-int');
        try {
          if (ac.indexOf('atr:') === 0) { var d = doc.getElementById('int2-det-' + ac.slice(4)); if (d) d.hidden = !d.hidden; }
          else if (ac.indexOf('mod:') === 0) global.drillMod(ac.slice(4));
          else if (ac === 'emp') { global.goPage('overview'); global.switchOvTab('emp'); }
          else if (ac.indexOf('rec:') === 0) {
            var pr = ac.slice(4).split('-'), sa = doc.getElementById('lanc-ano-sel2'), sm = doc.getElementById('lanc-mes-sel2');
            global.goPage('overview');
            if (sa) sa.value = pr[0]; if (sm) sm.value = pr[1];
            global.switchOvTab('lanc');
          }
        } catch (e) { console.error('inteligencia clique:', e); }
      });
    }
  }

  // A página é só do admin. O acesso.js normalmente barra antes (pode()), mas no caminho
  // degradado (Supabase não carregou) a ordem dos wraps de goPage inverte — então a exibição
  // também confere o perfil aqui, pra nunca abrir dado financeiro pra outro papel.
  function liberado() {
    try {
      var A = global.MGBAcesso;
      if (!A || typeof A.pode !== 'function' || typeof A.perfil !== 'function') return true; // acesso ainda não carregou
      var p = A.perfil();
      return !p || A.pode(p, 'inteligencia');
    } catch (e) { return true; }
  }

  function ligar() {
    estilos(); menu(); pagina();
    var gp = global.goPage;
    if (typeof gp === 'function' && !gp.__int2) {
      var ng = function (p) {
        var r = gp.apply(this, arguments);
        var pg = doc.getElementById('page-inteligencia'), nav = doc.getElementById('nav-inteligencia');
        if (p === 'inteligencia' && liberado()) {
          if (pg) pg.style.display = 'block'; if (nav) nav.classList.add('on');
          try { desenhar(); } catch (e) { console.error('inteligencia:', e); }
        } else { if (pg) pg.style.display = 'none'; if (nav) nav.classList.remove('on'); }
        return r;
      };
      ng.__int2 = true; global.goPage = ng;
    }
    // Troca de perfil: esconde o item pra quem não pode e redesenha (ou fecha) a tela aberta.
    doc.addEventListener('mgb:perfil', function () {
      var ok = liberado();
      var nav = doc.getElementById('nav-inteligencia');
      if (nav) { if (ok) nav.removeAttribute('data-mgb-bloq'); else nav.setAttribute('data-mgb-bloq', ''); }
      var pg = doc.getElementById('page-inteligencia');
      if (pg && pg.style.display !== 'none') {
        if (!ok) { pg.style.display = 'none'; try { global.goPage('home'); } catch (e) {} }
        else try { desenhar(); } catch (e) {}
      }
    });
  }

  global.MGBInteligencia = Object.assign({ desenhar: desenhar }, regras);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ligar); else ligar();
})(typeof window !== 'undefined' ? window : globalThis);
