/* Hub MGB — Funil de vendas no desenho do Hub v2 (aprovado em 23/11/2026).
 *
 * Só apresentação. O funil continua o mesmo do index.html: buildLeads, leadsFiltrados, leadChangeStage,
 * arrastar entre colunas (leadColDrop), a janela do lead (openLeadModal) e os filtros #leads-f-*.
 * Aqui: cabeçalho, faixa compacta de retornos atrasados, filtro por produto em botões, cartões no
 * desenho novo e os filtros antigos recolhidos em "Mais filtros".
 */
(function (global) {
  'use strict';
  var doc = global.document;

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(v) { return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  var PROD = { elev: ['Tela Vertical', '#16294F', '#E7EBF3'], vaapty: ['Vaapty', '#9D174D', '#FCE7F3'], radio: ['Rádio', '#8A4B08', '#FDF2E3'], tv: ['TV Interna', '#1E40AF', '#E0E7FF'], mercadao: ['Rádio Mercadão', '#9A3412', '#FFEDD5'], condo: ['Condomínio', '#0E7490', '#CFFAFE'] };

  // ── Regras puras (testadas em bot/test/funil.test.js) ────────────────────
  function situacaoLead(l, vencido) {
    if (l.estagio === 'fechado') return (l.itemCriado && l.itemCriado !== 'None') ? { txt: 'cliente', tom: 'ok' } : { txt: 'esperando cadastro', tom: 'atencao' };
    if (l.estagio === 'perdido') return null;
    if (!l.lembrete) return { txt: 'sem retorno marcado', tom: 'neutro' };
    var dia = String(l.lembrete).slice(0, 10), d = dia.split('-').reverse().slice(0, 2).join('/');
    // 27/11 (usabilidade): retorno de hoje aparecia como "Retorno era 27/11" (atrasado) no próprio dia
    if (dia === hojeISO()) return { txt: 'Retorno hoje', tom: 'atencao' };
    return { txt: 'Retorno ' + d, tom: vencido ? 'erro' : 'neutro' };
  }
  function hojeISO() { var h = new Date(); return h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0') + '-' + String(h.getDate()).padStart(2, '0'); }
  function resumoFunil(leads) {
    var r = { total: leads.length, porProduto: {}, negociando: 0, fechados: 0 };
    leads.forEach(function (l) {
      r.porProduto[l.produto] = (r.porProduto[l.produto] || 0) + 1;
      if (l.estagio === 'negociando') r.negociando += Number(l.valor) || 0;
      if (l.estagio === 'fechado') r.fechados++;
    });
    return r;
  }
  // Cadastro (clientesInfo) do cliente que veio deste lead. O módulo nem sempre é o produto do lead:
  // lead de condomínio vira cadastro na Tela Vertical (elev), lead de rádio pode virar Mercadão. Procura
  // primeiro no módulo esperado e depois nos outros; entre vários, prefere o que tem contrato na Assinafy.
  function cadastroDoLead(l, info) {
    if (!l || !info) return null;
    var nome = (l.itemCriado && l.itemCriado !== 'None') ? l.itemCriado : l.nome;
    if (!nome) return null;
    var primeiro = l.produto === 'condo' ? 'elev' : l.produto;
    var mods = [primeiro].concat(Object.keys(info).filter(function (m) { return m !== primeiro && m.charAt(0) !== '_'; }));
    var achados = mods.map(function (m) { return info[m] && info[m][nome]; }).filter(function (x) { return x && typeof x === 'object'; });
    return achados.filter(function (x) { return x.assinadoEm || x.assinafyDocId; })[0] || achados[0] || null;
  }

  var regras = { situacaoLead: situacaoLead, resumoFunil: resumoFunil, cadastroDoLead: cadastroDoLead };
  if (typeof module !== 'undefined' && module.exports) module.exports = regras;
  if (!doc) return;

  function ler(nome, padrao) { try { var v = global.eval('typeof ' + nome + "!=='undefined'?" + nome + ':undefined'); return v === undefined ? padrao : v; } catch (e) { return padrao; } }
  function pill(p) { var x = PROD[p] || [p || '—', '#5D5868', '#EFEBF7']; return '<span class="fun2-pill" style="color:' + x[1] + ';background:' + x[2] + '">' + esc(x[0]) + '</span>'; }
  var verLista = false;

  // Ícones de linha do Design System (situação vira chip com ícone + palavra, nunca só cor)
  var ICO_SIT = {
    erro: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/></svg>',
    atencao: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>'
  };
  // Cartão novo (substitui leadCardHtml; mesmos gatilhos de arrastar e abrir)
  function cartao(l) {
    var venc = false; try { venc = global.leadLembreteVencido(l); } catch (e) {}
    var s = situacaoLead(l, venc);
    var avisos = '';
    try {
      var inf = l.estagio === 'fechado' ? cadastroDoLead(l, ler('clientesInfo', {})) : null;
      if (inf && inf.assinadoEm) avisos += '<span class="fun2-av fun2-ok">Contrato assinado em ' + new Date(inf.assinadoEm).toLocaleDateString('pt-BR') + '</span>';
      else if (inf && inf.assinafyDocId) avisos += '<span class="fun2-av">Aguardando assinatura</span>';
    } catch (e) {}
    if (l.estagio === 'fechado' && !String(l.email || '').trim()) avisos += '<span class="fun2-av fun2-erro">Sem e-mail: o contrato não pode ser enviado</span>';
    try { if (l.estagio === 'fechado' && l.produto !== 'condo' && (l.criado || '') >= '2026-11-03' && !global.leadFiscalCompleto(l)) avisos += '<span class="fun2-av fun2-erro">Endereço da nota incompleto</span>'; } catch (e) {}
    var etapas = (ler('LEAD_STAGES', []) || []).map(function (st) { return '<option value="' + st.id + '"' + (st.id === l.estagio ? ' selected' : '') + '>' + esc(String(st.label).replace(/\s*[✅❌]/g, '')) + '</option>'; }).join('');
    var tel = String(l.tel || '').replace(/\D/g, '');
    // Próxima etapa (27/11): fechado sem cadastro → Novo cliente já com este lead; cadastrado → ficha do cliente
    var prox = '';
    if (l.estagio === 'fechado' && (l.produto !== 'condo' || (s && s.txt === 'esperando cadastro'))) prox = s && s.txt === 'esperando cadastro'
      ? '<button type="button" class="fun2-prox" onclick="event.stopPropagation();MGBNovo.abrirLead(' + l.id + ')">Cadastrar cliente</button>'
      : l.produto === 'radioops' ? '<button type="button" class="fun2-prox fun2-prox2" onclick="event.stopPropagation();goPage(\'radioops\')">Abrir Rádio Ops</button>'
      : '<button type="button" class="fun2-prox fun2-prox2" onclick="event.stopPropagation();MGBClientes.abrirPorNome(' + esc(JSON.stringify(String(l.itemCriado || l.nome))) + ')">Ver ficha</button>';
    return '<div class="lead-card fun2-card' + (venc ? ' overdue' : '') + '" draggable="true" ondragstart="leadCardDragStart(event,' + l.id + ')" ondragend="leadCardDragEnd(event)" ' +
      'onclick="if(!event.target.closest(\'select,a\')) openLeadModal(\'edit\',' + l.id + ')" tabindex="0" role="button" aria-label="Abrir ' + esc(l.nome) + '">' +
      '<b class="fun2-nome">' + esc(l.nome) + '</b>' +
      (l.responsavel ? '<span class="fun2-resp">' + esc(l.responsavel) + (l.funcao ? ' · ' + esc(l.funcao) : '') + '</span>' : '') +
      '<div class="fun2-linha">' + pill(l.produto) + '<span class="fun2-valor">' + (l.valor ? brl(l.valor) : '—') + (l.formaPg === 'permuta' ? ' · permuta' : '') + '</span></div>' +
      (s ? '<span class="fun2-sit fun2-' + s.tom + '">' + (ICO_SIT[s.tom] || '') + esc(s.tom === 'erro' ? s.txt.replace(/^Retorno /, 'Retorno era ') : s.txt) + (l.lembrete && String(l.lembrete).indexOf('T') > 0 && s.txt.indexOf('Retorno') === 0 ? ' às ' + esc(String(l.lembrete).slice(11, 16)) : '') + '</span>' : '') +
      avisos + prox +
      '<div class="fun2-acoes"><label class="fun2-oculto" for="fun2-st-' + l.id + '">Mover ' + esc(l.nome) + '</label><select id="fun2-st-' + l.id + '" class="fun2-mover" onclick="event.stopPropagation()" onchange="leadChangeStage(' + l.id + ',this.value)">' + etapas + '</select>' +
      (tel ? '<a class="fun2-wa" href="https://wa.me/55' + tel + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">WhatsApp</a>' : '') + '</div></div>';
  }

  function decorar() {
    var pg = doc.getElementById('page-leads');
    if (!pg) return;
    pg.classList.add('fun2');
    var titulo = pg.querySelector('.page-title'), sub = pg.querySelector('.page-sub');
    if (titulo) titulo.textContent = 'Funil de vendas';
    if (sub) sub.textContent = 'Do primeiro contato até o contrato assinado';
    var novo = pg.querySelector('.page-hdr button[onclick*="openLeadModal"]');
    if (novo) { novo.className = 'fun2-btn'; novo.textContent = 'Novo lead'; novo.removeAttribute('style'); }
    var planilha = doc.getElementById('leads-sheet-link');
    if (planilha) { planilha.className = 'fun2-btn2'; planilha.textContent = 'Abrir planilha'; }

    var todos = ler('leads', []) || [];
    var R = resumoFunil(todos);
    var prodSel = doc.getElementById('leads-f-prod'), atual = prodSel ? prodSel.value : '';
    var barra = doc.getElementById('fun2-barra');
    if (!barra) {
      barra = doc.createElement('div'); barra.id = 'fun2-barra';
      var filtros = doc.getElementById('leads-filtros');
      filtros.parentNode.insertBefore(barra, filtros);
      barra.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-fun2]'); if (!b) return;
        var a = b.getAttribute('data-fun2');
        if (a === 'mais') { pg.classList.toggle('fun2-filtros-abertos'); b.setAttribute('aria-expanded', String(pg.classList.contains('fun2-filtros-abertos'))); return; }
        if (a.indexOf('visao:') === 0) { visao = a.slice(6) === 'tabela' ? 'tabela' : 'kanban'; try { localStorage.setItem('fun2_visao', visao); } catch (e) {} global.buildLeads(); return; }
        if (prodSel) { prodSel.value = a === 'todos' ? '' : a.slice(5); global.buildLeads(); }
      });
      // Pesquisa sempre à vista (30/11, Eder: "onde eu pesquiso o cliente?") — vive fora da barra
      // porque a barra é reconstruída a cada buildLeads e o campo perderia o foco enquanto digita.
      var bwrap = doc.createElement('div'); bwrap.id = 'fun2-busca-wrap';
      bwrap.innerHTML = '<label class="fun2-oculto" for="fun2-busca">Buscar lead</label>' +
        '<input id="fun2-busca" type="search" placeholder="🔎 Buscar lead: nome, contato, telefone, e-mail…" autocomplete="off">';
      barra.parentNode.insertBefore(bwrap, barra);
      bwrap.querySelector('#fun2-busca').addEventListener('input', function () {
        var alvo = doc.getElementById('leads-f-busca');
        if (alvo) { alvo.value = this.value; global.buildLeads(); }
      });
    }
    var fb = doc.getElementById('fun2-busca'), fbAlvo = doc.getElementById('leads-f-busca');
    if (fb && fbAlvo && doc.activeElement !== fb && fb.value !== fbAlvo.value) fb.value = fbAlvo.value;
    var chips = [['todos', 'Todos', R.total]].concat(Object.keys(R.porProduto).sort(function (a, b) { return R.porProduto[b] - R.porProduto[a]; }).map(function (p) { return ['prod:' + p, (PROD[p] || [p])[0], R.porProduto[p]]; }));
    barra.innerHTML = chips.map(function (c) {
      var on = c[0] === 'todos' ? !atual : c[0] === 'prod:' + atual;
      return '<button type="button" class="fun2-chip' + (on ? ' fun2-on' : '') + '" aria-pressed="' + on + '" data-fun2="' + esc(c[0]) + '">' + esc(c[1]) + ' · ' + c[2] + '</button>';
    }).join('') +
      '<button type="button" class="fun2-chip fun2-mais" data-fun2="mais" aria-expanded="' + pg.classList.contains('fun2-filtros-abertos') + '">Mais filtros</button>' +
      '<span class="fun2-visao" role="group" aria-label="Modo de exibição">' +
        '<button type="button" class="fun2-chip' + (visao === 'kanban' ? ' fun2-on' : '') + '" aria-pressed="' + (visao === 'kanban') + '" data-fun2="visao:kanban">▦ Kanban</button>' +
        '<button type="button" class="fun2-chip' + (visao === 'tabela' ? ' fun2-on' : '') + '" aria-pressed="' + (visao === 'tabela') + '" data-fun2="visao:tabela">☰ Tabela</button></span>' +
      '<span class="fun2-resumo">Em negociação: R$ ' + brl(R.negociando) + '/mês · fechados: ' + R.fechados + '</span>';
    avisoFiltros(barra);

    // Retornos atrasados: faixa compacta com a lista recolhida
    var hoje = doc.getElementById('leads-hoje');
    if (hoje) {
      var pend = []; try { pend = global.leadsPendentes(); } catch (e) {}
      if (!pend.length) hoje.innerHTML = '';
      else {
        var datas = pend.map(function (l) { return String(l.lembrete || '').slice(0, 10); }).filter(Boolean).sort();
        var antigo = datas.length ? datas[0].split('-').reverse().slice(0, 2).join('/') : '';
        var hj = hojeISO(), nHoje = datas.filter(function (x) { return x === hj; }).length, nAtr = pend.length - nHoje;
        var titulo = [nHoje ? nHoje + (nHoje === 1 ? ' retorno para hoje' : ' retornos para hoje') : '', nAtr ? nAtr + (nAtr === 1 ? ' atrasado' : ' atrasados') + (antigo && antigo !== hj.split('-').reverse().slice(0, 2).join('/') ? ' (o mais antigo é de ' + antigo + ')' : '') : ''].filter(Boolean).join(' · ');
        hoje.innerHTML = '<section class="fun2-retornos"><div class="fun2-ret-cab"><b>' + titulo + '</b>' +
          '<button type="button" class="fun2-btn" id="fun2-ver-lista" aria-expanded="' + verLista + '">' + (verLista ? 'Esconder a lista' : 'Ver a lista de retornos') + '</button></div>' +
          (verLista ? '<ul>' + pend.map(function (l) {
            var tel = String(l.tel || '').replace(/\D/g, ''), q = ''; try { q = global.leadFmtLembrete(l); } catch (e) {}
            return '<li><span class="fun2-ret-nome">' + esc(l.nome) + '</span>' + pill(l.produto) + '<span class="fun2-ret-data">' + esc(q) + '</span>' +
              (tel ? '<a class="fun2-btn2" href="https://wa.me/55' + tel + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
              '<button type="button" class="fun2-btn2" onclick="openLeadModal(\'edit\',' + l.id + ')">Abrir</button></li>';
          }).join('') + '</ul>' : '') + '</section>';
        var b = doc.getElementById('fun2-ver-lista');
        if (b) b.addEventListener('click', function () { verLista = !verLista; decorar(); });
      }
    }
    // Rótulos das colunas sem emoji e com o total da coluna
    abasEtapas(pg);
    tabela(pg);
    pg.querySelectorAll('.lead-col-hdr').forEach(function (h) {
      Array.prototype.forEach.call(h.childNodes, function (n) { if (n.nodeType === 3) n.textContent = n.textContent.replace(/\s*[✅❌]/g, ''); });
    });
  }

  // ── Aviso de filtro ativo (01/12, Eder: "sumiu os leads") ────────────────
  // Os filtros antigos (etapa, origem, período) ficam atrás do "Mais filtros"; quando um deles
  // liga — ex.: clicou no "＋ N de meses anteriores" do Fechado — as outras colunas zeram e
  // parece que os leads sumiram. Faixa amarela diz o que está filtrando e limpa num clique.
  function avisoFiltros(barra) {
    var v = function (id) { var e = doc.getElementById(id); return e ? String(e.value || '').trim() : ''; };
    var ETQ = { novo: 'Novo', contatado: 'Contatado', negociando: 'Negociando', fechado: 'Fechado', perdido: 'Perdido' };
    var partes = [];
    if (v('leads-f-estagio')) partes.push('só a etapa <b>' + esc(ETQ[v('leads-f-estagio')] || v('leads-f-estagio')) + '</b>');
    if (v('leads-f-prod')) { var rp = v('leads-f-prod'); try { var m2 = global.leadModPor(rp); if (m2 && m2.label) rp = String(m2.label).split('—')[0].trim(); } catch (e) {} partes.push('produto <b>' + esc(rp) + '</b>'); }
    if (v('leads-f-resp')) partes.push(v('leads-f-resp') === '__sem__' ? '<b>sem responsável</b>' : 'responsável <b>' + esc(v('leads-f-resp')) + '</b>');
    if (v('leads-f-origem')) partes.push('origem <b>' + esc(v('leads-f-origem')) + '</b>');
    if (v('leads-f-ini') || v('leads-f-fim')) {
      var br = function (d) { return d ? d.split('-').reverse().join('/') : ''; };
      partes.push('entrada ' + (v('leads-f-ini') ? 'de <b>' + br(v('leads-f-ini')) + '</b> ' : '') + (v('leads-f-fim') ? 'até <b>' + br(v('leads-f-fim')) + '</b>' : ''));
    }
    var av = doc.getElementById('fun2-faviso');
    if (!partes.length) { if (av) av.remove(); return; }
    if (!av) {
      av = doc.createElement('div'); av.id = 'fun2-faviso';
      barra.parentNode.insertBefore(av, barra.nextSibling);
      av.addEventListener('click', function (ev) {
        if (!ev.target.closest('[data-fun2-limpar]')) return;
        try { global.leadsLimparFiltros(); } catch (e) {}
      });
    }
    av.innerHTML = '<span>⚠️ Mostrando ' + partes.join(' · ') + ' — os outros leads continuam aí, só estão filtrados.</span>' +
      '<button type="button" data-fun2-limpar="1">✕ Limpar filtros</button>';
  }

  // ── Visão tabela (01/12, item 3 da lista Twenty): kanban ↔ tabela ordenável ──
  var visao = 'kanban';
  try { visao = localStorage.getItem('fun2_visao') === 'tabela' ? 'tabela' : 'kanban'; } catch (e) {}
  var tabOrd = { col: 'estagio', dir: 1 };
  var ORD_EST = { novo: 0, contatado: 1, negociando: 2, fechado: 3, perdido: 4 };
  var ESTAGIOS = [['novo', 'Novo'], ['contatado', 'Contatado'], ['negociando', 'Negociando'], ['fechado', 'Fechado'], ['perdido', 'Perdido']];
  function tabChave(l) {
    switch (tabOrd.col) {
      case 'nome': return String(l.nome || '').toLowerCase();
      case 'produto': return ((PROD[l.produto] || [l.produto || ''])[0] || '').toLowerCase();
      case 'valor': return Number(l.valor) || 0;
      case 'estagio': return ORD_EST[l.estagio] !== undefined ? ORD_EST[l.estagio] : 9;
      case 'retorno': return l.lembrete || '9999-99';
      default: return l.criado || '';
    }
  }
  // ── Ações em lote (01/12, item 4 da lista Twenty): marcar leads na tabela e agir de uma vez ──
  var selIds = {}, loteConfirma = false;
  function selLista(L) { return L.filter(function (l) { return selIds[l.id]; }); }
  function csvLote(ls) {
    var CAB = ['Nome', 'Responsável', 'Função', 'Telefone', 'E-mail', 'Produto', 'Etapa', 'Valor/mês', 'Origem', 'Entrou', 'Retorno', 'Observações', 'Financeiro', 'Tel. financeiro', 'E-mail financeiro', 'Aniversário'];
    var cel = function (v) { v = String(v == null ? '' : v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var linhas = ls.map(function (l) {
      return [l.nome, l.responsavel, l.funcao, l.tel, l.email, (PROD[l.produto] || [l.produto || ''])[0], l.estagio,
        l.valor ? String(l.valor).replace('.', ',') : '', l.origem, l.criado, l.lembrete, l.obs, l.finNome, l.finTel, l.finEmail, l.aniversario].map(cel).join(';');
    });
    var blob = new Blob(['\ufeff' + CAB.join(';') + '\n' + linhas.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a2 = doc.createElement('a');
    a2.href = URL.createObjectURL(blob);
    a2.download = 'leads-' + hojeISO() + '.csv'; // data local (toISOString dava o dia seguinte depois das 21h)
    doc.body.appendChild(a2); a2.click();
    setTimeout(function () { URL.revokeObjectURL(a2.href); a2.remove(); }, 400);
  }
  function barraLote(n) {
    if (!n) return '';
    var ops = ESTAGIOS.map(function (e2) { return '<option value="' + e2[0] + '">' + e2[1] + '</option>'; }).join('');
    return '<div id="fun2-lote"><b>' + n + (n === 1 ? ' selecionado' : ' selecionados') + '</b>' +
      '<label>Mover para <select id="fun2-lote-mover"><option value="">escolha…</option>' + ops + '</select></label>' +
      '<button type="button" data-lote="csv">⬇ Exportar CSV</button>' +
      (loteConfirma
        ? '<span class="fun2-lote-conf">Excluir ' + n + ' lead(s)? <button type="button" data-lote="del-sim">Sim, excluir</button><button type="button" data-lote="del-nao">Não</button></span>'
        : '<button type="button" data-lote="del" class="fun2-lote-del">🗑 Excluir</button>') +
      '<button type="button" data-lote="limpar">✕ Limpar seleção</button></div>';
  }

  function tabela(pg) {
    var board = doc.getElementById('leads-board'), abas = doc.getElementById('fun2-etapas');
    var tb = doc.getElementById('fun2-tabela');
    pg.classList.toggle('fun2-tab', visao === 'tabela');
    if (visao !== 'tabela') { if (tb) tb.remove(); return; }
    if (!board) return;
    if (!tb) {
      tb = doc.createElement('div'); tb.id = 'fun2-tabela';
      board.parentNode.insertBefore(tb, board);
      tb.addEventListener('click', function (ev) {
        var th = ev.target.closest('th[data-ord]');
        if (th) { var c = th.getAttribute('data-ord'); if (tabOrd.col === c) tabOrd.dir = -tabOrd.dir; else tabOrd = { col: c, dir: 1 }; tabela(pg); return; }
        if (ev.target.closest('select,a,button,input,label')) return;
        var tr = ev.target.closest('tr[data-id]'); if (tr) global.openLeadModal('edit', +tr.getAttribute('data-id'));
      });
      tb.addEventListener('change', function (ev) {
        var t = ev.target;
        if (t.id === 'fun2-ck-todos') {
          var L2 = []; try { L2 = global.leadsFiltrados() || []; } catch (e) {}
          selIds = {}; if (t.checked) L2.forEach(function (l) { selIds[l.id] = 1; });
          loteConfirma = false; tabela(pg); return;
        }
        if (t.classList.contains('fun2-ck')) {
          var id = t.getAttribute('data-ck');
          if (t.checked) selIds[id] = 1; else delete selIds[id];
          loteConfirma = false; tabela(pg); return;
        }
        if (t.id === 'fun2-lote-mover' && t.value) {
          var alvo = t.value, ids = Object.keys(selIds);
          ids.forEach(function (id2) { try { global.leadChangeStage(+id2, alvo); } catch (e) {} });
          selIds = {}; loteConfirma = false; global.buildLeads();
        }
      });
      tb.addEventListener('click', function (ev) {
        var b2 = ev.target.closest('[data-lote]'); if (!b2) return;
        var a2 = b2.getAttribute('data-lote');
        var L2 = []; try { L2 = global.leadsFiltrados() || []; } catch (e) {}
        if (a2 === 'limpar') { selIds = {}; loteConfirma = false; tabela(pg); }
        else if (a2 === 'csv') csvLote(selLista(L2));
        else if (a2 === 'del') { loteConfirma = true; tabela(pg); }
        else if (a2 === 'del-nao') { loteConfirma = false; tabela(pg); }
        else if (a2 === 'del-sim') {
          var n = 0; try { n = global.mgbLeadsExcluir(Object.keys(selIds)); } catch (e) {}
          selIds = {}; loteConfirma = false;
          try { global.leadToast(n ? '🗑 ' + n + ' lead(s) excluído(s)' : '⚠ Nada foi excluído'); } catch (e) {}
          global.buildLeads();
        }
      });
    }
    var L = []; try { L = (global.leadsFiltrados() || []).slice(); } catch (e) {}
    L.sort(function (a2, b2) {
      var x = tabChave(a2), y = tabChave(b2);
      return (x < y ? -1 : x > y ? 1 : 0) * tabOrd.dir || String(a2.nome || '').localeCompare(String(b2.nome || ''));
    });
    // tira da seleção quem saiu do filtro (não excluir/mover alguém que não está na tela)
    var naTela = {}; L.forEach(function (l) { naTela[l.id] = 1; });
    Object.keys(selIds).forEach(function (id) { if (!naTela[id]) delete selIds[id]; });
    var nSel = Object.keys(selIds).length;
    var COLS = [['ck', ''], ['nome', 'Cliente'], ['produto', 'Produto'], ['valor', 'Valor/mês'], ['estagio', 'Etapa'], ['retorno', 'Retorno'], ['criado', 'Entrou'], ['', '']];
    var cab = COLS.map(function (c2) {
      if (c2[0] === 'ck') return '<th class="fun2-th-ck"><input type="checkbox" id="fun2-ck-todos" aria-label="Selecionar todos"' + (nSel && nSel === L.length ? ' checked' : '') + '></th>';
      if (!c2[0]) return '<th></th>';
      var on = tabOrd.col === c2[0];
      return '<th data-ord="' + c2[0] + '"' + (on ? ' class="fun2-ord" aria-sort="' + (tabOrd.dir > 0 ? 'ascending' : 'descending') + '"' : '') + '>' + c2[1] + (on ? (tabOrd.dir > 0 ? ' ↑' : ' ↓') : '') + '</th>';
    }).join('');
    var soma = 0;
    var corpo = L.map(function (l) {
      if (l.estagio === 'negociando') soma += Number(l.valor) || 0;
      var venc = false; try { venc = global.leadLembreteVencido(l); } catch (e) {}
      var s = situacaoLead(l, venc);
      var tel = String(l.tel || '').replace(/\D/g, '');
      var ops = ESTAGIOS.map(function (e2) { return '<option value="' + e2[0] + '"' + (l.estagio === e2[0] ? ' selected' : '') + '>' + e2[1] + '</option>'; }).join('');
      return '<tr data-id="' + l.id + '"' + (selIds[l.id] ? ' class="fun2-tr-sel"' : '') + '>' +
        '<td class="fun2-td-ck"><input type="checkbox" class="fun2-ck" data-ck="' + l.id + '"' + (selIds[l.id] ? ' checked' : '') + ' aria-label="Selecionar ' + esc(l.nome) + '"></td>' +
        '<td><b>' + esc(l.nome) + '</b>' + (l.responsavel ? '<span class="fun2-tab-sub">' + esc(l.responsavel) + (l.funcao ? ' · ' + esc(l.funcao) : '') + '</span>' : '') + '</td>' +
        '<td>' + pill(l.produto) + '</td>' +
        '<td class="fun2-tab-num">' + (l.valor ? 'R$ ' + brl(l.valor) : '—') + (l.formaPg === 'permuta' ? ' <small>permuta</small>' : '') + '</td>' +
        '<td><select class="fun2-mover" aria-label="Mover ' + esc(l.nome) + '" onchange="leadChangeStage(' + l.id + ',this.value)">' + ops + '</select></td>' +
        '<td>' + (s ? '<span class="fun2-sit fun2-' + s.tom + '">' + esc(s.txt) + '</span>' : '—') + '</td>' +
        '<td class="fun2-tab-num">' + (l.criado ? l.criado.split('-').reverse().slice(0, 2).join('/') + '/' + l.criado.slice(2, 4) : '—') + '</td>' +
        '<td>' + (tel ? '<a class="fun2-wa" href="https://wa.me/55' + tel + '" target="_blank" rel="noopener">WhatsApp</a>' : '') + '</td></tr>';
    }).join('');
    tb.innerHTML = barraLote(nSel) + '<table><thead><tr>' + cab + '</tr></thead><tbody>' +
      (corpo || '<tr><td colspan="8" class="fun2-tab-vazio">Nenhum lead com esses filtros.</td></tr>') + '</tbody></table>' +
      '<div class="fun2-tab-rodape">' + L.length + (L.length === 1 ? ' lead' : ' leads') + ' · em negociação R$ ' + brl(soma) + '/mês</div>';
  }

  // 27/11 (design/usabilidade): no celular as colunas ficavam cortadas; agora uma aba por etapa e só a coluna escolhida aparece
  var etapaSel = null;
  function abasEtapas(pg) {
    var board = doc.getElementById('leads-board'); if (!board) return;
    var cols = Array.prototype.slice.call(board.querySelectorAll('.lead-col[data-stage]')); if (!cols.length) return;
    var info = cols.map(function (c) {
      var h = c.querySelector('.lead-col-hdr'), n = c.querySelector('.lead-col-count');
      var nome = h ? Array.prototype.filter.call(h.childNodes, function (x) { return x.nodeType === 3; }).map(function (x) { return x.textContent; }).join('').replace(/\s*[✅❌]/g, '').trim() : c.getAttribute('data-stage');
      return { id: c.getAttribute('data-stage'), nome: nome, n: n ? +n.textContent || 0 : 0 };
    });
    if (!etapaSel || !info.some(function (x) { return x.id === etapaSel; })) { var c1 = info.filter(function (x) { return x.n; })[0]; etapaSel = (c1 || info[0]).id; }
    var abas = doc.getElementById('fun2-etapas');
    if (!abas) {
      abas = doc.createElement('div'); abas.id = 'fun2-etapas'; abas.setAttribute('role', 'tablist'); abas.setAttribute('aria-label', 'Etapas do funil');
      board.parentNode.insertBefore(abas, board);
      abas.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-fun2-etapa]'); if (!b) return;
        etapaSel = b.getAttribute('data-fun2-etapa'); abasEtapas(pg);
        try { b.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {}
      });
    }
    abas.innerHTML = info.map(function (x) {
      var on = x.id === etapaSel;
      return '<button type="button" role="tab" aria-selected="' + on + '" class="fun2-etapa' + (on ? ' fun2-on' : '') + '" data-fun2-etapa="' + esc(x.id) + '">' + esc(x.nome) + ' <span>' + x.n + '</span></button>';
    }).join('');
    cols.forEach(function (c) { c.classList.toggle('fun2-col-on', c.getAttribute('data-stage') === etapaSel); });
  }
  // 27/11 (design/usabilidade): "Registrar contato" no topo do lead — o que conversou + quando falar de novo, num clique.
  // Reaproveita o campo #lead-nota e o addLeadNota() do index (o Salvar continua levando a nota junto, usabilidade.js).
  var retornoSel = '';
  function isoMais(d) { var x = new Date(); x.setDate(x.getDate() + d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); }
  function blocoContato(modo) {
    var modal = doc.getElementById('lead-modal'), inp = doc.getElementById('lead-nota');
    if (!modal || !inp) return;
    var box = doc.getElementById('fun2-contato');
    if (!box) {
      box = doc.createElement('div'); box.id = 'fun2-contato';
      box.innerHTML = '<label for="lead-nota" class="fun2-ct-t">Registrar contato</label><div class="fun2-ct-campo"></div>' +
        '<div class="fun2-ct-ret" role="group" aria-label="Falar de novo"><span>Falar de novo:</span>' +
        [['1', 'Amanhã'], ['3', 'Em 3 dias'], ['7', 'Em 1 semana'], ['', 'Sem data']].map(function (o) { return '<button type="button" data-fun2-ret="' + o[0] + '" aria-pressed="false">' + o[1] + '</button>'; }).join('') +
        '</div><div class="fun2-ct-pe"><span class="fun2-ct-msg" role="status"></span><button type="button" class="fun2-btn" data-fun2-reg>Registrar</button></div>';
      var linhaAntiga = inp.parentNode; // linha antiga (campo + "Adicionar") — o campo vem para cá
      box.querySelector('.fun2-ct-campo').appendChild(inp);
      if (linhaAntiga) linhaAntiga.style.display = 'none';
      inp.placeholder = 'O que vocês conversaram?';
      inp.removeAttribute('onkeydown');
      inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); registrar(); } });
      var form = modal.querySelector('.modal > div:nth-child(2)');
      if (form) form.insertBefore(box, form.firstChild);
      box.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-fun2-ret]');
        if (b) { var v = b.getAttribute('data-fun2-ret'); retornoSel = retornoSel === v ? null : v; marcar(); return; }
        if (ev.target.closest('[data-fun2-reg]')) registrar();
      });
    }
    retornoSel = null; marcar(); box.querySelector('.fun2-ct-msg').textContent = '';
    box.style.display = modo === 'edit' ? '' : 'none';
  }
  function marcar() {
    Array.prototype.forEach.call(doc.querySelectorAll('#fun2-contato [data-fun2-ret]'), function (b) { var on = b.getAttribute('data-fun2-ret') === retornoSel; b.classList.toggle('fun2-on', on); b.setAttribute('aria-pressed', String(on)); });
  }
  function registrar() {
    var id = ler('curLeadId', null), L = ler('leads', []) || [], l = L.filter(function (x) { return x.id === id; })[0];
    var inp = doc.getElementById('lead-nota'), msg = doc.querySelector('#fun2-contato .fun2-ct-msg');
    if (!l || !inp) return;
    var texto = inp.value.trim();
    if (!texto && retornoSel == null) { msg.textContent = 'Escreva o que conversou ou escolha quando falar de novo.'; inp.focus(); return; }
    var dRet = retornoSel ? isoMais(+retornoSel) : '';
    if (retornoSel != null) {
      l.lembrete = dRet;
      var campo = doc.getElementById('lead-lembrete');
      if (campo) campo.value = typeof global.leadNormalizaLembreteInput === 'function' ? global.leadNormalizaLembreteInput(dRet) : dRet;
      if (typeof global.leadSyncCalendar === 'function') try { Promise.resolve(global.leadSyncCalendar(l)).then(function () { try { global.buildLeads(); } catch (e) {} }); } catch (e) {}
    }
    var resumo = retornoSel == null ? '' : (dRet ? 'Próximo retorno: ' + dRet.split('-').reverse().slice(0, 2).join('/') : 'Sem data de retorno');
    inp.value = (texto || 'Contato registrado') + (resumo ? ' · ' + resumo : '');
    if (typeof global.addLeadNota === 'function') global.addLeadNota(); else { try { global.scheduleSave(); } catch (e) {} }
    try { global.Function('if(typeof leadFormSnap==="function")_leadSnap=leadFormSnap()')(); } catch (e) {} // não acusar "alteração não salva"
    try { global.buildLeads(); } catch (e) {}
    if (typeof global.mgbAcao === 'function') try { global.mgbAcao('Registrou contato com ' + l.nome); } catch (e) {}
    retornoSel = null; marcar();
    msg.textContent = 'Registrado no histórico' + (resumo ? ' · ' + resumo.toLowerCase() : '') + '.';
  }
  function estilos() {
    if (doc.getElementById('fun2-css')) return;
    var s = doc.createElement('style');
    s.id = 'fun2-css';
    s.textContent =
      '#page-leads.fun2{font-family:"DM Sans",system-ui,sans-serif;color:#241A38}' +
      '#page-leads.fun2 #leads-filtros,#page-leads.fun2 #leads-filtros+div{display:none!important}' +
      '#page-leads.fun2.fun2-filtros-abertos #leads-filtros{display:flex!important;padding:4px 28px 10px!important}' +
      '#page-leads.fun2.fun2-filtros-abertos #leads-filtros+div{display:block!important;padding:0 28px 6px!important}' +
      '.fun2-btn,.fun2-btn2{min-height:44px;padding:0 16px;border-radius:10px;font:700 14px "DM Sans",system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;white-space:nowrap;box-sizing:border-box}' +
      '.fun2-btn{border:0;background:#4E38B2;color:#fff}.fun2-btn:hover{background:#2A1760}.fun2-btn2{border:1px solid #CFC7E6;background:#fff;color:#2A1760;font-weight:600}.fun2-btn2:hover{background:#ECE8FA}' +
      '#fun2-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 28px 4px}' +
      '#fun2-busca-wrap{padding:10px 28px 0}' +
      '#fun2-busca{width:100%;max-width:520px;min-height:44px;padding:0 18px;border:1px solid #CFC7E6;border-radius:999px;background:#fff;color:#241A38;font:500 14.5px "DM Sans",system-ui,sans-serif;box-sizing:border-box}' +
      '#fun2-busca:focus{outline:2px solid #4E38B2;outline-offset:1px}' +
      '#fun2-busca::placeholder{color:#8A8499}' +
      '.fun2-chip{min-height:40px;padding:0 14px;border:1px solid #CFC7E6;border-radius:999px;background:#fff;color:#3A3446;font:600 14px "DM Sans",system-ui,sans-serif;cursor:pointer}' +
      '.fun2-chip.fun2-on{background:#4E38B2;border-color:#4E38B2;color:#fff}.fun2-mais{border-style:dashed}' +
      '.fun2-resumo{margin-left:auto;font-size:14px;color:#5D5868}' +
      '.fun2-visao{display:inline-flex;gap:0;border-radius:999px;overflow:hidden;border:1px solid #CFC7E6}.fun2-visao .fun2-chip{border:0;border-radius:0;min-height:38px}' +
      '#fun2-faviso{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:8px 28px 0;padding:10px 16px;background:#FFF7E0;border:1px solid #F0D98C;border-radius:12px;font:500 13.5px "DM Sans",system-ui,sans-serif;color:#6B5A1E}' +
      '#fun2-faviso b{color:#4A3D0E}' +
      '#fun2-faviso button{margin-left:auto;min-height:34px;padding:0 14px;border:1px solid #E0C75C;border-radius:999px;background:#fff;color:#6B5A1E;font:700 13px "DM Sans",system-ui,sans-serif;cursor:pointer}' +
      '#fun2-faviso button:hover{background:#FBEEBF}' +
      '@media (max-width:760px){#fun2-faviso{margin:8px 16px 0}#fun2-faviso button{margin-left:0}}' +
      '#fun2-tabela{margin:12px 28px;overflow-x:auto;background:#fff;border:1px solid #E4DFF0;border-radius:14px}' +
      '#fun2-tabela table{width:100%;border-collapse:collapse;font:500 13.5px "DM Sans",system-ui,sans-serif;color:#241A38;min-width:780px}' +
      '#fun2-tabela th{text-align:left;font:700 11px "DM Sans",system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#8A8499;padding:12px 14px;border-bottom:1px solid #E4DFF0;cursor:pointer;white-space:nowrap;user-select:none}' +
      '#fun2-tabela th.fun2-ord{color:#2A1760}' +
      '#fun2-tabela td{padding:10px 14px;border-bottom:1px solid #F3F0FA;vertical-align:middle}' +
      '#fun2-tabela tbody tr{cursor:pointer}#fun2-tabela tbody tr:hover{background:#F8F6FD}#fun2-tabela tbody tr:last-child td{border-bottom:0}' +
      '.fun2-tab-sub{display:block;font-size:12px;color:#6B6380;font-weight:400}' +
      '.fun2-tab-num{font-variant-numeric:tabular-nums;white-space:nowrap}.fun2-tab-num small{color:#6B6380}' +
      '.fun2-tab-vazio{text-align:center;color:#6B6380;padding:26px 14px!important}' +
      '.fun2-tab-rodape{padding:10px 14px;font-size:12.5px;color:#5D5868;border-top:1px solid #E4DFF0}' +
      '.fun2-th-ck,.fun2-td-ck{width:34px;padding-right:0!important}' +
      '#fun2-tabela input[type=checkbox]{width:17px;height:17px;accent-color:#4E38B2;cursor:pointer}' +
      '.fun2-tr-sel{background:#F3EFFC}' +
      '#fun2-lote{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:10px 14px;background:#2A1760;color:#fff;font:500 13.5px "DM Sans",system-ui,sans-serif;border-radius:14px 14px 0 0}' +
      '#fun2-lote label{display:flex;align-items:center;gap:8px;font-weight:500}' +
      '#fun2-lote select{min-height:34px;border:0;border-radius:8px;padding:0 8px;font:600 13px "DM Sans",system-ui,sans-serif;color:#241A38}' +
      '#fun2-lote button{min-height:34px;padding:0 13px;border:1px solid rgba(255,255,255,.35);border-radius:999px;background:transparent;color:#fff;font:600 13px "DM Sans",system-ui,sans-serif;cursor:pointer}' +
      '#fun2-lote button:hover{background:rgba(255,255,255,.12)}' +
      '#fun2-lote .fun2-lote-del{border-color:#F59A8C;color:#FFD9D2}' +
      '.fun2-lote-conf{display:inline-flex;align-items:center;gap:8px;background:#B42318;border-radius:999px;padding:4px 6px 4px 14px;font-weight:600}' +
      '.fun2-lote-conf button{border-color:rgba(255,255,255,.5)}' +
      '#page-leads.fun2.fun2-tab .leads-board,#page-leads.fun2.fun2-tab #fun2-etapas{display:none!important}' +
      '@media (max-width:760px){#fun2-tabela{margin:12px 16px}}' +
      '#page-leads.fun2 #leads-hoje{margin:12px 28px!important}' +
      '.fun2-retornos{background:#FDECEA;border-radius:14px;padding:12px 16px;display:flex;flex-direction:column;gap:8px}' +
      '.fun2-ret-cab{display:flex;flex-wrap:wrap;align-items:center;gap:12px}.fun2-ret-cab b{flex:1 1 300px;color:#7A1A12;font-size:16px}' +
      '.fun2-retornos ul{list-style:none;margin:0;padding:0;background:#fff;border-radius:12px}' +
      '.fun2-retornos li{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:10px 14px;border-top:1px solid #F6E3E1}.fun2-retornos li:first-child{border-top:0}' +
      '.fun2-ret-nome{flex:1 1 220px;font-weight:600;font-size:15px}.fun2-ret-data{font-size:13.5px;color:#B42318;min-width:130px}.fun2-retornos li .fun2-btn2{min-height:36px}' +
      '#page-leads.fun2 .leads-board{padding:8px 28px 28px!important;gap:10px!important;display:flex!important;overflow-x:auto!important;max-width:100%;box-sizing:border-box;position:relative}' +
      '#page-leads.fun2{min-width:0;max-width:100%;overflow-x:hidden}' +
      '#page-leads.fun2 .lead-col{flex:1 1 0!important;min-width:190px!important;background:#EFEBF7!important;border:0!important;border-radius:14px!important;padding:12px!important}' +
      '#page-leads.fun2 .lead-col.drag-over{outline:2px dashed #4E38B2;outline-offset:-2px}' +
      '#page-leads.fun2 .lead-col-hdr{font-size:15px!important;font-weight:700!important;padding:0 2px 10px!important;color:#241A38!important}' +
      '#page-leads.fun2 .lead-col-count{margin-left:auto;font-size:13px!important;color:#5D5868!important;background:none!important;font-weight:600}' +
      '#page-leads.fun2 .lead-col>div[title]{font-size:13px!important;color:#5D5868!important;margin:-4px 2px 10px!important;font-weight:600!important}' +
      '.fun2-card{background:#fff!important;border:1px solid #E4DFF0!important;border-radius:12px!important;padding:12px!important;margin-bottom:8px!important;display:flex;flex-direction:column;gap:6px;box-shadow:none!important}' +
      '.fun2-card:hover{border-color:#CFC7E6!important}.fun2-card:focus-visible{outline:3px solid #6C55DB;outline-offset:2px}' +
      '.fun2-card.overdue{box-shadow:none!important}' +
      '.fun2-nome{font-size:14.5px;line-height:1.25}.fun2-resp{font-size:13px;color:#5D5868}' +
      '.fun2-linha{display:flex;justify-content:space-between;align-items:center;gap:6px}.fun2-valor{font:13px "DM Mono",ui-monospace,monospace;white-space:nowrap}' +
      '.fun2-pill{display:inline-block;font-size:13px;font-weight:700;padding:3px 9px;border-radius:999px;white-space:nowrap}' +
      '.fun2-sit{font-size:13px;font-weight:600;color:#5D5868}' +
      '.fun2-sit.fun2-erro,.fun2-sit.fun2-atencao,.fun2-sit.fun2-ok{align-self:flex-start;display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;line-height:16px}' +
      '.fun2-sit svg{width:14px;height:14px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}' +
      '.fun2-sit.fun2-erro{color:#B42318;background:#FDECEA}.fun2-sit.fun2-atencao{color:#8A4B08;background:#FDF2E3}.fun2-sit.fun2-ok{color:#15803D;background:#E8F6EE}' +
      '.fun2-av{font-size:13px;color:#5D5868}.fun2-av.fun2-ok{color:#15803D;font-weight:600}.fun2-av.fun2-erro{color:#B42318;font-weight:600}' +
      '.fun2-acoes{display:flex;gap:6px;align-items:center;margin-top:2px}' +
      '.fun2-mover{flex:1;min-width:0;height:32px!important;min-height:32px!important;padding:0 6px!important;font-size:13px!important;border:1px solid #E4DFF0!important;border-radius:8px!important;color:#5D5868!important;background:#fff!important}' +
      '.fun2-wa{font-size:13px;font-weight:600;color:#15803D;text-decoration:none;padding:6px 8px;border-radius:8px}.fun2-wa:hover{background:#E8F6EE}' +
      '.fun2-prox{display:block;width:100%;margin-top:8px;min-height:34px;border:0;border-radius:8px;background:#4E38B2;color:#fff;font:700 13px "DM Sans",system-ui,sans-serif;cursor:pointer}' +
      '.fun2-prox2{background:#fff;color:#4E38B2;border:1px solid #CFC7E6}.fun2-prox:focus-visible{outline:2px solid #2A1760;outline-offset:2px}' +
      '.fun2-oculto{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}' +
      // 27/11 (usabilidade): o seletor de etapa ficava invisível até passar o mouse; agora fica sempre à vista

      '#fun2-etapas{display:none}' +
      '#fun2-contato{background:#F6F4FA;border:1px solid #E4DFF0;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px;margin-bottom:4px}' +
      '.fun2-ct-t{font:700 15px "DM Sans",system-ui,sans-serif;color:#241A38}.fun2-ct-campo input{width:100%;min-height:44px;box-sizing:border-box;font-size:15px!important}' +
      '.fun2-ct-ret{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.fun2-ct-ret span{font-size:13.5px;color:#5D5868;margin-right:2px}' +
      '.fun2-ct-ret button{min-height:36px;padding:0 12px;border:1px solid #CFC7E6;border-radius:999px;background:#fff;color:#3A3446;font:600 13.5px "DM Sans",system-ui,sans-serif;cursor:pointer}' +
      '.fun2-ct-ret button.fun2-on{background:#4E38B2;border-color:#4E38B2;color:#fff}' +
      '.fun2-ct-pe{display:flex;align-items:center;gap:10px;justify-content:flex-end}.fun2-ct-msg{flex:1;font-size:13.5px;color:#15803D}' +
      '@media (max-width:760px){#fun2-etapas{display:flex;gap:8px;overflow-x:auto;padding:6px 16px 4px;scrollbar-width:none;-webkit-overflow-scrolling:touch}#fun2-etapas::-webkit-scrollbar{display:none}' +
      '.fun2-etapa{flex:none;min-height:44px;padding:0 14px;border:1px solid #CFC7E6;border-radius:12px;background:#fff;color:#3A3446;font:600 14px "DM Sans",system-ui,sans-serif;cursor:pointer;white-space:nowrap}' +
      '.fun2-etapa span{display:inline-block;min-width:22px;margin-left:4px;padding:1px 6px;border-radius:999px;background:#EFEBF7;color:#2A1760;font-size:13px}' +
      '.fun2-etapa.fun2-on{background:#4E38B2;border-color:#4E38B2;color:#fff}.fun2-etapa.fun2-on span{background:rgba(255,255,255,.2);color:#fff}' +
      '#page-leads.fun2 .leads-board{display:block!important;overflow:visible!important}#page-leads.fun2 .lead-col{display:none!important;min-width:0!important}#page-leads.fun2 .lead-col.fun2-col-on{display:block!important}}' +
      '@media (max-width:760px){#fun2-barra,#page-leads.fun2 #leads-hoje{padding-left:16px;padding-right:16px;margin-left:0!important;margin-right:0!important}#page-leads.fun2 .leads-board{padding:8px 16px 24px!important}.fun2-resumo{margin-left:0;width:100%}}';
    doc.head.appendChild(s);
  }

  function ligar() {
    estilos();
    if (typeof global.leadCardHtml === 'function' && !global.leadCardHtml.__v2) { cartao.__v2 = true; global.leadCardHtml = cartao; }
    var b = global.buildLeads;
    if (typeof b === 'function' && !b.__v2) {
      var nb = function () { var r = b.apply(this, arguments); try { decorar(); } catch (e) { console.error('funil:', e); } return r; };
      nb.__v2 = true; global.buildLeads = nb;
    }
    var abre = global.openLeadModal;
    if (typeof abre === 'function' && !abre.__v2) {
      var na = function (modo) { var r = abre.apply(this, arguments); try { blocoContato(modo); } catch (e) { console.error('funil contato:', e); } return r; };
      na.__v2 = true; global.openLeadModal = na;
    }
    doc.addEventListener('keydown', function (ev) { var t = ev.target; if (ev.key === 'Enter' && t && t.classList && t.classList.contains('fun2-card')) t.click(); });
  }

  global.MGBFunil = regras;
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ligar); else ligar();
})(typeof window !== 'undefined' ? window : globalThis);
