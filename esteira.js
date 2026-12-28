/* Hub MGB — Esteira de previsão de vendas (21/12/2026, Eder).
 *
 * Só LEITURA: mostra, mês a mês no ano, o que já está fechado e o que o funil pode trazer. Não grava nada.
 * Alimenta-se sozinha de três fontes do próprio hub:
 *   1. receita cadastrada por cliente (módulos + anunciantes da Tela Vertical + vendas avulsas);
 *   2. leads FECHADOS no funil que ainda esperam cadastro (valor mensal × meses do contrato do lead);
 *   3. leads QUENTES do funil (etapa Negociando): valor mensal cheio nos meses da proposta = "previsão para entrar".
 * Três leituras por mês: fechado, previsão para entrar e fechado + previsão.
 * No menu é o item "Previsão de vendas", logo abaixo de "Funil de vendas"; usa a mesma página, escondendo o funil.
 * As regras são puras (testadas em bot/test/esteira.test.js); a tela só desenha.
 */
(function (global) {
  'use strict';
  var doc = global.document;
  var MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  var QUENTE = 'negociando';                                  // etapa "Quente" do funil (o id antigo continua o mesmo)
  var SEM_MENSAL = ['taroba', 'massa', 'radioops', 'condo'];   // produtos em que o valor do lead não é mensalidade
  var MESES_PADRAO = 12;
  // Lojas do Mercadão que estão cadastradas como itens da Rádio Interna (21/12, Eder: "a maioria desses entra na Rádio
  // Mercadão"). Ficam na Rádio Interna só as rádios de rede própria: Leo, Vaapty, MB, Santarém e as Óticas.
  // 22/12 (Eder): "Arel sai da Rádio Mercadão e vai para a Rádio Interna", mesmo que apareça na grade dos Blocos ou no cadastro.
  var FORA_MERCADAO = ['arel'];
  var MERCADAO_LOJAS = ['Odebrecht', 'Andrea Rocha', 'Candy Imports', 'Empório Lavanda', 'Qlaranja', 'Raz', 'Factory Multimarcas', 'Ponto Certo', 'Chinelaria e Yellow Hand'];

  // ── Regras puras ─────────────────────────────────────────────────────────
  function r2(x) { return Math.round((Number(x) || 0) * 100) / 100; }
  function zeros() { return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; }
  function soma(a, b) { return a.map(function (v, i) { return r2(v + b[i]); }); }
  function total(v) { return r2(v.reduce(function (a, x) { return a + x; }, 0)); }
  function mesSeguinte(iso) { var p = String(iso).split('-'), a = Number(p[0]), m = Number(p[1]) + 1; if (m > 12) { m = 1; a++; } return a + '-' + String(m).padStart(2, '0'); }
  // Espalha um valor mensal a partir de 'AAAA-MM' por N meses; devolve os 12 meses do ano pedido.
  function espalhar(inicio, meses, mensal, ano) {
    var out = zeros(); mensal = Number(mensal) || 0; meses = parseInt(meses, 10) || 0;
    if (!/^\d{4}-\d{2}/.test(String(inicio || '')) || !(mensal > 0) || !(meses > 0)) return out;
    var a = Number(String(inicio).slice(0, 4)), m = Number(String(inicio).slice(5, 7)) - 1;
    for (var k = 0; k < meses; k++) { if (a + Math.floor((m + k) / 12) === ano) out[(m + k) % 12] = r2(mensal); }
    return out;
  }
  function temCadastro(l) { return !!(l && l.itemCriado && l.itemCriado !== 'None'); }
  // Lead FECHADO que ainda não virou cadastro: entra na esteira pelo contrato do próprio lead (1º pagamento + meses).
  // Devolve {v:[12]} ou {semDados:true} quando falta valor/meses (Tarobá, Massa, Moinho, condomínio, lead antigo).
  function leadFechadoPendente(l, ano) {
    if (!l || l.estagio !== 'fechado' || temCadastro(l) || l.avulsa) return null;
    var ct = l.contrato || {}, ini = ct.paga || String(ct.inicio || '').slice(0, 7);
    if (l.formaPg === 'permuta' || SEM_MENSAL.indexOf(l.produto) >= 0 || !(Number(l.valor) > 0) || !ini || !(parseInt(ct.meses, 10) > 0)) return { semDados: true };   // permuta não é dinheiro
    return { v: espalhar(ini, ct.meses, l.valor, ano) };
  }
  // Lead QUENTE (etapa Negociando, que na tela se chama Quente): entra na "previsão para entrar" pelo valor mensal CHEIO,
  // nos meses da proposta (l.proposta = {inicio:'AAAA-MM', meses}). Sem proposta preenchida não dá para prever: avisa.
  // Devolve null (não é quente), {semDados}, {semProposta} ou {v:[12], inicio, meses, atrasada}.
  function leadQuentePrevisao(l, ano, hojeMes) {
    if (!l || l.estagio !== QUENTE) return null;
    if (temCadastro(l)) return { jaCliente: true };   // já é cliente cadastrado: a receita dele já está no fechado; somar a proposta contaria em dobro
    if (l.formaPg === 'permuta' || SEM_MENSAL.indexOf(l.produto) >= 0 || !(Number(l.valor) > 0)) return { semDados: true };
    var p = l.proposta || {}, meses = parseInt(p.meses, 10) || 0;
    if (!/^\d{4}-\d{2}$/.test(String(p.inicio || '')) || !(meses > 0)) return { semProposta: true };
    return { inicio: p.inicio, meses: meses, atrasada: p.inicio < hojeMes, v: espalhar(p.inicio, meses, l.valor, ano) };
  }
  // Rádio Mercadão (21/12, Eder): o local (R$ 950) e as lojas que anunciam ficam num grupo só. As lojas vivem como itens da
  // Rádio Interna e/ou no cadastro do Mercadão; a que só existe no cadastro entra pelo valor mensal dele, sem contar duas vezes.
  // linhas = linhas já montadas; nomesMercadao = nomes das lojas (grade dos Blocos + cadastro); cadastro = clientesInfo.mercadao.
  function agruparMercadao(linhas, nomesMercadao, cadastro, ano) {
    var chave = function (n) { return String(n || '').trim().toLowerCase(); }, merc = {}, tem = {};
    (nomesMercadao || []).concat(MERCADAO_LOJAS, Object.keys(cadastro || {})).forEach(function (n) { merc[chave(n)] = true; });
    FORA_MERCADAO.forEach(function (n) { delete merc[n]; });
    var out = (linhas || []).map(function (l) {
      if (l.mod !== 'radio') return l;
      if (FORA_MERCADAO.indexOf(chave(l.nome).replace(/\s*\(.*$/, '')) >= 0) { tem[chave(l.nome).replace(/\s*\(.*$/, '')] = true; return l; }
      var k = chave(l.nome), ehLocal = /^mercad[aã]o\b/.test(k), base = k.replace(/\s*\(.*$/, '');   // "Andrea Rocha (pago e repassado…)" segue a Andrea Rocha
      if (!ehLocal && !merc[k] && !merc[base]) return l;
      tem[k] = true; tem[base] = true; return { mod: 'mercadao', nome: l.nome, v: l.v, src: l.src };   // o nome sem o parêntese também conta, para o cadastro não entrar em dobro
    });
    Object.keys(cadastro || {}).forEach(function (n) {
      var c = cadastro[n] || {}; if (tem[chave(n)]) return;
      out.push({ mod: 'mercadao', nome: n, v: espalhar(c.inicio, c.meses, c.valorMensal, ano) });
    });
    return out;
  }
  // Monta a previsão do ano com as TRÊS leituras (22/12, Eder): fechado, previsão para entrar (quentes) e a soma.
  // linhas = [{mod, nome, v:[12]}] já cadastradas; leads = leads do funil; hojeMes = 'AAAA-MM'.
  function montar(ano, linhas, leads, hojeMes) {
    var fechadas = (linhas || []).filter(function (l) { return l.v.some(Boolean); }).map(function (l) { return { mod: l.mod, nome: l.nome, v: l.v.map(r2), src: l.src }; });
    var pendentes = [], previstas = [], semDados = { fechados: [], abertos: [] }, semProposta = [], jaClientes = [], frios = { n: 0, mensal: 0 }, novas = zeros(), novasN = zeros();
    (leads || []).forEach(function (l) {
      if (!l) return;
      // vendas novas: leads fechados naquele mês (pela data em que foram para Fechado)
      if (l.estagio === 'fechado' && String(l.fechadoEm || '').slice(0, 4) === String(ano)) { var mf = Number(String(l.fechadoEm).slice(5, 7)) - 1; if (mf >= 0 && mf < 12) { novasN[mf]++; novas[mf] = r2(novas[mf] + (SEM_MENSAL.indexOf(l.produto) >= 0 ? 0 : Number(l.valor) || 0)); } }
      var p = leadFechadoPendente(l, ano);
      if (p) { if (p.semDados) semDados.fechados.push(l.nome); else if (p.v.some(Boolean)) pendentes.push({ mod: l.produto, nome: l.nome, v: p.v, lead: l.id, vendedor: l.vendedor || '' }); return; }
      var q = leadQuentePrevisao(l, ano, hojeMes);
      if (q) {
        if (q.jaCliente) jaClientes.push(l.nome); else if (q.semDados) semDados.abertos.push(l.nome); else if (q.semProposta) semProposta.push(l.nome);
        else if (q.v.some(Boolean)) previstas.push({ mod: l.produto, nome: l.nome, v: q.v, inicio: q.inicio, meses: q.meses, atrasada: q.atrasada, lead: l.id, vendedor: l.vendedor || '' });
        return;
      }
      if ((l.estagio === 'novo' || l.estagio === 'contatado') && SEM_MENSAL.indexOf(l.produto) < 0 && l.formaPg !== 'permuta' && Number(l.valor) > 0) { frios.n++; frios.mensal = r2(frios.mensal + Number(l.valor)); }
    });
    var somar = function (L) { return L.reduce(function (a, l) { return soma(a, l.v); }, zeros()); };
    var tc = somar(fechadas), tp = somar(pendentes), tf = soma(tc, tp), tq = somar(previstas);
    return { ano: ano, fechadas: fechadas, pendentes: pendentes, previstas: previstas, semDados: semDados, semProposta: semProposta, jaClientes: jaClientes, frios: frios,
      novas: novas, novasN: novasN, totCadastrado: tc, totPendente: tp, totFechado: tf, totPrevisto: tq, totTotal: soma(tf, tq) };
  }
  // Último mês com valor quando o contrato acaba antes de dezembro (-1 = vai até o fim do ano ou não tem valor).
  function fimNoAno(v) { for (var i = 11; i >= 0; i--) if (v[i] > 0) return i < 11 ? i : -1; return -1; }

  var regras = { espalhar: espalhar, leadFechadoPendente: leadFechadoPendente, leadQuentePrevisao: leadQuentePrevisao, agruparMercadao: agruparMercadao, montar: montar, fimNoAno: fimNoAno, total: total, mesSeguinte: mesSeguinte };
  if (typeof module !== 'undefined' && module.exports) module.exports = regras;
  if (!doc) return;

  // ── Leitura do hub (não grava nem chama save: usa as mesmas leituras das outras telas) ──
  function ler(nome, padrao) { try { var v = (0, eval)(nome); return v == null ? padrao : v; } catch (e) { return padrao; } }
  function fn(nome) { var f = ler(nome, null); return typeof f === 'function' ? f : null; }
  // Rádio Moinho (22/12, Eder: "precisa colocar o Rádio Ops, se conectando com ele para preencher automático"). O hub só
  // sincroniza o ANO ATUAL do Rádio Ops; para os outros anos a previsão busca aqui, guarda à parte (rops_prev_<ano>, sem
  // mexer no cache do hub) e redesenha quando chega. Só leitura: mesma chamada e mesma chave do painel do Rádio Ops.
  var rops = { pedindo: {}, tentou: {}, aviso: '' };
  function ropsAno(ano, v) {
    rops.aviso = '';
    var LS = global.localStorage, cache = null, prev = null, chave = '';
    try { cache = JSON.parse(LS.getItem('rops_cache') || 'null'); } catch (e) {}
    try { chave = (LS.getItem('rops_chave') || '').trim(); } catch (e) {}
    var temAno = !!(cache && (cache.meses || []).some(function (x) { return String(x.mes).slice(0, 4) === String(ano); }));
    if (temAno) return v;
    try { prev = JSON.parse(LS.getItem('rops_prev_' + ano) || 'null'); } catch (e) {}
    if (prev && prev.meses) { v = zeros(); prev.meses.forEach(function (x) { var k = Number(String(x.mes).slice(5, 7)) - 1; if (String(x.mes).slice(0, 4) === String(ano) && k >= 0 && k < 12) v[k] = r2(x.notaMGB); }); }
    var velho = !prev || (Date.now() - (prev.em || 0)) > 3 * 3600e3, url = ler('ROPS_EXEC', '');
    if (!chave) rops.aviso = 'Rádio Moinho: este navegador não tem a chave do Rádio Ops, então ele não entra. Abra o Rádio Ops no menu e informe a chave.';
    else if (velho && url && global.fetch && !rops.pedindo[ano] && !rops.tentou[ano]) {
      rops.pedindo[ano] = true;
      global.fetch(url + '?rel=json&chave=' + encodeURIComponent(chave) + '&ano=' + ano + '&t=' + Date.now(), { credentials: 'omit', redirect: 'follow' })
        .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .then(function (d) { if (!d || !d.meses) throw new Error('sem meses'); LS.setItem('rops_prev_' + ano, JSON.stringify({ em: Date.now(), meses: d.meses.map(function (x) { return { mes: x.mes, notaMGB: Number(x.notaMGB) || 0 }; }) })); })
        .catch(function () { rops.tentou[ano] = 'erro'; })
        .then(function () { rops.pedindo[ano] = false; if (!rops.tentou[ano]) rops.tentou[ano] = 'ok'; if (ligada()) atualizar(); });
    }
    if (chave) rops.aviso = rops.pedindo[ano] ? 'Rádio Moinho: buscando ' + ano + ' no Rádio Ops…'
      : rops.tentou[ano] === 'erro' && !prev ? 'Rádio Moinho: não consegui falar com o Rádio Ops agora para trazer ' + ano + '.'
      : !v.some(Boolean) ? 'Rádio Moinho: o Rádio Ops ainda não tem nota prevista em ' + ano + '. Assim que as frentes de ' + ano + ' forem lançadas lá, entram aqui sozinhas.' : '';
    return v;
  }
  function linhasDoHub(ano) {
    var out = [], MODULES = ler('MODULES', []), recOfMes = fn('recOfMes');
    MODULES.forEach(function (m) {
      if (m.id === 'elev') {   // Tela Vertical: a receita é por anunciante (os condomínios são só rateio)
        ler('anunciantes', []).forEach(function (a) { if (a && a.inicio && a.valor) out.push({ mod: 'elev', nome: a.nome, v: espalhar(a.inicio, a.meses || 1, a.valor, ano), src: { tipo: 'anunc', id: a.id } }); });
        return;
      }
      if (!recOfMes) return;
      (m.items || []).forEach(function (item) { var v = zeros(); for (var k = 0; k < 12; k++) v[k] = r2(recOfMes(m.id, item, ano, k));
        if (m.id === 'radioops') v = ropsAno(ano, v);
        out.push({ mod: m.id, nome: item, v: v, src: m.id === 'radioops' ? { tipo: 'rops' } : { tipo: 'rec', mod: m.id, item: item } }); });
    });
    var L = ler('MGBLancar', null), av = ler('receitasAvulsas', null);
    if (L && L.receitasDoMes && av) { var porItem = {}; for (var k = 0; k < 12; k++) L.receitasDoMes(av, ano, k).forEach(function (x) { var n = L.itemReceita(x); porItem[n] = porItem[n] || zeros(); porItem[n][k] = r2(porItem[n][k] + (Number(x.valor) || 0)); });
      Object.keys(porItem).forEach(function (n) { out.push({ mod: '_avulsa', nome: n, v: porItem[n] }); }); }
    // Receita avulsa digitada direto no mês (fora de cliente). Lê o objeto sem criar chave.
    var fin = ler('fin', {}) || {}, fa = fin[ano] || {}, man = zeros(), k2;
    for (k2 = 0; k2 < 12; k2++) man[k2] = r2((fa[k2] || {}).receita);
    if (man.some(Boolean)) out.push({ mod: '_avulsa', nome: 'Receita avulsa do mês (lançada à mão)', v: man });
    // Rádio Mercadão num grupo só: o local + as lojas (grade dos Blocos e cadastro do Mercadão)
    var nomesMerc = [], N = ler('MGBNovo', null);
    try { if (N && N.ocupacaoBlocos) nomesMerc = N.ocupacaoBlocos(JSON.parse(global.localStorage.getItem('mgb_blocos_v4')) || {}).nomes || []; } catch (e) {}
    return agruparMercadao(out, nomesMerc, (ler('clientesInfo', {}) || {}).mercadao || {}, ano);
  }

  // ── Tela ─────────────────────────────────────────────────────────────────
  var st = { ano: null, mes: null, aberto: {} };
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(v) { return 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function curto(v) { return Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 }); }
  function nomeMod(id) {
    if (id === '_avulsa') return 'Vendas e receitas avulsas'; if (id === 'mercadao') return 'Rádio Mercadão';
    var m = ler('MODULES', []).filter(function (x) { return x.id === id; })[0]; return m ? String(m.label || id).split('—')[0].trim() : id;
  }
  function css() {
    if (doc.getElementById('est-css')) return;
    var s = doc.createElement('style'); s.id = 'est-css';
    s.textContent =
            '#page-leads.esteira-on>*:not(#leads-esteira):not(#lead-modal):not(#leads-toast){display:none!important}' +
      '#leads-esteira{display:none;padding:22px 28px 40px;font-family:"DM Sans",system-ui,sans-serif;color:#241A38}#page-leads.esteira-on #leads-esteira{display:block}' +
      '.est-topo{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px}.est-sub{font-size:12.5px;color:#6B7280}' +
      '.est-seg{display:inline-flex;background:#EFEBF7;border-radius:10px;padding:3px}.est-seg button{border:0;background:transparent;font:inherit;font-weight:600;color:#6B7280;padding:6px 14px;border-radius:8px;cursor:pointer}.est-seg button.on{background:#fff;color:#4E38B2;box-shadow:0 1px 3px rgba(42,23,96,.15)}' +
      '.est-sel{font:inherit;font-weight:600;border:1px solid #CFC7E6;border-radius:10px;padding:6px 10px;background:#fff;color:#2A1760;min-height:36px}' +
      '.est-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin-bottom:14px}.est-kpi{background:#fff;border:1px solid #E4DDF1;border-radius:14px;padding:14px 16px}' +
      '.est-kpi .l{font-size:11px;text-transform:uppercase;letter-spacing:.6px;color:#6B7280;font-weight:600}.est-kpi .v{font-family:"DM Mono",ui-monospace,monospace;font-size:24px;margin-top:4px}.est-kpi .d{font-size:11.5px;color:#6B7280;margin-top:2px}' +
      '.est-card{background:#fff;border:1px solid #E4DDF1;border-radius:14px;padding:16px;margin-bottom:14px}.est-card h3{font-size:15px;margin:0 0 4px;font-weight:700}' +
      '.est-leg{display:flex;flex-wrap:wrap;gap:16px;font-size:12px;color:#6B7280;margin:6px 0 2px}.est-leg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-2px}' +
      '#leads-esteira svg text{font-family:"DM Sans",sans-serif;fill:#6B7280;font-size:11px}#leads-esteira svg .val{fill:#241A38;font-weight:600;font-size:10.5px}' +
      '.est-rolo{overflow-x:auto;border:1px solid #E4DDF1;border-radius:12px;margin-top:10px}.est-rolo table{border-collapse:collapse;width:100%;font-size:12.5px;min-width:1060px}' +
      '.est-rolo th,.est-rolo td{padding:6px 8px;text-align:right;white-space:nowrap;border-bottom:1px solid #F1EDF9}.est-rolo th{font-size:10.5px;text-transform:uppercase;letter-spacing:.5px;color:#6B7280;background:#FBFAFD}' +
      '.est-rolo th:first-child,.est-rolo td:first-child{text-align:left;position:sticky;left:0;background:#fff;min-width:220px;max-width:260px;overflow:hidden;text-overflow:ellipsis;border-right:1px solid #F1EDF9}.est-rolo th:first-child{background:#FBFAFD}' +
      '.est-rolo td.z{color:#C9C2D9}.est-rolo td.fim{box-shadow:inset -3px 0 0 #A16207}.est-rolo td.hoje,.est-rolo th.hoje{background:#F7F3FF}' +
      '.est-rolo tr.grp td,.est-rolo tr.grp td:first-child{background:#F1EDF9;font-weight:700;cursor:pointer}.est-rolo tr.tot td,.est-rolo tr.tot td:first-child{font-weight:700;background:#EFEAFB;border-top:2px solid #4E38B2}' +
      '.est-rolo tr.tot2 td,.est-rolo tr.tot2 td:first-child{font-weight:700;background:#FDF3F8}.est-rolo tr.pend td:first-child{color:#7A5200}.est-rolo tr.prev td{color:#9D2B67}.est-rolo tr.prev td:first-child{color:#241A38}' +
      '.est-tag{display:inline-block;font-size:10px;font-weight:600;border-radius:999px;padding:1px 7px;margin-left:6px;background:#F1EDF9;color:#6B7280}.est-tag.a{background:#FFF1D6;color:#7A5200}.est-tag.r{background:#FCE7F3;color:#9D174D}' +
      '.est-lk{cursor:pointer;border-bottom:1px dotted #9A8FC2}.est-lk:hover{color:#4E38B2;border-bottom-color:#4E38B2}.est-rolo td.ed{cursor:text}.est-rolo td.ed:hover{box-shadow:inset 0 0 0 1px #6C55DB;background:#fff}.est-rolo td.mud{background:#FFF7DB;font-weight:700}' +
      '.est-in{width:76px;font:inherit;text-align:right;border:1px solid #6C55DB;border-radius:6px;padding:2px 5px;background:#fff;color:#241A38}' +
      '#est-pop{position:fixed;display:none;z-index:99998;width:310px;background:#fff;border:1px solid #CFC7E6;border-radius:12px;padding:12px 14px;font-size:12.5px;box-shadow:0 10px 28px rgba(42,23,96,.22)}.est-pop-b{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}' +
      '.est-pop-b button{font:inherit;font-weight:600;border:1px solid #CFC7E6;background:#fff;color:#2A1760;border-radius:8px;padding:7px 10px;cursor:pointer;min-height:34px}.est-pop-b button[data-modo="mes"],.est-pop-b button[data-modo="diante"]{background:#4E38B2;border-color:#4E38B2;color:#fff}.est-pop-av{color:#9A4A00;margin-top:6px;font-size:11.5px}.est-pop-av:empty{display:none}' +
      '.est-nota{font-size:11.5px;color:#6B7280;margin-top:8px;line-height:1.5}#est-tip{position:fixed;pointer-events:none;background:#2A1760;color:#fff;border-radius:8px;padding:7px 10px;font-size:12px;display:none;z-index:99999;box-shadow:0 6px 18px rgba(0,0,0,.2)}' +
      '@media (max-width:640px){#leads-esteira{padding:6px 12px 30px}.est-rolo th:first-child,.est-rolo td:first-child{min-width:150px;max-width:150px}}';
    doc.head.appendChild(s);
  }
  function cels(v, marcaFim, mesHoje, ed) {
    var fim = marcaFim ? fimNoAno(v) : -1;
    return v.map(function (x, i) { return '<td class="' + (x ? '' : 'z') + (i === fim ? ' fim' : '') + (i === mesHoje ? ' hoje' : '') + (ed ? ' ed' : '') + '"' + (ed ? ' data-m="' + i + '" title="' + (i === fim ? 'Último mês do contrato. ' : '') + 'Clique para mudar o valor"' : i === fim ? ' title="Último mês do contrato"' : '') + '>' + (x ? curto(x) : '·') + '</td>'; }).join('') + '<td><b>' + curto(total(v)) + '</b></td>';
  }
  function grafico(E, usarFunil, mesSel) {
    var W = 1100, H = 240, pl = 46, pb = 26, pt = 20, iw = (W - pl - 8) / 12, bw = Math.min(46, iw * 0.62);
    var pilha = E.totFechado.map(function (v, i) { return v + (usarFunil ? E.totPrevisto[i] : 0); }), max = Math.max.apply(null, pilha.concat([1]));
    var passo = Math.pow(10, Math.floor(Math.log10(max))); if (max / passo < 2.5) passo /= 2; var topo = Math.ceil(max / passo) * passo;
    var y = function (v) { return pt + (H - pt - pb) * (1 - v / topo); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block" role="img" aria-label="Receita prevista mês a mês em ' + E.ano + '">' +
      '<defs><pattern id="est-hach" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#F6C6DE"/><rect width="3" height="6" fill="#E879B0"/></pattern></defs>';
    for (var t = 0; t <= topo + 0.001; t += passo) s += '<line x1="' + pl + '" x2="' + W + '" y1="' + y(t) + '" y2="' + y(t) + '" stroke="#EDE8F5"/><text x="' + (pl - 6) + '" y="' + (y(t) + 4) + '" text-anchor="end">' + (t >= 1000 ? (t / 1000).toLocaleString('pt-BR') + ' mil' : t) + '</text>';
    E.totFechado.forEach(function (v, i) {
      var x = pl + iw * i + (iw - bw) / 2, yf = y(v), p = usarFunil ? E.totPrevisto[i] : 0, yp = y(v + p);
      if (v > 0) s += '<rect x="' + x + '" y="' + yf + '" width="' + bw + '" height="' + (y(0) - yf) + '" rx="' + (p > 0 ? 0 : 4) + '" fill="#4E38B2"/>';
      if (p > 0) s += '<rect x="' + x + '" y="' + yp + '" width="' + bw + '" height="' + Math.max(0, yf - yp - 2) + '" rx="3" fill="url(#est-hach)"/>';
      if (v + p > 0) s += '<text class="val" x="' + (x + bw / 2) + '" y="' + (yp - 5) + '" text-anchor="middle">' + curto(v + p) + '</text>';
      s += '<text x="' + (x + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle"' + (i === mesSel ? ' style="fill:#2A1760;font-weight:700"' : '') + '>' + MESES[i] + '</text>' + (i === mesSel ? '<rect x="' + (pl + iw * i + 3) + '" y="' + (pt - 14) + '" width="' + (iw - 6) + '" height="' + (H - pt - pb + 14) + '" rx="8" fill="none" stroke="#CFC7E6" stroke-dasharray="4 3"/>' : '') + '<rect class="est-alvo" style="cursor:pointer" data-i="' + i + '" x="' + (pl + iw * i) + '" y="' + pt + '" width="' + iw + '" height="' + (H - pt - pb) + '" fill="transparent"/>';
    });
    return s + '</svg>';
  }
  function desenhar() {
    var box = doc.getElementById('leads-esteira'); if (!box) return;
    var h = new Date(), hojeMes = h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0');
    if (!st.ano) st.ano = h.getFullYear();
    var ano = st.ano, mesHoje = ano === h.getFullYear() ? h.getMonth() : -1;
    if (st.mes == null || st.mes < 0 || st.mes > 11) st.mes = mesHoje >= 0 ? mesHoje : 0;
    var ms = st.mes, rot = MESES[ms] + '/' + ano;
    var E = montar(ano, linhasDoHub(ano), ler('leads', []), hojeMes);
    var anos = [h.getFullYear() - 1, h.getFullYear(), h.getFullYear() + 1];
    var atras = E.previstas.filter(function (l) { return l.atrasada; });
    var html = '<div class="est-topo"><div><div style="font-size:22px;font-weight:700;letter-spacing:-.3px">Previsão de vendas</div><div class="est-sub">Mês a mês: o que já está fechado, o que está quente para entrar e a soma dos dois. Alimentada sozinha pelo cadastro e pelo funil.</div></div>' +
      '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div class="est-seg">' + anos.map(function (a) { return '<button data-ano="' + a + '" class="' + (a === ano ? 'on' : '') + '">' + a + '</button>'; }).join('') + '</div>' +
      '<label class="est-sub" for="est-mes" style="font-weight:600">Mês</label><select id="est-mes" class="est-sel">' + MESES.map(function (m, i) { return '<option value="' + i + '"' + (i === ms ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></div></div>';
    html += '<div class="est-kpis">' +
      '<div class="est-kpi"><div class="l">Fechado em ' + rot + '</div><div class="v">' + brl(E.totFechado[ms]) + '</div><div class="d">' + (E.novasN[ms] ? E.novasN[ms] + (E.novasN[ms] === 1 ? ' venda nova' : ' vendas novas') + ' no mês' + (E.novas[ms] ? ' (' + brl(E.novas[ms]) + '/mês)' : '') : 'nenhuma venda nova no mês') + ' · ano: ' + brl(total(E.totFechado)) + '</div></div>' +
      '<div class="est-kpi"><div class="l">Previsão para entrar</div><div class="v" style="color:#9D2B67">' + brl(E.totPrevisto[ms]) + '</div><div class="d">' + (function (n) { return n + (n === 1 ? ' quente' : ' quentes'); })(E.previstas.filter(function (l) { return l.v[ms] > 0; }).length) + ' no mês · ano: ' + brl(total(E.totPrevisto)) + '</div></div>' +
      '<div class="est-kpi" style="border-color:#4E38B2"><div class="l">Fechado + previsão</div><div class="v">' + brl(E.totTotal[ms]) + '</div><div class="d">ano: ' + brl(total(E.totTotal)) + '</div></div></div>';
    html += '<div class="est-card"><h3>Mês a mês</h3><div class="est-leg"><span><i style="background:#4E38B2"></i>Fechado</span><span><i style="background:repeating-linear-gradient(45deg,#E879B0 0 3px,#F6C6DE 3px 6px)"></i>Previsão para entrar (quentes)</span><span>Clique num mês para ver os números dele.</span></div>' + grafico(E, true, ms) + '</div>';

    st.rows = [];
    var t = '<tr><th>Cliente</th>' + MESES.map(function (m, i) { return '<th class="' + (i === ms ? 'hoje' : '') + '">' + m + '</th>'; }).join('') + '<th>Ano</th></tr>';
    var ordem = []; ler('MODULES', []).forEach(function (m) { ordem.push(m.id); if (m.id === 'radio') ordem.push('mercadao'); }); if (ordem.indexOf('mercadao') < 0) ordem.push('mercadao'); ordem.push('_avulsa');
    ordem.forEach(function (id) {
      var L = E.fechadas.filter(function (l) { return l.mod === id; }); if (!L.length) return;
      var sub = L.reduce(function (a, l) { return soma(a, l.v); }, zeros()), ab = st.aberto[id] !== false;
      t += '<tr class="grp" data-grp="' + id + '"><td>' + (ab ? '▾ ' : '▸ ') + esc(nomeMod(id)) + ' <span class="est-tag">' + L.length + '</span></td>' + cels(sub, false, ms) + '</tr>';
      if (ab) L.sort(function (a, b) { return total(b.v) - total(a.v); }).forEach(function (l) { var ed = !!(l.src && l.src.tipo === 'rec'), r = st.rows.push(l) - 1;
        t += '<tr data-r="' + r + '"><td title="' + esc(l.nome) + '">' + (l.src ? '<span class="est-lk" data-go="' + r + '">' + esc(l.nome) + '</span>' : esc(l.nome)) + '</td>' + cels(l.v, true, ms, ed) + '</tr>'; });
    });
    if (E.pendentes.length) {
      t += '<tr class="grp" data-grp="_pend"><td>' + (st.aberto._pend !== false ? '▾ ' : '▸ ') + 'Fechado no funil, esperando cadastro <span class="est-tag a">' + E.pendentes.length + '</span></td>' + cels(E.totPendente, false, ms) + '</tr>';
      if (st.aberto._pend !== false) E.pendentes.forEach(function (l) { t += '<tr class="pend"><td title="' + esc(l.nome) + '"><span class="est-lk" data-lead="' + esc(l.lead) + '">' + esc(l.nome) + '</span><span class="est-tag">' + esc(nomeMod(l.mod)) + '</span>' + (l.vendedor ? '<span class="est-tag">' + esc(l.vendedor) + '</span>' : '') + '</td>' + cels(l.v, true, ms) + '</tr>'; });
    }
    t += '<tr class="grp" data-grp="_prev"><td>' + (st.aberto._prev !== false ? '▾ ' : '▸ ') + 'Quentes: previsão para entrar <span class="est-tag r">' + E.previstas.length + '</span></td>' + cels(E.totPrevisto, false, ms) + '</tr>';
    if (st.aberto._prev !== false) E.previstas.forEach(function (l) { t += '<tr class="prev"><td title="' + esc(l.nome) + '"><span class="est-lk" data-lead="' + esc(l.lead) + '">' + esc(l.nome) + '</span><span class="est-tag">' + esc(nomeMod(l.mod)) + '</span>' + (l.atrasada ? '<span class="est-tag a">início já passou</span>' : '') + (l.vendedor ? '<span class="est-tag">' + esc(l.vendedor) + '</span>' : '') + '</td>' + cels(l.v, false, ms) + '</tr>'; });
    t += '<tr class="tot"><td>Fechado</td>' + cels(E.totFechado, false, ms) + '</tr>' +
      '<tr class="tot2 prev"><td>Previsão para entrar</td>' + cels(E.totPrevisto, false, ms) + '</tr>' +
      '<tr class="tot"><td>Fechado + previsão</td>' + cels(E.totTotal, false, ms) + '</tr>';
    var notas = ['<b>Previsão para entrar</b> = leads na etapa Quente, pelo valor mensal cheio, nos meses da proposta (preenchidos no lead). Quando o lead fecha, sai da previsão e entra no fechado.'];
    if (E.semProposta.length) notas.push('⚠ Quentes sem meses de proposta (fora da previsão até preencher no lead): ' + E.semProposta.map(esc).join(', ') + '.');
    if (atras.length) notas.push('⚠ Quentes com início previsto que já passou sem fechar: ' + atras.map(function (l) { return esc(l.nome); }).join(', ') + '. Remarque a proposta ou dê como perdido.');
    if (E.jaClientes.length) notas.push('Quentes que já são clientes cadastrados (a receita atual já está no fechado; a proposta nova não é somada): ' + E.jaClientes.map(esc).join(', ') + '.');
    if (E.frios.n) notas.push('Ainda frios (Novo e Contatado, fora da previsão): ' + E.frios.n + (E.frios.n === 1 ? ' lead, ' : ' leads, ') + brl(E.frios.mensal) + ' por mês se todos fechassem.');
    if (E.semDados.fechados.length) notas.push('Fechados no funil sem valor mensal, sem meses de contrato ou em permuta (não entram na conta): ' + E.semDados.fechados.map(esc).join(', ') + '.');
    if (E.semDados.abertos.length) notas.push('Quentes fora da previsão por não terem mensalidade (Tarobá, Massa, Moinho, condomínio, permuta ou sem valor): ' + E.semDados.abertos.map(esc).join(', ') + '.');
    notas.push('A barrinha amarela marca o último mês do contrato no ano. Tarobá e Rede Massa são lançados mês a mês: os meses futuros ficam vazios até o lançamento. Tela Vertical se muda no cadastro do anunciante e Rádio Moinho vem do Rádio Ops: clique no nome para abrir.');
    if (rops.aviso) notas.push('📻 ' + esc(rops.aviso));
    html += '<div class="est-card"><h3>Lançamento mês a mês</h3><div class="est-sub">Clique num valor para mudar: grava direto no contrato do cliente. Clique no nome do cliente para abrir o cadastro dele. O nome do produto abre ou fecha a lista.</div><div class="est-rolo"><table>' + t + '</table></div><div class="est-nota">' + notas.join('<br>') + '</div></div><div id="est-tip"></div><div id="est-pop"></div>';
    box.innerHTML = html;

    [].forEach.call(box.querySelectorAll('[data-ano]'), function (b) { b.onclick = function () { st.ano = Number(b.getAttribute('data-ano')); st.mes = null; desenhar(); }; });
    box.querySelector('#est-mes').onchange = function () { st.mes = Number(this.value); desenhar(); };
    [].forEach.call(box.querySelectorAll('tr.grp'), function (tr) { tr.onclick = function () { var k = tr.getAttribute('data-grp'); st.aberto[k] = st.aberto[k] === false; desenhar(); }; });
    var abrirFonte = fn('previsaoAbrirFonte');
    [].forEach.call(box.querySelectorAll('.est-lk'), function (a) {
      a.onclick = function (ev) {
        ev.stopPropagation(); if (!abrirFonte) return;
        if (a.hasAttribute('data-lead')) { abrirFonte('lead', Number(a.getAttribute('data-lead'))); return; }
        var s = (st.rows[Number(a.getAttribute('data-go'))] || {}).src; if (!s) return;
        if (s.tipo === 'rec') abrirFonte('rec', s.mod, s.item); else abrirFonte(s.tipo, s.id);
      };
    });
    [].forEach.call(box.querySelectorAll('td.ed'), function (td) { td.onclick = function () { var pp = doc.getElementById('est-pop'); if (pp && pp.style.display === 'block') { fecharPop(); desenhar(); return; }   // havia uma mudança esperando confirmação: o clique só desiste dela
      editar(td, st.rows[Number(td.parentNode.getAttribute('data-r'))], Number(td.getAttribute('data-m')), ano, hojeMes); }; });
    var tip = box.querySelector('#est-tip');
    [].forEach.call(box.querySelectorAll('.est-alvo'), function (r) {
      var i = Number(r.getAttribute('data-i'));
      r.onclick = function () { st.mes = i; desenhar(); };
      r.onmousemove = function (ev) {
        tip.innerHTML = '<b>' + MESES[i] + '/' + ano + '</b><br>Fechado: ' + brl(E.totFechado[i]) + '<br>Previsão para entrar: ' + brl(E.totPrevisto[i]) + '<br>Fechado + previsão: ' + brl(E.totTotal[i]);
        tip.style.display = 'block'; tip.style.left = Math.min(ev.clientX + 14, global.innerWidth - 230) + 'px'; tip.style.top = (ev.clientY + 14) + 'px'; };
      r.onmouseleave = function () { tip.style.display = 'none'; };
    });
  }
  // ── Mudar o valor de um mês direto na tabela (22/12, Eder). Grava na fonte pelo hub (recEditarMesGravar). ──
  function lerValor(txt) {
    var s = String(txt == null ? '' : txt).replace(/R\$|\s/g, ''); if (s === '') return null;   // campo vazio = desistiu (para zerar, digite 0)
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    var n = Number(s); return isFinite(n) && n >= 0 ? r2(n) : null;
  }
  function fecharPop() { var p = doc.getElementById('est-pop'); if (p) { p.style.display = 'none'; p.innerHTML = ''; } }
  function editar(td, linha, i, ano, hojeMes) {
    if (!linha || !linha.src || td.querySelector('input')) return;
    fecharPop();
    var antes = r2(linha.v[i]), comp = ano + '-' + String(i + 1).padStart(2, '0'), feito = false;
    var inp = doc.createElement('input'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.className = 'est-in';
    inp.value = antes ? String(antes).replace('.', ',') : ''; inp.setAttribute('aria-label', linha.nome + ', ' + MESES[i] + '/' + ano);
    td.textContent = ''; td.appendChild(inp); inp.focus(); inp.select();
    var sair = function (gravar) {
      if (feito) return; feito = true;
      var novo = gravar ? lerValor(inp.value) : null;
      if (novo == null || Math.abs(novo - antes) < 0.005) { desenhar(); return; }   // nada mudou (ou valor inválido): não grava
      perguntar(td, linha, i, ano, comp, antes, novo, comp < hojeMes);
    };
    inp.onkeydown = function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); sair(true); } else if (ev.key === 'Escape') sair(false); };
    inp.onblur = function () { sair(true); };
    inp.onclick = function (ev) { ev.stopPropagation(); };
  }
  function perguntar(td, linha, i, ano, comp, antes, novo, passado) {
    var mensal = !!(fn('modMensal') && fn('modMensal')(linha.src.mod)), rotMes = MESES[i] + '/' + ano;
    var gravar = function (modo) {
      var G = fn('recEditarMesGravar'), r = G ? G(linha.src.mod, linha.src.item, comp, novo, modo) : { erro: 'Atualize a página e tente de novo.' };
      if (r && r.erro) { var e = doc.getElementById('est-pop-erro'); if (e) e.textContent = r.erro; return; }
      fecharPop(); var T = fn('mostrarToast'); if (T) T('✓ ' + linha.nome + ': ' + rotMes + (modo === 'diante' ? ' em diante' : '') + ' = ' + brl(novo));
      desenhar();
    };
    var p = doc.getElementById('est-pop'); if (!p) { desenhar(); return; }   // toda mudança passa pela confirmação, inclusive Tarobá e Massa
    td.textContent = novo ? curto(novo) : '·'; td.classList.add('mud');
    var b = td.getBoundingClientRect();
    p.innerHTML = '<div style="font-weight:700;margin-bottom:2px">' + esc(linha.nome) + '</div><div>' + rotMes + ': ' + brl(antes) + ' → <b>' + brl(novo) + '</b></div>' +
      (passado ? '<div class="est-pop-av">Este mês já passou: mudar altera o histórico e os relatórios dele.</div>' : '') + (novo === 0 ? '<div class="est-pop-av">Zerar tira a receita ' + (mensal ? 'deste mês.' : 'do contrato a partir daqui.') + '</div>' : '') +
      '<div class="est-pop-b"><button data-modo="mes">Só ' + rotMes + '</button>' + (!mensal && antes > 0 ? '<button data-modo="diante">De ' + rotMes + ' em diante</button>' : '') + '<button data-modo="">Cancelar</button></div><div id="est-pop-erro" class="est-pop-av" role="alert"></div>';
    p.style.display = 'block';
    p.style.left = Math.max(8, Math.min(b.left, global.innerWidth - 330)) + 'px'; p.style.top = Math.min(b.bottom + 6, global.innerHeight - 170) + 'px';
    [].forEach.call(p.querySelectorAll('button'), function (bt) { bt.onclick = function () { var m = bt.getAttribute('data-modo'); if (!m) { fecharPop(); desenhar(); } else gravar(m); }; });
    var pb = p.querySelector('button'); if (pb) pb.focus();
  }
  // "Previsão de vendas" é um item do menu, logo abaixo de "Funil de vendas" (21/12, Eder). Usa a mesma página do
  // funil: com a classe esteira-on o funil some e só a previsão aparece. Entrar em "Funil de vendas" desliga (goPage).
  function garantir() {
    var pg = doc.getElementById('page-leads'); if (!pg) return null;
    css();
    var box = doc.getElementById('leads-esteira');
    if (!box) { box = doc.createElement('div'); box.id = 'leads-esteira'; pg.insertBefore(box, pg.firstChild); }
    return box;
  }
  function ligada() { var pg = doc.getElementById('page-leads'); return !!(pg && pg.classList.contains('esteira-on')); }
  function atualizar() {
    var box = garantir(); if (!box) return;
    try { desenhar(); } catch (e) { console.error('esteira:', e); box.innerHTML = '<div class="est-card">Não consegui montar a previsão agora. Atualize a página e tente de novo.</div>'; }
  }
  function marcarMenu(on) {
    var a = doc.getElementById('nav-previsao'), f = doc.getElementById('nav-leads');
    if (a) a.classList.toggle('on', on); if (f && on) f.classList.remove('on');
  }
  function abrir() {
    var box = garantir(); if (!box) return;
    doc.getElementById('page-leads').classList.add('esteira-on'); marcarMenu(true); atualizar();
    try { global.scrollTo(0, 0); } catch (e) {}
  }
  function fechar() { var pg = doc.getElementById('page-leads'); if (pg) pg.classList.remove('esteira-on'); marcarMenu(false); }
  // Com a previsão à vista, qualquer mudança no funil (lead salvo, fechado, apagado) redesenha a tabela na hora.
  var bl = global.buildLeads;
  if (typeof bl === 'function' && !bl.__est) {
    var nb = function () { var r = bl.apply(this, arguments); if (ligada()) atualizar(); return r; };
    nb.__est = true; if (bl.__v2) nb.__v2 = true; global.buildLeads = nb;
  }
  regras.abrir = abrir; regras.fechar = fechar; var alternar = abrir;
  regras.alternar = alternar; regras.desenhar = desenhar; regras.linhasDoHub = linhasDoHub;
  global.MGBEsteira = regras;
})(typeof window !== 'undefined' ? window : globalThis);
