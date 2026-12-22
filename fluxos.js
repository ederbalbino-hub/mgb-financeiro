/* Hub MGB — fluxos entre telas (27/11/2026).
 *
 * Liga as telas do hub umas às outras: o que é lançado num lugar aparece certo nos outros, e cada
 * etapa tem o botão da próxima. Como os outros módulos, só "envelopa" funções do index.html.
 *
 * Mapa aprovado pelo Diego: https://claude.ai/artifact/3xiWpn4fCh3xXh2A32GjoT
 * Regras puras testadas em bot/test/fluxos.test.js.
 */
(function (global) {
  'use strict';

  // ── Regras puras ─────────────────────────────────────────────────────────
  // despPagamentos[mod][item] é indexado pela POSIÇÃO da linha em db[mod][item]. Quando a linha i sai,
  // as marcações das linhas de baixo sobem uma posição junto com elas (a da linha i vai embora).
  // Chaves que não são número (ex.: _contas) ficam como estão.
  function reindexarPagamentos(P, i) {
    if (!P || typeof P !== 'object') return P;
    var novo = {};
    Object.keys(P).forEach(function (k) {
      var n = Number(k);
      if (k === '' || isNaN(n)) novo[k] = P[k];
      else if (n < i) novo[n] = P[k];
      else if (n > i) novo[n - 1] = P[k];
    });
    return novo;
  }

  // A conferência com o Asaas (fFatSincronizarAsaas) só atualizava o mês aberto no Faturamento: um boleto
  // de outubro pago em novembro ficava "vencido" para sempre na ficha e no Início. Com as referências que
  // o Asaas devolve (refs["<id da linha>-AAAA-MM"].payment.status), atualiza também os outros meses.
  // recPagamentos[mod][item]['ano-mês' com jan=0] (+ _default.fatId) e fatEmissoes['<id>|AAAA-MM'].pg.
  function comp(ano, mes) { return ano + '-' + String(mes + 1).padStart(2, '0'); }
  function atualizarMesesAnteriores(recPag, emissoes, refs, mapPag, agoraIso) {
    var n = 0, em = agoraIso || new Date().toISOString();
    if (!refs) return 0;
    Object.keys(recPag || {}).forEach(function (mod) {
      Object.keys(recPag[mod] || {}).forEach(function (item) {
        var Q = recPag[mod][item] || {}, fatId = Q._default && Q._default.fatId; if (!fatId) return;
        Object.keys(Q).forEach(function (k) {
          var m = /^(\d{4})-(\d{1,2})$/.exec(k), pg = Q[k]; if (!m || !pg || !pg.asaas) return;
          var ref = refs[fatId + '-' + comp(+m[1], +m[2])], pay = ref && ref.payment; if (!pay) return;
          var st = mapPag(pay.status); if (pg.asaas.st === st) return;
          pg.asaas = Object.assign({}, pg.asaas, { st: st, em: em });
          if (pg.fonte !== 'manual') { pg.pago = st === 'pago'; pg.fonte = 'asaas'; }
          n++;
        });
      });
    });
    Object.keys(emissoes || {}).forEach(function (k) {
      var i = k.lastIndexOf('|'); if (i < 0) return;
      var ref = refs[k.slice(0, i) + '-' + k.slice(i + 1)], pay = ref && ref.payment, e = emissoes[k]; if (!pay || !e) return;
      var st = mapPag(pay.status); if (e.pg === st) return;
      e.pg = st; e.pgEm = em; n++;
    });
    return n;
  }

  // Link do e-mail de lead fechado: ...?cadastrar=<id do lead>
  function leadDoEndereco(busca) {
    var m = /[?&]cadastrar=(\d+)/.exec(busca || ''); return m ? +m[1] : null;
  }

  // Renomear uma unidade (✎ no módulo) só trocava db e rec: anunciante perdia a tela (e a receita dela),
  // pagos, cadastro e cobranças ficavam no nome antigo. Leva tudo junto. e = { anunciantes, despesasComp,
  // elevInvestimentos, despPagamentos, clientesInfo, recPagamentos, pagamentos, leads }.
  function renomearNoEstado(e, mod, de, para) {
    if (!de || !para || de === para) return 0;
    var n = 0;
    function trocaChave(obj) { if (obj && obj[mod] && Object.prototype.hasOwnProperty.call(obj[mod], de) && !Object.prototype.hasOwnProperty.call(obj[mod], para)) { obj[mod][para] = obj[mod][de]; delete obj[mod][de]; n++; } }
    ['despPagamentos', 'clientesInfo', 'recPagamentos', 'pagamentos'].forEach(function (k) { trocaChave(e[k]); });
    if (mod === 'elev') {
      (e.anunciantes || []).concat(e.despesasComp || []).forEach(function (a) {
        if (a && Array.isArray(a.telas)) a.telas = a.telas.map(function (t) { if (t === de) { n++; return para; } return t; });
      });
      (e.elevInvestimentos || []).forEach(function (x) { if (x && x.item === de) { x.item = para; n++; } });
    }
    (e.leads || []).forEach(function (l) {
      var m = l && (l.produto === 'condo' ? 'elev' : l.produto), m2 = l && l.produto === 'mercadao' ? 'radio' : m;   // loja do Mercadão vive como item da Rádio Interna
      if (l && l.itemCriado === de && (m === mod || m2 === mod)) { l.itemCriado = para; n++; }
    });
    return n;
  }

  // Tela Vertical (Diego, 27/11): o que sobra no mês é dividido 50% / 50% entre Eder e Jadson.
  // Mês no vermelho não tem repasse (a diferença continua como excedente do Eder).
  function repasseSocios(resultado) {
    var r = Number(resultado) || 0, metade = r > 0 ? Math.round(r * 50) / 100 : 0;
    return { sobra: r > 0 ? r : 0, eder: metade, jadson: metade };
  }

  // Repasse da Tela Vertical (Diego, 27/11): mês com sobra = 50% para cada sócio, sem devolução. Mês no vermelho:
  // alguém cobre a diferença (Eder ou Jadson, marcado no painel) e esse valor entra na soma do que ele investiu.
  // meses: [{k:'AAAA-MM', resultado}] em ordem; cobre: {k: 'eder'|'jadson'}; antesDe: meses anteriores a esta
  // competência sem marcação contam como cobertos pelo Eder (regra antiga: excedente na conta do Eder).
  // Mês no vermelho ainda sem marcação fica "pendente" e não entra em ninguém até alguém marcar.
  function repasseHistorico(meses, cobre, antesDe) {
    var inv = { eder: 0, jadson: 0 }, r2 = function (x) { return Math.round(x * 100) / 100; };
    return (meses || []).map(function (m) {
      var res = r2(Number(m.resultado) || 0), o = { k: m.k, resultado: res, deficit: 0, cobre: null, pendente: false, eder: 0, jadson: 0 };
      if (res < 0) {
        var quem = (cobre || {})[m.k] || (antesDe && m.k < antesDe ? 'eder' : null);
        o.deficit = -res; o.cobre = quem; o.pendente = !quem;
        if (quem) inv[quem] = r2(inv[quem] - res);
      } else if (res > 0) { o.eder = r2(res / 2); o.jadson = r2(res - o.eder); }
      o.investidoCobrindo = { eder: inv.eder, jadson: inv.jadson };
      return o;
    });
  }

  // Situação do anunciante no mês (cartão da Tela Vertical): recPagamentos.elev[nome]['ano-mês'] (jan=0)
  function situacaoAnunciante(pg) {
    if (pg && pg.pago) return { txt: 'Pago', tom: 'ok' };
    var st = pg && pg.asaas && pg.asaas.st;
    if (st === 'vencido') return { txt: 'Boleto vencido', tom: 'erro' };
    if (st === 'pendente' || st === 'aguardando') return { txt: 'Boleto em aberto', tom: 'atencao' };
    if (st === 'nota') return { txt: 'Só nota, paga por fora', tom: 'atencao' };
    return { txt: 'A emitir', tom: 'neutro' };
  }

  // ── Aditivo de prorrogação (renovação, Diego 27/11) ─────────────────────
  function isoDia(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function brData(iso) { return String(iso || '').split('-').reverse().join('/'); }
  // Novo período: começa no dia seguinte ao fim atual e dura "meses" meses
  function periodoAditivo(fimIso, meses) {
    var p = String(fimIso || '').split('-').map(Number); if (p.length !== 3 || !p[0]) return null;
    var de = new Date(p[0], p[1] - 1, p[2] + 1), n = parseInt(meses, 10) || 12;
    var ate = new Date(de.getFullYear(), de.getMonth() + n, de.getDate() - 1);
    return { de: isoDia(de), ate: isoDia(ate), meses: n };
  }
  function fimDoMes(ref) { var d = new Date(Math.floor(ref / 12), ref % 12 + 1, 0); return isoDia(d); }
  function escH(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function documentoAditivo(d) {
    var R = function (x) { return 'R$ ' + x.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
    var v = Number(d.valor) || 0, val = v ? R(v) : '', vn = Number(d.valorNovo) || 0, muda = vn > 0 && Math.abs(vn - v) >= 0.005;
    var novo = muda ? R(vn) : '', pct = muda && v ? ((vn / v - 1) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%' : '';
    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Termo aditivo de prorrogação</title><style>' +
      'body{font-family:Arial,sans-serif;color:#1d1730;max-width:760px;margin:0 auto;padding:32px;line-height:1.55;font-size:14px}h1{font-size:19px;text-align:center;margin:0 0 4px;color:#2A1760}' +
      '.sub{text-align:center;color:#666;font-size:12px;margin-bottom:24px}h2{font-size:14px;margin:20px 0 6px;color:#2A1760}table{border-collapse:collapse;width:100%;font-size:13px}td{padding:5px 8px;border-bottom:1px solid #e4dff0;vertical-align:top}td:first-child{color:#5D5868;width:34%}' +
      '.ass{display:flex;gap:40px;margin-top:48px}.ass div{flex:1;border-top:1px solid #2A1760;padding-top:6px;font-size:12px}</style></head><body>' +
      '<h1>Termo Aditivo de Prorrogação de Contrato</h1><div class="sub">' + escH(d.produto) + ' · ' + escH(d.nome) + '</div>' +
      '<h2>Partes</h2><table><tr><td>Contratada</td><td>MGB Comunicação e Marketing Ltda. · CNPJ 23.770.170/0001-50 · Londrina – PR</td></tr>' +
      '<tr><td>Contratante</td><td>' + escH(d.razao || d.nome) + (d.cnpj ? ' · CNPJ ' + escH(d.cnpj) : '') + '</td></tr></table>' +
      '<h2>Cláusula 1ª · Objeto</h2><p>As partes prorrogam o contrato de ' + escH(d.produto) + (d.assinadoEm ? ' assinado em ' + escH(brData(d.assinadoEm.slice(0, 10))) : '') +
        ' por mais <b>' + d.meses + ' ' + (d.meses === 1 ? 'mês' : 'meses') + '</b>, de <b>' + escH(brData(d.de)) + '</b> a <b>' + escH(brData(d.ate)) + '</b>.</p>' +
      '<h2>Cláusula 2ª · Valor</h2><p>' + (novo ? 'A partir de <b>' + escH(brData(d.de)) + '</b>, o valor mensal passa de ' + val + ' para <b>' + novo + '</b>' + (pct ? ' (reajuste de ' + pct + ')' : '') + ', com as mesmas condições de pagamento do contrato.'
        : val ? 'O valor mensal continua <b>' + val + '</b>, com as mesmas condições de pagamento do contrato.' : 'O valor e as condições de pagamento continuam os do contrato.') + '</p>' +
      '<h2>Cláusula 3ª · Demais condições</h2><p>Ficam mantidas todas as demais cláusulas e condições do contrato, que este termo passa a integrar.</p>' +
      '<p>Assinado eletronicamente pelas partes, pela plataforma Assinafy.</p>' +
      '<div class="ass"><div>' + escH(d.razao || d.nome) + '<br><span style="color:#888">CONTRATANTE</span></div><div>MGB Comunicação e Marketing Ltda.<br><span style="color:#888">CONTRATADA</span></div></div>' +
      '</body></html>';
  }

  // % ↔ novo valor (campos ligados da janela do aditivo)
  function valorReajustado(valor, pct) { return Math.round((Number(valor) || 0) * (1 + (Number(pct) || 0) / 100) * 100) / 100; }
  function pctReajuste(valor, novo) { var v = Number(valor) || 0; return v ? Math.round(((Number(novo) || 0) / v - 1) * 10000) / 100 : 0; }
  // Nome do contrato que continua com valor novo: "X (renovação)"; se já existe, "X (renovação AAAA)"
  var RX_RENOV = /\s*\(renova[cç][aã]o(?:\s+\d{4})?\)\s*$/i;
  function nomeRenovacao(nome, existentes, ano) {
    var base = String(nome || '').replace(RX_RENOV, ''), n1 = base + ' (renovação)';
    if ((existentes || []).indexOf(n1) < 0) return n1;
    var n2 = base + ' (renovação ' + ano + ')', i = 2;
    while ((existentes || []).indexOf(n2) >= 0) n2 = base + ' (renovação ' + ano + '-' + (i++) + ')';
    return n2;
  }

  // Tipo do lançamento das Contas do mês pelo idx de coletaDespesasMes
  function tipoLancamento(idx) {
    if (typeof idx === 'number') return 'db';
    var t = String(idx);
    if (/^\d+$/.test(t)) return 'db';
    if (/^_av_/.test(t)) return 'avulsa';
    if (/^_emp_/.test(t)) return 'fixa';
    if (/^_socio_/.test(t)) return 'socio';
    if (/^dc_/.test(t)) return 'rateio';
    return 'calculado';
  }
  function numBR(v) { var s = String(v == null ? '' : v).trim().replace(/[^\d,.-]/g, ''); if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.'); var n = parseFloat(s); return isFinite(n) ? n : 0; }

  // Pix que caiu → de quem é: cobranças em aberto ordenadas pela chance de ser aquele Pix (27/11, Usabilidade item 1).
  // abertas: [{mod,item,key,valor,nome,razao,status}]. Valor igual pesa mais; depois, palavras do nome no extrato.
  function normTxt(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  var PALAVRAS_FRACAS = /^(ltda|me|eireli|epp|sa|comercio|servicos|de|da|do|das|dos|e|the|pix|recebido|transf|ted|doc)$/;
  function candidatosBaixa(valor, texto, abertas) {
    var v = Number(valor) || 0, t = ' ' + normTxt(texto) + ' ';
    return (abertas || []).map(function (a) {
      var dif = Math.abs((Number(a.valor) || 0) - v), pts = 0;
      if (v > 0 && dif < 0.01) pts += 3; else if (v > 0 && dif <= v * 0.05) pts += 1;
      var pal = (normTxt(a.nome) + ' ' + normTxt(a.razao)).split(' ').filter(function (w) { return w.length >= 3 && !PALAVRAS_FRACAS.test(w); });
      var achou = pal.filter(function (w, i) { return pal.indexOf(w) === i && t.indexOf(' ' + w + ' ') >= 0; }).length;
      if (achou) pts += Math.min(3, 1 + achou);
      return Object.assign({}, a, { pontos: pts, dif: dif });
    }).sort(function (x, y) {
      var ref = function (k) { var p = String(k).split('-'); return (+p[0]) * 12 + (+p[1] || 0); };
      return y.pontos - x.pontos || x.dif - y.dif || ((y.status === 'vencido') - (x.status === 'vencido')) || ref(y.key) - ref(x.key);   // empate: vencido e mais recente primeiro
    });
  }

  var regras = { candidatosBaixa: candidatosBaixa, tipoLancamento: tipoLancamento, numBR: numBR, valorReajustado: valorReajustado, pctReajuste: pctReajuste, nomeRenovacao: nomeRenovacao, periodoAditivo: periodoAditivo, documentoAditivo: documentoAditivo, fimDoMes: fimDoMes, reindexarPagamentos: reindexarPagamentos, atualizarMesesAnteriores: atualizarMesesAnteriores, leadDoEndereco: leadDoEndereco,
    renomearNoEstado: renomearNoEstado, repasseSocios: repasseSocios, repasseHistorico: repasseHistorico, situacaoAnunciante: situacaoAnunciante };
  if (typeof module !== 'undefined' && module.exports) module.exports = regras;
  if (typeof document === 'undefined') return;

  // ── Ligações com o index.html ───────────────────────────────────────────
  function ler(nome) { try { return global.eval('typeof ' + nome + "!=='undefined'?" + nome + ':undefined'); } catch (e) { return undefined; } }

  // Envelopa uma função de remover linha de db[mod][item]: se a linha saiu de fato (a pessoa pode
  // cancelar o confirm), anda com as marcações de pago das linhas seguintes.
  function andarPagamentosAoRemover(nomeFn, alvo) {
    var orig = global[nomeFn];
    if (typeof orig !== 'function' || orig.__fluxos) return;
    var nova = function (i) {
      var a = null, antes = -1;
      try { a = alvo(); var db = ler('db'); antes = a && db && db[a.mod] && db[a.mod][a.item] ? db[a.mod][a.item].length : -1; } catch (e) {}
      var r = orig.apply(this, arguments);
      try {
        var db2 = ler('db'), dp = ler('despPagamentos');
        var depois = a && db2 && db2[a.mod] && db2[a.mod][a.item] ? db2[a.mod][a.item].length : -1;
        if (a && antes >= 0 && depois === antes - 1 && dp && dp[a.mod] && dp[a.mod][a.item]) {
          dp[a.mod][a.item] = reindexarPagamentos(dp[a.mod][a.item], Number(i));
          if (typeof global.scheduleSave === 'function') global.scheduleSave();
        }
      } catch (e) { console.error('fluxos:', e); }
      return r;
    };
    nova.__fluxos = true;
    global[nomeFn] = nova;
  }

  function noInicio() { return ler('curPage') === 'home' && global.MGBInicio && typeof global.MGBInicio.montar === 'function'; }
  function redesenharInicio() { try { if (noInicio()) global.MGBInicio.montar(); } catch (e) {} }
  function lerTs(k) { try { return +global.localStorage.getItem(k) || 0; } catch (e) { return 0; } }
  function gravarTs(k) { try { global.localStorage.setItem(k, String(Date.now())); } catch (e) {} }

  // Depois de cada conferência com o Asaas: meses anteriores também
  function ligarMesesAnteriores() {
    var orig = global.fNotaSincronizarAvulsas;
    if (typeof orig !== 'function' || orig.__fluxos) return;
    var nova = function (refs) {
      var r = orig.apply(this, arguments);
      try {
        var n = atualizarMesesAnteriores(ler('recPagamentos'), ler('fatEmissoes'), refs, global.fFatMapPag || function (x) { return x; });
        if (n) { if (typeof global.scheduleSave === 'function') global.scheduleSave(); redesenharInicio(); }
      } catch (e) { console.error('fluxos: meses anteriores', e); }
      return r;
    };
    nova.__fluxos = true; global.fNotaSincronizarAvulsas = nova;
  }

  // De tempos em tempos, com o hub aberto e visível: assinaturas (a cada 30 min) e Asaas (a rotina do
  // index.html, que se limita a 1 vez por hora). Antes: assinatura só 6 s depois de abrir o hub.
  var ASSIN_MIN = 30;
  function rodada() {
    if (document.hidden || !ler('_cargaSheetsOk')) return;
    if (typeof global.mgbConferirAssinaturas === 'function' && Date.now() - lerTs('assin_auto_ts') >= ASSIN_MIN * 60000) {
      gravarTs('assin_auto_ts');
      Promise.resolve(global.mgbConferirAssinaturas()).then(function (n) { if (n) redesenharInicio(); }, function () {});
    }
    if (typeof global.fFatRotinaAuto === 'function') Promise.resolve(global.fFatRotinaAuto()).then(redesenharInicio, function () {});
  }

  // ?cadastrar=<id>: espera o login e o estado, abre o Novo cliente do lead (ou a ficha, se já cadastrado)
  function abrirDoEndereco() {
    var id = leadDoEndereco(global.location.search); if (id == null) return;
    var fim = Date.now() + 5 * 60000;
    (function tentar() {
      var lista = ler('leads') || [], l = lista.filter(function (x) { return x && x.id === id; })[0];
      if (ler('_cargaSheetsOk') && l && global.MGBNovo && global.MGBAcesso && global.MGBAcesso.usuario && global.MGBAcesso.usuario()) {
        try { global.history.replaceState(global.history.state, '', global.location.pathname + global.location.hash); } catch (e) {}
        try {
          if (l.itemCriado && l.itemCriado !== 'None' && global.MGBClientes) global.MGBClientes.abrirPorNome(l.itemCriado);
          else global.MGBNovo.abrirLead(id);
        } catch (e) { console.error('fluxos: cadastrar', e); }
        return;
      }
      if (Date.now() < fim) setTimeout(tentar, 1000);
    })();
  }

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(v) { return 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  var MES_C = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var COR = { ok: ['#E8F6EE', '#15803D'], erro: ['#FDECEA', '#B42318'], atencao: ['#FDF2E3', '#B45309'], neutro: ['#ECE8FA', '#4E38B2'] };
  function etiqueta(txt, tom) { var c = COR[tom] || COR.neutro; return '<span class="flx-et" style="background:' + c[0] + ';color:' + c[1] + '">' + esc(txt) + '</span>'; }
  function envelopar(nome, depois, antes) {
    var orig = global[nome]; if (typeof orig !== 'function' || orig.__fluxos) return;
    var nova = function () {
      var ctx = null;
      if (antes) { try { ctx = antes.apply(this, arguments); } catch (e) { console.error('fluxos:', nome, e); } if (ctx === false) return; }
      var r = orig.apply(this, arguments);
      try { depois(ctx, arguments); } catch (e) { console.error('fluxos:', nome, e); }
      return r;
    };
    nova.__fluxos = true; global[nome] = nova;
  }
  function temNovo() { return !document.body.classList.contains('mgb-sem-novo') && global.MGBNovo && typeof global.MGBNovo.escolher === 'function'; }
  function mesSelModulo() {
    var m = document.getElementById('mod-mes-sel'), a = document.getElementById('mod-ano-sel'), h = new Date();
    return { mes: m && m.value !== '' ? parseInt(m.value, 10) : h.getMonth(), ano: a && a.value ? parseInt(a.value, 10) : h.getFullYear() };
  }

  // Cartão do anunciante: situação do pagamento no mês, fim do contrato e atalho para a ficha
  function decorarAnunciantes() {
    var grid = document.getElementById('anunc-grid'); if (!grid) return;
    var s = mesSelModulo(), lista = (ler('anunciantes') || []).filter(function (a) { try { return global.anuncIsAtivo(a, s.ano, s.mes); } catch (e) { return false; } });
    var rp = ler('recPagamentos') || {}, cards = grid.querySelectorAll('.anunc-card.ativo'), h = new Date(), refHoje = h.getFullYear() * 12 + h.getMonth();
    Array.prototype.forEach.call(cards, function (card, i) {
      var a = lista[i]; if (!a || card.__flx) return; card.__flx = true;
      var sit = situacaoAnunciante((((rp.elev || {})[a.nome]) || {})[s.ano + '-' + s.mes]);
      var st = card.querySelector('.anunc-status');
      var fim = '';
      var m = /^(\d{4})-(\d{2})/.exec(a.inicio || '');
      if (m) { var f = +m[1] * 12 + (+m[2] - 1) + (a.meses || 1) - 1, falta = f - refHoje; if (falta <= 2 && falta >= 0) fim = etiqueta(falta === 0 ? 'Termina este mês' : 'Termina em ' + MES_C[f % 12] + '/' + String(Math.floor(f / 12)).slice(2), 'atencao'); }
      if (st) st.outerHTML = '<div class="flx-linha">' + etiqueta(sit.txt + ' · ' + MES_C[s.mes], sit.tom) + fim + '</div>';
      var ac = card.querySelector('.anunc-actions');
      if (ac && global.MGBClientes && global.MGBClientes.abrirPorNome) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'anunc-btn'; b.textContent = 'Ficha';
        b.addEventListener('click', function () { global.MGBClientes.abrirPorNome(a.nome); });
        ac.insertBefore(b, ac.firstChild);
      }
    });
  }

  // Painel da Tela Vertical: repasse 50/50, "Marcar relatório como enviado", "Nova despesa"
  // Repasse do mês (ano, mes0) com a regra de devolução, a partir do histórico da Tela Vertical
  var COBRE_DESDE = '2026-11';   // antes disso, mês no vermelho já era do Eder (não pergunta)
  // Leitura não cria a chave: só olhar a tela não pode alterar os dados (auditoria 27/11). criar=true só ao gravar.
  function tvCobre(criar) { var r = ler('relAjustes'); if (!r || typeof r !== 'object') return {}; if (!criar) return r.tvCobre || {}; r.tvCobre = r.tvCobre || {}; return r.tvCobre; }
  function repasseDoMes(ano, mes) {
    var h = []; try { h = global.elevExcedenteHistorico(); } catch (e) { return null; }
    var k = ano + '-' + String(mes + 1).padStart(2, '0');
    var L = repasseHistorico(h.map(function (x) { return { k: x.ano + '-' + String(x.mes + 1).padStart(2, '0'), resultado: x.resultado }; }), tvCobre(), COBRE_DESDE);
    return L.filter(function (x) { return x.k === k; })[0] || null;
  }
  // Total que cada sócio cobriu em meses no vermelho (entra no "investido" dele: elevInvestTotais)
  function coberturas() {
    var h = []; try { h = global.elevExcedenteHistorico(); } catch (e) { return { eder: 0, jadson: 0 }; }
    var L = repasseHistorico(h.map(function (x) { return { k: x.ano + '-' + String(x.mes + 1).padStart(2, '0'), resultado: x.resultado }; }), tvCobre(), COBRE_DESDE);
    return L.length ? L[L.length - 1].investidoCobrindo : { eder: 0, jadson: 0 };
  }
  // Acertos de meses anteriores (15/12/2026): o repasse é sobre o recebido, então quando um atrasado paga depois, a
  // sobra daquele mês sobe. Ao marcar um relatório como enviado, o hub guarda quanto cabia a cada sócio em cada mês
  // (foto). A diferença entre a conta de hoje e a foto é o acerto a repassar no relatório seguinte.
  function acertosPuro(meses, fotos, antesDe) {   // meses: [{k, eder, jadson}] de hoje; fotos: {k:{eder,jadson}}
    var r2 = function (x) { return Math.round(x * 100) / 100; }, out = [];
    (meses || []).forEach(function (m) {
      var f = (fotos || {})[m.k]; if (!f || typeof f.jadson !== 'number' || (antesDe && m.k >= antesDe)) return;
      var dj = r2((m.jadson || 0) - f.jadson), de = r2((m.eder || 0) - (f.eder || 0));
      if (Math.abs(dj) >= 0.01 || Math.abs(de) >= 0.01) out.push({ k: m.k, eder: de, jadson: dj });
    });
    return out;
  }
  function repassesHoje() {
    var h = []; try { h = global.elevExcedenteHistorico(); } catch (e) { return []; }
    return repasseHistorico(h.map(function (x) { return { k: x.ano + '-' + String(x.mes + 1).padStart(2, '0'), resultado: x.resultado }; }), tvCobre(), COBRE_DESDE);
  }
  function acertosAte(ano, mes) { return acertosPuro(repassesHoje(), tvEnviados(), ano + '-' + String(mes + 1).padStart(2, '0')); }
  function tvEnviados(criar) { var r = ler('relAjustes'); if (!r || typeof r !== 'object') return {}; if (!criar) return r.tvEnviado || {}; r.tvEnviado = r.tvEnviado || {}; return r.tvEnviado; }
  function decorarPainelTV() {
    var root = document.getElementById('tvp-root'); if (!root || root.querySelector('.flx-socio')) return;
    var mesIso = ler('tvpMes'); var mm = /^(\d{4})-(\d{2})$/.exec(mesIso || ''); if (!mm) return;
    var ano = +mm[1], mes = +mm[2] - 1, r = null; try { r = global.elevMesResumo(ano, mes); } catch (e) { return; }
    var rep = repasseDoMes(ano, mes) || { resultado: r.resultado, eder: 0, jadson: 0, pendente: false, cobre: null }, env = tvEnviados()[mesIso];
    var alvo = null; Array.prototype.forEach.call(root.querySelectorAll('div'), function (d) { if (!alvo && d.textContent === 'Para o sócio') alvo = d; });
    var vis = ler('valuesVisible'); var v = function (x) { return vis === false ? 'R$ ••••' : brl(x); };
    var box = document.createElement('div'); box.className = 'flx-socio';
    var nm = MES_C[mes] + '/' + String(ano).slice(2), txt;
    if (rep.resultado < 0) txt = 'Mês no vermelho: faltaram ' + v(-rep.resultado) + '. ' + (rep.pendente ? '<b class="flx-alerta">Quem cobriu?</b> ' : 'Coberto por ' + (rep.cobre === 'jadson' ? 'Jadson' : 'Eder') + ': entra no valor investido dele. ') +
      '<span class="flx-quem">' + ['eder', 'jadson'].map(function (q) { return '<button type="button" class="flx-chip' + (!rep.pendente && rep.cobre === q ? ' flx-on' : '') + '" data-flx="cobre:' + q + '">' + (q === 'eder' ? 'Eder cobriu' : 'Jadson cobriu') + '</button>'; }).join('') + '</span>';
    else if (rep.resultado > 0) txt = 'Sobra ' + v(rep.resultado) + ' dividida 50/50: <b>Eder ' + v(rep.eder) + ' · Jadson ' + v(rep.jadson) + '</b>';
    else txt = 'Mês empatado: sem repasse.';
    box.innerHTML = '<div><b>Repasse de ' + nm + '</b><span>' + txt + '</span></div>' +
      (env ? '<span class="flx-ok">Relatório enviado em ' + esc(env.em) + (env.por ? ' por ' + esc(env.por) : '') + ' <button type="button" class="flx-link" data-flx="desenviar">desfazer</button></span>'
        : '<button type="button" class="flx-btn" data-flx="enviado">Marcar relatório como enviado</button>');
    if (alvo && alvo.parentNode) alvo.parentNode.insertBefore(box, alvo.nextSibling); else root.appendChild(box);
    box.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-flx]'); if (!b) return;
      var E = tvEnviados(true), u = global.MGBAcesso && global.MGBAcesso.usuario ? (global.MGBAcesso.usuario() || {}) : {};
      var acao = b.getAttribute('data-flx');
      if (acao.indexOf('cobre:') === 0) { tvCobre(true)[mesIso] = acao.slice(6); try { global.buildElevInvest(); } catch (e) {} }
      else if (acao === 'enviado') {
        // foto do repasse de cada mês até este: o relatório enviado já levou os acertos dos meses anteriores
        var hojeRep = repassesHoje();
        hojeRep.forEach(function (x) { if (x.k < mesIso && E[x.k]) { E[x.k].eder = x.eder; E[x.k].jadson = x.jadson; } });
        var eu = hojeRep.filter(function (x) { return x.k === mesIso; })[0] || { eder: 0, jadson: 0 };
        E[mesIso] = { em: new Date().toLocaleDateString('pt-BR'), por: u.nome || '', eder: eu.eder, jadson: eu.jadson };
      }
      else delete E[mesIso];
      if (typeof global.scheduleSave === 'function') global.scheduleSave();
      global.tvPainelRender();
    });
    // Cadastrar: "Nova despesa" já com destino Tela Vertical (quem pagou: MGB, Eder ou Jadson)
    Array.prototype.forEach.call(root.querySelectorAll('div'), function (d) {
      if (d.textContent !== 'Cadastrar' || !global.MGBLancar) return;
      var linha = d.nextSibling; if (!linha) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'flx-btn2'; b.textContent = '＋ Nova despesa (com quem pagou)';
      b.addEventListener('click', function () { global.MGBLancar.despesa({ destino: 'elev', item: '' }); });
      linha.appendChild(b);
    });
  }
  // Tela do condomínio: além do formulário rápido, a janela com "quem pagou"
  function decorarCondominio() {
    var item = ler('tvCondoSel'); if (!item || !global.MGBLancar) return;
    var bt = document.querySelector('button[onclick="tvCondoDespSalvar()"]'); if (!bt || bt.parentNode.querySelector('.flx-btn2')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'flx-btn2'; b.textContent = 'Pago do bolso de um sócio? Lançar com "quem pagou"';
    b.addEventListener('click', function () { global.MGBLancar.despesa({ destino: 'elev', item: item }); });
    bt.parentNode.appendChild(b);
  }

  // Janela do aditivo (botão "Renovou: gerar aditivo" do aviso de renovação)
  var ASSINAFY = 'https://mgb-financeiro.vercel.app/api/assinafy';
  var PASTA = { vaapty: 'Vaapty', elev: 'Tela Vertical', radio: 'Rádio Interna', tv: 'TV Interna', mercadao: 'Mercadão', mb: 'Móveis Brasília' };
  function modDoContrato(c) {
    if (global.MGBAcesso && global.MGBAcesso.ehTelaVertical && global.MGBAcesso.ehTelaVertical(c.origem)) return 'elev';
    var m = (ler('MODULES') || []).filter(function (x) { return x.label === c.origem; })[0]; return m ? m.id : null;
  }
  function abrirAditivo(c, op) {
    op = op || {};
    var info = op.contato || {}, mod = modDoContrato(c), fim = c.fimData || (c.fimKey != null ? fimDoMes(c.fimKey) : '');
    var antigo = document.getElementById('flx-adit'); if (antigo) antigo.remove();
    var w = document.createElement('div'); w.id = 'flx-adit'; w.className = 'flx-fundo';
    w.innerHTML = '<div class="flx-caixa" role="dialog" aria-modal="true" aria-labelledby="flx-adit-t"><h2 id="flx-adit-t">Aditivo de prorrogação · ' + esc(c.nome) + '</h2>' +
      '<p class="flx-sub">' + esc(c.origem) + ' · contrato atual termina em ' + esc(brData(fim)) + '. O prazo do hub só aumenta quando o cliente e o Eder assinarem.</p>' +
      '<div class="flx-campos"><label>Prorrogar por (meses)<input id="flx-ad-m" type="number" min="1" max="60" value="' + (c.meses && c.meses < 120 ? c.meses : 12) + '"></label>' +
      '<div class="flx-dupla"><label>Reajuste (%)<input id="flx-ad-pct" type="number" step="0.01" value="0" inputmode="decimal"></label>' +
      '<label>Novo valor mensal (R$)<input id="flx-ad-v" type="number" step="0.01" min="0" value="' + (Number(c.valor) || '') + '" inputmode="decimal"></label></div>' +
      '<label>Quem assina pelo cliente<input id="flx-ad-n" value="' + esc(info.responsavel || '') + '" autocomplete="off"></label>' +
      '<label>E-mail de quem assina<input id="flx-ad-e" type="email" value="' + esc(info.email || '') + '" autocomplete="off"></label></div>' +
      '<div class="flx-prev" id="flx-ad-p"></div><div class="flx-erro" id="flx-ad-x" role="alert"></div>' +
      '<div class="flx-bts"><button type="button" class="flx-btn" id="flx-ad-ok">Enviar para assinatura</button><button type="button" class="flx-btn2" id="flx-ad-ver">Ver o aditivo</button><button type="button" class="flx-link" id="flx-ad-c">Cancelar</button></div></div>';
    document.body.appendChild(w);
    function dados() {
      var per = periodoAditivo(fim, document.getElementById('flx-ad-m').value) || {};
      return { nome: c.nome, razao: info.razao || '', cnpj: info.cnpj || '', produto: String(c.origem || '').split('—')[0].trim(), meses: per.meses, de: per.de, ate: per.ate,
        valor: c.valor, valorNovo: parseFloat(document.getElementById('flx-ad-v').value) || c.valor, assinadoEm: info.assinadoEm || '', signatario: document.getElementById('flx-ad-n').value.trim(), email: document.getElementById('flx-ad-e').value.trim() };
    }
    function prev() {
      var d = dados(), muda = c.valor && Math.abs((d.valorNovo || 0) - c.valor) >= 0.005;
      document.getElementById('flx-ad-p').innerHTML = d.de ? 'Novo período: <b>' + esc(brData(d.de)) + '</b> a <b>' + esc(brData(d.ate)) + '</b> · ' + d.meses + ' meses · ' +
        (muda ? 'de ' + brl(c.valor) + ' para <b>' + brl(d.valorNovo) + '/mês</b> (' + String(pctReajuste(c.valor, d.valorNovo)).replace('.', ',') + '%) a partir de ' + esc(brData(d.de)) : brl(c.valor || 0) + '/mês (mesmo valor)') : 'Não achei a data de fim do contrato.';
    }
    function fechar() { w.remove(); }
    prev();
    document.getElementById('flx-ad-m').addEventListener('input', prev);
    document.getElementById('flx-ad-pct').addEventListener('input', function () { document.getElementById('flx-ad-v').value = valorReajustado(c.valor, this.value) || ''; prev(); });
    document.getElementById('flx-ad-v').addEventListener('input', function () { document.getElementById('flx-ad-pct').value = pctReajuste(c.valor, this.value); prev(); });
    document.getElementById('flx-ad-c').addEventListener('click', fechar);
    w.addEventListener('click', function (ev) { if (ev.target === w) fechar(); });
    w.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') fechar(); });
    document.getElementById('flx-ad-ver').addEventListener('click', function () {
      try { global.open(URL.createObjectURL(new Blob([documentoAditivo(dados())], { type: 'text/html' })), '_blank', 'noopener'); } catch (e) {}
    });
    document.getElementById('flx-ad-ok').addEventListener('click', function () {
      var d = dados(), x = document.getElementById('flx-ad-x'), b = this;
      if (!mod) { x.textContent = 'Não achei o módulo deste contrato.'; return; }
      if (!d.de) { x.textContent = 'Não achei a data de fim do contrato.'; return; }
      if (!(d.valorNovo > 0)) { x.textContent = 'Informe o valor mensal do novo período.'; return; }
      if (!d.signatario || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) { x.textContent = 'Informe o nome e um e-mail válido de quem assina pelo cliente.'; return; }
      if (/^\s*treino\b/i.test(c.nome)) { x.textContent = 'Cliente de TREINO: o aditivo não é enviado (não gasta crédito da Assinafy).'; return; }
      x.textContent = ''; b.disabled = true; b.textContent = 'Enviando…';
      fetch(ASSINAFY + '?action=enviar', { method: 'POST', body: JSON.stringify({
        nomeDoc: 'Aditivo de prorrogação - ' + c.nome, html: documentoAditivo(d),
        signatarios: [{ nome: d.signatario, email: d.email }, { nome: 'Eder Balbino — MGB Comunicação e Marketing Ltda.', email: 'ederbalbino@gmail.com' }],
        mensagem: 'Olá! Segue o aditivo de prorrogação do contrato de ' + d.produto + ' com a MGB (' + d.meses + ' meses, de ' + brData(d.de) + ' a ' + brData(d.ate) + (Math.abs(d.valorNovo - (c.valor || 0)) >= 0.005 ? ', valor mensal de ' + brl(d.valorNovo) : '') + '). É só assinar pelo link.',
        pasta: (PASTA[mod] || 'Outros') + '/' + String(c.nome).trim()
      }) }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || j.erro || !j.docId) throw new Error((j && j.erro) || 'a Assinafy não devolveu o documento');
        var ci = ler('clientesInfo'); ci[mod] = ci[mod] || {};
        var i = ci[mod][c.nome] || (ci[mod][c.nome] = { fantasia: c.nome });
        i.aditivo = { docId: j.docId, enviadoEm: new Date().toISOString(), meses: d.meses, de: d.de, ate: d.ate, valor: c.valor || 0, valorNovo: d.valorNovo, origem: c.origem, inicio: c.inicio || '', fimKey: c.fimKey, mesesAntes: c.meses || 12, assinadoEm: null };
        (i.jornada = i.jornada || []).push({ em: i.aditivo.enviadoEm, texto: 'Aditivo de prorrogação enviado para assinatura (+' + d.meses + ' meses, até ' + brData(d.ate) + (Math.abs(d.valorNovo - (c.valor || 0)) >= 0.005 ? ', novo valor ' + brl(d.valorNovo) + '/mês' : '') + ')' });
        if (typeof global.scheduleSave === 'function') global.scheduleSave();
        try { if (op.aoEnviar) op.aoEnviar(); } catch (e) {}
        w.querySelector('.flx-caixa').innerHTML = '<h2>Aditivo enviado</h2><p class="flx-sub">' + esc(c.nome) + ' recebe o link por e-mail. Quando todos assinarem, o hub prorroga o contrato sozinho e o Início deixa de mostrar o aviso.</p><div class="flx-bts"><button type="button" class="flx-btn" id="flx-ad-f">Fechar</button></div>';
        document.getElementById('flx-ad-f').addEventListener('click', fechar);
        redesenharInicio();
      }).catch(function (e) { b.disabled = false; b.textContent = 'Enviar para assinatura'; x.textContent = 'Não consegui enviar: ' + e.message + '. Nada foi gravado.'; });
    });
    setTimeout(function () { var m = document.getElementById('flx-ad-m'); if (m) m.focus(); }, 0);
  }

  // Aditivo assinado: prorroga o contrato (rec ou anunciante) e os custos que acabavam junto
  function aplicarAditivo(mod, nome, i) {
    var a = i.aditivo, A = global.MGBAcesso || {}, m = /^(\d{4})-(\d{2})/.exec(a.inicio || '');
    // fim pela cobrança (início + meses), que é como os custos recorrentes da unidade foram lançados
    var fimCob = m ? +m[1] * 12 + (+m[2] - 1) + (a.mesesAntes || 12) - 1 : a.fimKey;
    var c = { origem: a.origem, nome: nome, inicio: a.inicio, fimKey: fimCob, meses: a.meses };
    var obj = A.objetoDoContrato ? A.objetoDoContrato(c) : null;
    var mudaValor = obj && a.valorNovo > 0 && Math.abs(a.valorNovo - (Number(obj.valor) || 0)) >= 0.005, nomeNovo = null;
    if (obj && mudaValor) nomeNovo = criarRenovacao(mod, nome, i, a, fimCob);      // valor novo: contrato "(renovação)" a partir do novo período
    else if (obj && A.estenderContrato) A.estenderContrato(obj, a.meses);
    try { if (A.estenderCustos) A.estenderCustos(c); } catch (e) {}
    try { if (mod === 'elev' && global.syncAnuncReceita) global.syncAnuncReceita(); } catch (e) {}
    (i.aditivos = i.aditivos || []).push(a);
    (i.jornada = i.jornada || []).push({ em: a.assinadoEm, texto: !obj ? 'Aditivo assinado ✅ · não achei o contrato no hub para prorrogar: ajuste a duração à mão'
      : nomeNovo ? 'Aditivo assinado por todos ✅ · de ' + brData(a.de) + ' a ' + brData(a.ate) + ' com ' + brl(a.valorNovo) + '/mês (contrato "' + nomeNovo + '")'
      : 'Aditivo assinado por todos ✅ · contrato prorrogado até ' + brData(a.ate) });
    try { var r = (ler('clientesInfo') || {})._renovacoes; if (r && A.chaveRenov) r[A.chaveRenov(c)] = { s: 'renovado', em: a.assinadoEm.slice(0, 10), por: 'aditivo', meses: a.meses }; } catch (e) {}
    return !!obj;
  }
  // Valor novo no aditivo: o hub guarda um valor por contrato, então o novo período vira o contrato "X (renovação)",
  // que começa no mês seguinte ao fim da cobrança atual. O Faturamento já cobra "X (renovação)" na linha de "X".
  function criarRenovacao(mod, nome, info, a, fimCob) {
    var ini = fimCob + 1, inicio = Math.floor(ini / 12) + '-' + String(ini % 12 + 1).padStart(2, '0');
    var ci = ler('clientesInfo'); ci[mod] = ci[mod] || {};
    var copia = {}; Object.keys(info).forEach(function (k) { if (['aditivo', 'aditivos', 'jornada', 'assinafyDocId', 'assinadoEm', 'assinafyEnviadoEm', 'obsFicha'].indexOf(k) < 0) copia[k] = info[k]; });
    copia.renovacaoDe = nome; copia.assinadoEm = a.assinadoEm; copia.assinafyDocId = a.docId;
    copia.jornada = [{ em: a.assinadoEm, texto: 'Renovação de ' + nome + ' com valor novo (aditivo assinado) · unidade criada no Novo cliente' }];
    var novoNome;
    if (mod === 'elev') {
      var an = ler('anunciantes') || [], orig = an.filter(function (x) { return x.nome === nome; })[0] || {};
      novoNome = nomeRenovacao(nome, an.map(function (x) { return x.nome; }), Math.floor(ini / 12));
      var id = ler('anuncId') || (an.reduce(function (m, x) { return Math.max(m, x.id || 0); }, 0) + 1);
      an.push({ id: id, nome: novoNome, valor: a.valorNovo, inicio: inicio, meses: a.meses, telas: (orig.telas || []).slice() });
      try { global.eval('anuncId=' + (id + 1)); } catch (e) {}
    } else {
      var m = (ler('MODULES') || []).filter(function (x) { return x.id === mod; })[0]; if (!m) return null;
      novoNome = nomeRenovacao(nome, m.items, Math.floor(ini / 12));
      m.items.push(novoNome);
      var rec = ler('rec'), db = ler('db'), pg = ler('pagamentos');
      rec[mod] = rec[mod] || {}; rec[mod][novoNome] = { valor: a.valorNovo, inicio: inicio, meses: a.meses };
      if (db) { db[mod] = db[mod] || {}; db[mod][novoNome] = db[mod][novoNome] || []; }
      if (pg) { pg[mod] = pg[mod] || {}; pg[mod][novoNome] = pg[mod][novoNome] || {}; }
    }
    ci[mod][novoNome] = copia;
    return novoNome;
  }
  function ligarConferenciaAditivos() {
    var orig = global.mgbConferirAssinaturas;
    if (typeof orig !== 'function' || orig.__fluxos) return;
    var nova = function () {
      return Promise.resolve(orig.apply(this, arguments)).then(function (n) {
        var ci = ler('clientesInfo') || {}, pend = [];
        Object.keys(ci).forEach(function (mod) { if (mod.charAt(0) === '_') return; Object.keys(ci[mod] || {}).forEach(function (nome) { var i = ci[mod][nome]; if (i && i.aditivo && i.aditivo.docId && !i.aditivo.assinadoEm) pend.push([mod, nome, i]); }); });
        return pend.reduce(function (p, x) {
          return p.then(function (k) {
            return fetch(ASSINAFY + '?action=status&docId=' + encodeURIComponent(x[2].aditivo.docId)).then(function (r) { return r.json(); }).then(function (j) {
              if (j && !j.assinado && Array.isArray(j.faltam)) {   // quem falta assinar o aditivo
                var antes = JSON.stringify([x[2].aditivo.falta || null, x[2].aditivo.ja || null]); x[2].aditivo.falta = j.faltam; x[2].aditivo.ja = j.assinaram || [];
                if (JSON.stringify([x[2].aditivo.falta, x[2].aditivo.ja]) !== antes && typeof global.scheduleSave === 'function') global.scheduleSave();
              }
              if (!j || !j.assinado) return k;
              x[2].aditivo.assinadoEm = new Date().toISOString(); aplicarAditivo(x[0], x[1], x[2]); return k + 1;
            }, function () { return k; });
          });
        }, Promise.resolve(0)).then(function (k) {
          if (k) { if (typeof global.scheduleSave === 'function') global.scheduleSave(); try { global.buildAll(); } catch (e) {} try { global.leadToast('✅ Aditivo assinado: contrato prorrogado'); } catch (e) {} }
          return (Number(n) || 0) + k;
        });
      });
    };
    nova.__fluxos = true; global.mgbConferirAssinaturas = nova;
  }

  // ── Editar / apagar um lançamento pelo detalhe das Contas do mês (27/11, Usabilidade item 4) ──
  function moverFin(valorMes, inicio, meses, sinal) {           // mesmo ajuste do fin que os formulários do hub fazem
    try { var fin = ler('fin'), p0 = String(inicio).split('-').map(Number); if (!fin || !p0[0]) return;
      for (var k = 0; k < meses; k++) { var mm = (p0[1] - 1 + k) % 12, aa = p0[0] + Math.floor((p0[1] - 1 + k) / 12); if (!fin[aa] && global.finYear) global.finYear(aa); if (fin[aa] && fin[aa][mm]) fin[aa][mm].despesa = Math.max(0, (fin[aa][mm].despesa || 0) + sinal * valorMes); }
    } catch (e) {}
  }
  function alvoLancamento(d) {
    var t = tipoLancamento(d.idx), n = String(d.idx).replace(/^(_av_|_socio_|dc_)/, '');
    if (t === 'db') { var rows = ((ler('db') || {})[d.m.id] || {})[d.item] || []; return { t: t, obj: rows[+d.idx], rows: rows }; }
    if (t === 'avulsa') return { t: t, obj: (ler('empresaAvulsas') || []).filter(function (x) { return String(x.id) === n; })[0] };
    if (t === 'socio') return { t: t, obj: (ler('elevInvestimentos') || []).filter(function (x) { return String(x.id) === n; })[0] };
    if (t === 'rateio') return { t: t, obj: (ler('despesasComp') || []).filter(function (x) { return String(x.id) === n; })[0] };
    return { t: t };
  }
  function campos(a) {
    var o = a.obj, br = function (v) { return Number(v || 0).toFixed(2).replace('.', ','); };
    if (a.t === 'db') { var tot = (Number(o.q) || 1) * (Number(o.u) || 0); return { desc: o.d || '', forn: o.f || '', valor: br(tot), rotV: o.t === 'Recorrente' ? 'Valor por mês (R$)' : o.t === 'Parcelado' ? 'Valor total (R$)' : 'Valor (R$)' }; }
    if (a.t === 'avulsa') return { desc: o.desc || '', forn: o.forn || '', valor: br(o.valor), rotV: 'Valor (R$)' };
    if (a.t === 'socio') return { desc: o.descricao || '', forn: null, valor: br(o.valor), rotV: 'Valor (R$)' };
    if (a.t === 'rateio') return { desc: o.nome || '', forn: o.forn || '', valor: br(o.valor), rotV: 'Valor por mês (R$), dividido entre os condomínios' };
  }
  function salvarAlteracao() { if (typeof global.scheduleSave === 'function') global.scheduleSave(); }
  function editarLancamento(d) {
    var a = alvoLancamento(d); if (!a.obj || typeof global.mgbFormulario !== 'function') return Promise.resolve(false);
    var c = campos(a), lista = [{ nome: 'desc', rotulo: 'Descrição', valor: c.desc, largo: 1 }];
    if (c.forn !== null) lista.push({ nome: 'forn', rotulo: 'Fornecedor', valor: c.forn });
    lista.push({ nome: 'valor', rotulo: c.rotV, valor: c.valor, inputmode: 'decimal' });
    return global.mgbFormulario({ titulo: 'Editar lançamento', texto: d.item + (a.t === 'db' && a.obj.t !== 'À vista' ? ' · vale para todos os meses deste lançamento' : ''), botao: 'Salvar', campos: lista,
      validar: function (x) { if (!String(x.desc || '').trim()) return 'Escreva a descrição.'; if (!(numBR(x.valor) > 0)) return 'Valor inválido. Ex.: 1.250,00'; return ''; }
    }).then(function (v) {
      if (!v) return false;
      var o = a.obj, val = Math.round(numBR(v.valor) * 100) / 100, desc = String(v.desc).trim(), forn = String(v.forn || '').trim();
      if (a.t === 'db') { try { global.applyToFin(o, -1); } catch (e) {} o.d = desc; o.f = forn; o.u = Math.round(val / (Number(o.q) || 1) * 100) / 100; try { global.applyToFin(o, +1); } catch (e) {} }
      else if (a.t === 'avulsa') { o.desc = desc; o.forn = forn; o.valor = val; }
      else if (a.t === 'socio') { o.descricao = desc; o.valor = val; }
      else if (a.t === 'rateio') { moverFin(o.valor, o.inicio, o.meses || 1, -1); o.nome = desc; o.forn = forn; o.valor = val; moverFin(o.valor, o.inicio, o.meses || 1, +1); }
      try { global.mgbAcao && global.mgbAcao('Editou o lançamento ' + desc + ' (' + d.item + ')'); } catch (e) {}
      salvarAlteracao(); return true;
    });
  }
  function apagarLancamento(d) {
    var a = alvoLancamento(d); if (!a.obj) return Promise.resolve(false);
    var c = campos(a), pergunta = { titulo: 'Apagar lançamento?', texto: c.desc + ' · ' + d.item + (a.t === 'db' && a.obj.t !== 'À vista' ? '\nSai de todos os meses deste lançamento.' : ''), linhas: [['Valor', 'R$ ' + c.valor]], botao: 'Apagar', perigo: true };
    var conf = typeof global.mgbConfirmar === 'function' ? global.mgbConfirmar(pergunta) : Promise.resolve(global.confirm('Apagar "' + c.desc + '"?'));
    return Promise.resolve(conf).then(function (ok) {
      if (!ok) return false;
      var dp = ler('despPagamentos') || {};
      if (a.t === 'db') {
        var i = a.rows.indexOf(a.obj); if (i < 0) return false;
        try { global.applyToFin(a.obj, -1); } catch (e) {}
        a.rows.splice(i, 1);
        if (dp[d.m.id] && dp[d.m.id][d.item]) dp[d.m.id][d.item] = reindexarPagamentos(dp[d.m.id][d.item], i);
      } else if (a.t === 'avulsa') {
        global.eval('empresaAvulsas=empresaAvulsas.filter(function(x){return x.id!==' + JSON.stringify(a.obj.id) + '})');
        try { delete dp._empresa.Empresa['_av_' + a.obj.id]; } catch (e) {}
      } else if (a.t === 'socio') {
        global.eval('elevInvestimentos=elevInvestimentos.filter(function(x){return x.id!==' + JSON.stringify(a.obj.id) + '})');
      } else if (a.t === 'rateio') {
        moverFin(a.obj.valor, a.obj.inicio, a.obj.meses || 1, -1);
        global.eval('despesasComp=despesasComp.filter(function(x){return x.id!==' + JSON.stringify(a.obj.id) + '})');
      }
      try { global.mgbAcao && global.mgbAcao('Apagou o lançamento ' + c.desc + ' (' + d.item + ')'); } catch (e) {}
      salvarAlteracao(); return true;
    });
  }

  // ── Caiu um Pix → de quem é → dar baixa (um caminho só) ──
  var MES_L = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  function cobrancasAbertas() {
    var L = []; try { L = global.MGBClientes && global.MGBClientes.dados ? global.MGBClientes.dados() : []; } catch (e) { L = []; }
    var out = [];
    L.forEach(function (g) { g.contratos.forEach(function (c) { c.historico.forEach(function (h) {
      if (!(h.valor > 0) || h.status === 'pago' || h.status === 'sem cobrança') return;
      out.push({ mod: c.mod, item: c.item, key: h.ano + '-' + h.mes, ano: h.ano, mes: h.mes, valor: h.valor, nome: g.nome, razao: g.razao || '', status: h.status, modRot: c.modRot });
    }); }); });
    return out;
  }
  function darBaixa(c, recebido, mov) {
    var rp = ler('recPagamentos'); if (!rp) return false;
    var Q = (rp[c.mod] = rp[c.mod] || {}), I = (Q[c.item] = Q[c.item] || {}), pg = I[c.key] || { pago: false, obs: '' };
    var u = global.MGBAcesso && global.MGBAcesso.usuario ? (global.MGBAcesso.usuario() || {}) : {};
    I[c.key] = Object.assign({}, pg, { pago: true, fonte: 'manual', baixaEm: new Date().toISOString(), baixaPor: u.nome || '', baixaData: recebido.data, baixaForma: 'Pix direto', baixaValor: recebido.valor || null },
      recebido.texto ? { baixaObs: 'Extrato: ' + String(recebido.texto).slice(0, 120) } : {}, mov ? { baixaMov: mov.id } : {});
    try {                                                                   // aviso de pendências do Início respeita a baixa (mesmo que o 💵 do Faturamento)
      var fat = I._default && I._default.fatId, em = ler('fatEmissoes');
      if (fat && em && em[fat + '|' + c.ano + '-' + String(c.mes + 1).padStart(2, '0')]) em[fat + '|' + c.ano + '-' + String(c.mes + 1).padStart(2, '0')].pgManual = true;
    } catch (e) {}
    if (mov) mov.baixa = { mod: c.mod, item: c.item, key: c.key, em: new Date().toISOString() };
    try { global.mgbAcao && global.mgbAcao('Baixa pelo Pix de ' + c.item + ' (' + MES_L[c.mes] + '/' + c.ano + ')'); } catch (e) {}
    if (typeof global.scheduleSave === 'function') global.scheduleSave();
    try { global.buildLancRec(); } catch (e) {} try { global.buildVisaoEmpresa(); } catch (e) {}
    redesenharInicio();
    return true;
  }
  function abrirBaixaPix(movId) {
    var mov = movId != null ? (ler('empresaMovimentos') || []).filter(function (m) { return m.id === movId; })[0] : null;
    var hojeIso = (function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })(new Date());
    var antigo = document.getElementById('flx-pix'); if (antigo) antigo.remove();
    var w = document.createElement('div'); w.id = 'flx-pix'; w.className = 'flx-fundo';
    w.innerHTML = '<div class="flx-caixa flx-larga" role="dialog" aria-modal="true" aria-labelledby="flx-pix-t"><div class="flx-cab"><h2 id="flx-pix-t">Caiu um Pix: de quem é?</h2><button type="button" class="flx-link" data-fp="fechar">Fechar</button></div>' +
      '<p class="flx-sub">' + (mov ? 'Do extrato do banco.' : 'Digite o que apareceu no banco.') + ' O hub mostra as cobranças em aberto que mais combinam; "Dar baixa" marca como recebido, igual ao "Recebi (Pix/dinheiro)".</p>' +
      '<div class="flx-campos flx-tres"><label>Valor (R$)<input id="flx-pv" inputmode="decimal" value="' + (mov ? String((mov.valor || 0).toFixed(2)).replace('.', ',') : '') + '"></label>' +
      '<label>Data<input id="flx-pd" type="date" value="' + esc(mov ? mov.data : hojeIso) + '"></label>' +
      '<label>Nome no extrato<input id="flx-pn" value="' + esc(mov ? mov.desc : '') + '" placeholder="ex.: PIX RECEBIDO SUPERMERCADO X" autocomplete="off"></label></div>' +
      '<div id="flx-pc"></div></div>';
    document.body.appendChild(w);
    function fechar() { w.remove(); }
    function lerRec() { return { valor: Math.round(numBR(document.getElementById('flx-pv').value) * 100) / 100, data: document.getElementById('flx-pd').value, texto: document.getElementById('flx-pn').value }; }
    function lista(msg) {
      var r = lerRec(), C = candidatosBaixa(r.valor, r.texto, cobrancasAbertas()), bons = C.filter(function (c) { return c.pontos > 0; });
      var mostrar = (bons.length ? bons : C).slice(0, 8); w.__cand = mostrar;
      document.getElementById('flx-pc').innerHTML = (msg ? '<div class="flx-prev">' + msg + '</div>' : '') +
        (mostrar.length ? '<p class="flx-sub" style="margin-top:12px">' + (bons.length ? 'Mais prováveis:' : 'Nenhuma cobrança combina com esse valor ou nome. Todas em aberto:') + '</p><div class="flx-lista">' + mostrar.map(function (c, i) {
          return '<div class="flx-lin"><div><b>' + esc(c.nome) + (c.item !== c.nome ? ' · ' + esc(c.item) : '') + '</b><span>' + esc(c.modRot) + ' · ' + MES_L[c.mes] + '/' + c.ano + ' · ' + esc(c.status) + ' · ' + brl(c.valor) +
            (r.valor > 0 && c.dif < 0.01 ? ' · <b class="flx-okv">mesmo valor</b>' : '') + '</span></div><div class="flx-acs"><button type="button" class="flx-btn" data-fp="baixa:' + i + '">Dar baixa</button></div></div>'; }).join('') + '</div>'
          : '<p class="flx-sub" style="margin-top:12px">Não há cobrança em aberto nos últimos 4 meses.</p>') +
        (mov ? '<div class="flx-bts" style="margin-top:12px"><button type="button" class="flx-link" data-fp="ignorar">Não é de cliente (não perguntar de novo)</button></div>' : '');
    }
    w.addEventListener('input', function (ev) { if (/^flx-p[vn]$/.test(ev.target.id)) lista(); });
    w.addEventListener('click', function (ev) {
      if (ev.target === w) return fechar();
      var b = ev.target.closest('[data-fp]'); if (!b) return;
      var a = b.getAttribute('data-fp');
      if (a === 'fechar') fechar();
      else if (a === 'ignorar') { mov.baixa = { ignorado: true, em: new Date().toISOString() }; if (typeof global.scheduleSave === 'function') global.scheduleSave(); try { global.buildVisaoEmpresa(); } catch (e) {} fechar(); }
      else if (a.indexOf('baixa:') === 0) {
        var c = (w.__cand || [])[+a.slice(6)], r = lerRec(); if (!c) return;
        if (!r.data) { lista('Informe a data do Pix.'); return; }
        darBaixa(c, r, mov);
        w.querySelector('.flx-caixa').innerHTML = '<h2>Baixa feita</h2><p class="flx-sub">' + esc(c.item) + ' · ' + MES_L[c.mes] + '/' + c.ano + ' marcado como recebido (Pix de ' + brl(r.valor || c.valor) + ' em ' + esc(brData(r.data)) + ').' +
          ' Aparece como pago na ficha, na Visão Receita e no Faturamento. Para desfazer, use "Desfazer baixa" na Visão Receita.</p><div class="flx-bts"><button type="button" class="flx-btn" id="flx-pf">Fechar</button></div>';
        document.getElementById('flx-pf').addEventListener('click', fechar);
      }
    });
    w.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') fechar(); });
    lista();
    setTimeout(function () { var f = document.getElementById(mov ? 'flx-pn' : 'flx-pv'); if (f) f.focus(); }, 0);
  }

  // Nova receita avulsa → "Emitir a nota agora": abre Contabilidade › Nota Fiscal já com a receita escolhida
  function abrirNotaAvulsa(item, n) {
    if (n == null) {
      try { global.goPage('contabilidade'); } catch (e) {}
      try { var aba = Array.prototype.filter.call(document.querySelectorAll('#page-contabilidade .ferr-tab'), function (t) { return /nota fiscal/i.test(t.textContent); })[0]; global.showContabTab('nota', aba); } catch (e) {}
      n = 25;
    }
    var b = Array.prototype.filter.call(document.querySelectorAll('#f-nota-avulsas [data-it]'), function (x) { return x.getAttribute('data-it') === item; })[0];
    if (b) { b.click(); try { document.getElementById('ferr-nota').scrollIntoView({ block: 'start' }); } catch (e) {} return; }
    var sel = document.getElementById('f-nota-cli');
    if (sel && Array.prototype.some.call(sel.options, function (o) { return o.value === '_avulsa|' + item; }) && n < 20) { sel.value = '_avulsa|' + item; try { global.fNotaCliente(); } catch (e) {} return; }
    if (n > 0) setTimeout(function () { abrirNotaAvulsa(item, n - 1); }, 200);
  }

  // Lista única de quem falta assinar (27/11, Usabilidade item 9): contratos e aditivos de todos os cadastros
  // (clientes, condomínios, lojas do Mercadão), com dias desde o envio, contato e "Conferir agora".
  var ROT_MOD = { elev: 'Tela Vertical', mercadao: 'Mercadão', radio: 'Rádio interna', tv: 'TV interna', vaapty: 'Vaapty', mb: 'Móveis Brasília', radioops: 'Rádio Moinho', taroba: 'Tarobá', massa: 'Rede Massa' };
  function abrirListaAssinaturas() {
    var antigo = document.getElementById('flx-assin'); if (antigo) antigo.remove();
    var w = document.createElement('div'); w.id = 'flx-assin'; w.className = 'flx-fundo';
    w.innerHTML = '<div class="flx-caixa flx-larga" role="dialog" aria-modal="true" aria-labelledby="flx-assin-t"><div class="flx-cab"><h2 id="flx-assin-t">Quem falta assinar</h2><button type="button" class="flx-link" data-fa="fechar">Fechar</button></div><div id="flx-assin-c"></div></div>';
    document.body.appendChild(w);
    function fechar() { w.remove(); }
    function desenhar(msg) {
      var ci = ler('clientesInfo') || {}, L = global.MGBInicio && global.MGBInicio.aguardandoAssinatura ? global.MGBInicio.aguardandoAssinatura(ci, new Date()) : [];
      var linhas = L.map(function (a, i) {
        var info = (ci[a.mod] || {})[a.nome] || {}, tel = String(info.tel || '').replace(/\D/g, ''), url = a.tipo === 'aditivo' ? '' : info.contratoEnviadoUrl;
        var dias = a.dias == null ? 'data de envio não registrada' : a.dias === 0 ? 'enviado hoje' : 'enviado há ' + (a.dias === 1 ? '1 dia' : a.dias + ' dias');
        return '<div class="flx-lin' + (a.dias != null && a.dias >= 7 ? ' flx-velho' : '') + '"><div><b>' + esc(a.nome) + '</b><span>' + esc(ROT_MOD[a.mod] || a.mod) + ' · ' + (a.tipo === 'aditivo' ? 'aditivo de renovação' : 'contrato') + ' · ' + esc(dias) +
          (info.email ? ' · ' + esc(info.email) : '') + '</span>' +
          (a.falta && a.falta.length ? '<span class="flx-falta">Falta assinar: <b>' + esc(a.falta.join(', ')) + '</b>' + (a.ja && a.ja.length ? ' · já assinou: ' + esc(a.ja.join(', ')) : '') + '</span>' : '') +
          '</div><div class="flx-acs">' +
          (tel ? '<a class="flx-btn2" href="https://wa.me/55' + tel + '?text=' + encodeURIComponent('Olá! Passando para lembrar do ' + (a.tipo === 'aditivo' ? 'aditivo' : 'contrato') + ' da MGB que enviamos para assinatura por e-mail (Assinafy). Qualquer dúvida, estou à disposição.') + '" target="_blank" rel="noopener">Lembrar no WhatsApp</a>' : '') +
          (url && /^https:\/\//.test(url) ? '<a class="flx-btn2" href="' + esc(url) + '" target="_blank" rel="noopener">Ver documento</a>' : '') +
          '<button type="button" class="flx-btn2" data-fa="ficha:' + i + '">Ficha</button></div></div>';
      }).join('');
      document.getElementById('flx-assin-c').innerHTML = '<p class="flx-sub">' + (L.length ? L.length + (L.length === 1 ? ' documento enviado à Assinafy ainda sem todas as assinaturas.' : ' documentos enviados à Assinafy ainda sem todas as assinaturas.') + ' O hub confere sozinho a cada 30 minutos.' : 'Nenhum documento aguardando assinatura.') + '</p>' +
        '<div class="flx-bts"><button type="button" class="flx-btn" data-fa="conferir">Conferir agora</button><span class="flx-sub" role="status">' + esc(msg || '') + '</span></div>' +
        (L.length ? '<div class="flx-lista">' + linhas + '</div>' : '');
      w.__lista = L;
    }
    w.addEventListener('click', function (ev) {
      if (ev.target === w) return fechar();
      var b = ev.target.closest('[data-fa]'); if (!b) return;
      var a = b.getAttribute('data-fa');
      if (a === 'fechar') fechar();
      else if (a === 'conferir') {
        b.disabled = true; b.textContent = 'Conferindo…';
        Promise.resolve(global.mgbConferirAssinaturas ? global.mgbConferirAssinaturas() : 0).then(function (n) {
          desenhar(n ? (n === 1 ? '1 documento foi assinado.' : n + ' documentos foram assinados.') : 'Nenhuma assinatura nova.'); redesenharInicio();
        }, function () { desenhar('Não consegui conferir agora. Tente de novo em instantes.'); });
      } else if (a.indexOf('ficha:') === 0) { var x = (w.__lista || [])[+a.slice(6)]; fechar(); if (x && global.MGBClientes) global.MGBClientes.abrirPorNome(x.nome); }
    });
    w.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') fechar(); });
    desenhar();
    setTimeout(function () { var f = w.querySelector('[data-fa="conferir"]'); if (f) f.focus(); }, 0);
  }

  // Formulário rápido de anunciante (sem CRM), aberto pelo Novo cliente → "Não está no CRM?"
  var formDireto = false;
  function formAnuncianteRapido() {
    try { global.goOperacional('telavertical', 'tvanunc'); } catch (e) {}
    setTimeout(function () {
      var form = document.getElementById('anunc-form'); if (!form) return;
      if (!form.classList.contains('open')) { formDireto = true; global.toggleAnuncForm(); }
      try { form.scrollIntoView({ block: 'start', behavior: 'smooth' }); var n = document.getElementById('an-nome'); if (n) n.focus(); } catch (e) {}
    }, 300);
  }

  function estilos() {
    if (document.getElementById('flx-css')) return;
    var st = document.createElement('style'); st.id = 'flx-css';
    st.textContent = '.flx-et{display:inline-block;font:700 11.5px "DM Sans",system-ui,sans-serif;padding:3px 9px;border-radius:999px;margin:0 6px 6px 0}.flx-linha{margin-bottom:4px}' +
      '.flx-socio{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between;background:#fff;border:1px solid #E3D8BF;border-radius:10px;padding:12px 14px;margin:0 0 12px}' +
      '.flx-socio div{display:flex;flex-direction:column;gap:2px;min-width:0}.flx-socio b{font:700 13.5px "DM Sans",system-ui,sans-serif;color:#16294F}.flx-socio span{font-size:12.5px;color:#5D5868}' +
      '.flx-btn{font:700 13px "DM Sans",system-ui,sans-serif;padding:9px 14px;border-radius:10px;border:0;background:#16294F;color:#fff;cursor:pointer}' +
      '.flx-btn2{font:700 13px "DM Sans",system-ui,sans-serif;padding:10px 16px;border-radius:10px;cursor:pointer;background:#fff;color:#16294F;border:1px solid #C0A062}' +
      '.flx-quem{display:inline-flex;gap:6px;flex-wrap:wrap;margin-left:4px;vertical-align:middle}.flx-chip{font:700 12px "DM Sans",system-ui,sans-serif;padding:5px 10px;border-radius:999px;border:1px solid #C0A062;background:#fff;color:#16294F;cursor:pointer}' +
      '.flx-chip.flx-on{background:#16294F;color:#fff;border-color:#16294F}.flx-alerta{color:#B42318!important}' +
      '.flx-ok{color:#15803D!important;font-weight:700}.flx-link{border:0;background:none;color:#4E38B2;text-decoration:underline;cursor:pointer;font:inherit;padding:0 0 0 6px}' +
      '.flx-btn:focus-visible,.flx-btn2:focus-visible,.flx-link:focus-visible{outline:2px solid #4E38B2;outline-offset:2px}' +
      '.flx-fundo{position:fixed;inset:0;background:rgba(36,26,56,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px}' +
      '.flx-caixa{background:#fff;border-radius:16px;max-width:560px;width:100%;padding:22px;font-family:"DM Sans",system-ui,sans-serif;color:#241A38;box-shadow:0 20px 50px rgba(36,26,56,.25)}' +
      '.flx-caixa h2{margin:0 0 6px;font-size:19px}.flx-sub{color:#5D5868;font-size:14px;margin:0 0 14px}.flx-campos{display:grid;gap:10px}' +
      '.flx-campos label{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600;color:#5D5868}.flx-campos input{min-height:40px;border:1px solid #CFC7E6;border-radius:10px;padding:0 12px;font:400 15px "DM Sans",system-ui,sans-serif;color:#241A38}' +
      '.flx-prev{margin:14px 0 4px;padding:10px 12px;background:#ECE8FA;border-radius:10px;font-size:14px}.flx-erro{color:#B42318;font-size:13px;min-height:18px;margin:4px 0}.flx-bts{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}' +
      '.flx-larga{max-width:760px;max-height:86vh;overflow:auto}.flx-cab{display:flex;justify-content:space-between;align-items:center;gap:12px}' +
      '.flx-lista{display:flex;flex-direction:column;margin-top:12px;border-top:1px solid #E4DFF0}.flx-lin{display:flex;flex-wrap:wrap;gap:8px 14px;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid #E4DFF0}' +
      '.flx-lin>div:first-child{display:flex;flex-direction:column;gap:2px;min-width:0}.flx-lin b{font-size:15px}.flx-lin span{font-size:13px;color:#5D5868}.flx-velho b::after{content:" · há mais de uma semana";color:#B45309;font-weight:600;font-size:12.5px}' +
      '.flx-lin span.flx-falta{color:#B45309}.flx-lin span.flx-falta b{font-size:13px}' +
      '.flx-acs{display:flex;gap:6px;flex-wrap:wrap}.flx-acs .flx-btn2{padding:7px 12px;font-size:12.5px;text-decoration:none;color:#4E38B2;border-color:#CFC7E6}' +
      '.flx-tres{grid-template-columns:140px 160px 1fr}@media (max-width:600px){.flx-tres{grid-template-columns:1fr}}.flx-okv{color:#15803D!important}' +
      '.flx-dupla{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media (max-width:480px){.flx-dupla{grid-template-columns:1fr}}' +
      '.flx-caixa .flx-btn{background:#4E38B2}.flx-caixa .flx-btn2{color:#4E38B2;border-color:#CFC7E6}';
    document.head.appendChild(st);
  }

  function ligar() {
    estilos();
    ligarMesesAnteriores();
    ligarConferenciaAditivos();
    setTimeout(rodada, 12000);                  // primeira conferência (inclui aditivos) logo depois de abrir
    envelopar('buildAnunciantes', decorarAnunciantes);
    envelopar('tvPainelRender', decorarPainelTV);
    envelopar('tvCondosRender', decorarCondominio);
    // Lead da Rádio Moinho fechado: não há contrato no hub (campanha e PI ficam no Rádio Ops); vira cliente
    // na hora e a nota sai pelo Faturamento do mês, com o valor do Rádio Ops (27/11)
    envelopar('leadFecharRegistrarCliente', function (ctx, args) {
      var l = args[0]; if (!l || l.produto !== 'radioops') return;
      if (!l.itemCriado || l.itemCriado === 'None') l.itemCriado = l.nome;
      try { global.leadToast('✅ "' + l.nome + '" fechado! A campanha é lançada no Rádio Ops; a nota da Moinho sai no Faturamento do mês.'); } catch (e) {}
      if (typeof global.scheduleSave === 'function') global.scheduleSave();
    });
    // Porta única: "+ Novo anunciante" da aba Anunciantes abre o Novo cliente (contrato, cadastro, faturamento)
    envelopar('toggleAnuncForm', function () {}, function () {
      var form = document.getElementById('anunc-form');
      if (formDireto) { formDireto = false; return; }
      if (form && !form.classList.contains('open') && temNovo()) { global.MGBNovo.escolher('anunciante'); return false; }
    });
    // Renomear unidade leva junto anunciantes, pagos, cadastro, cobranças e lead
    envelopar('confirmModal', function (ctx) {
      if (!ctx) return;
      var novo = ler('curItem'); if (!novo || novo === ctx.de) return;
      var n = renomearNoEstado({ anunciantes: ler('anunciantes'), despesasComp: ler('despesasComp'), elevInvestimentos: ler('elevInvestimentos'), despPagamentos: ler('despPagamentos'),
        clientesInfo: ler('clientesInfo'), recPagamentos: ler('recPagamentos'), pagamentos: ler('pagamentos'), leads: ler('leads') }, ctx.mod, ctx.de, novo);
      if (n) { if (typeof global.scheduleSave === 'function') global.scheduleSave(); try { global.buildAll(); } catch (e) {} }
    }, function () { return ler('modalMode') === 'edit' ? { mod: ler('curMod'), de: ler('curItem') } : null; });
    abrirDoEndereco();
    setInterval(rodada, 10 * 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) setTimeout(rodada, 2500); });
    // Tabela de despesas do cliente/unidade e despesas do condomínio na Tela Vertical (defeito achado em 27/11)
    andarPagamentosAoRemover('delItem', function () { return { mod: ler('curMod'), item: ler('curItem') }; });
    andarPagamentosAoRemover('tvCondoDespRemover', function () { return { mod: 'elev', item: ler('tvCondoSel') }; });
  }

  global.MGBFluxos = Object.assign({ acertosAte: acertosAte, acertosPuro: acertosPuro, ligar: ligar, abrirAditivo: abrirAditivo, formAnuncianteRapido: formAnuncianteRapido, abrirListaAssinaturas: abrirListaAssinaturas, editarLancamento: editarLancamento, apagarLancamento: apagarLancamento, abrirNotaAvulsa: abrirNotaAvulsa, abrirBaixaPix: abrirBaixaPix, repasseDoMes: repasseDoMes, coberturas: coberturas, cobertoPor: function (k) { return tvCobre()[k] || null; }, COBRE_DESDE: COBRE_DESDE }, regras);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligar); else ligar();
})(typeof window !== 'undefined' ? window : globalThis);
