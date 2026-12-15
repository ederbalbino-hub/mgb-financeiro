/* Hub MGB — Redes sociais (Instagram e Facebook da MGB, via Metricool), desenho aprovado em 15/12/2026.
 *
 * Página nova "page-redes" (menu Comercial › Redes sociais, só o admin). Quatro abas:
 *   Números        números do mês, "o que os números dizem" (IA) e melhores publicações
 *   Criar conteúdo 3 ideias com legenda e hashtags (IA), datas do mês, agendar a partir da ideia
 *   Calendário     publicado / agendado / rascunho do mês; painel para agendar, ver e excluir
 *   Conexão        se o Metricool está ligado e como ligar
 * Tudo passa pela API do hub (/api/redes, bot/lib/pontes/redes.js); nada de token no navegador.
 */
(function (global) {
  'use strict';
  var doc = global.document;
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { return v == null ? '—' : Number(v).toLocaleString('pt-BR'); }
  function seguro(u) { return /^https:\/\//.test(String(u || '')) ? String(u) : ''; }

  // ── Regras puras (testadas em bot/test/redes-tela.test.js) ───────────────
  function datasDoMes(ano, mes) { // mes 0-11
    var d = [], add = function (dia, nome) { d.push({ dia: dia, nome: nome }); };
    var fixas = { 0: [[1, 'Ano-novo']], 2: [[8, 'Dia da Mulher'], [15, 'Dia do Consumidor']], 3: [[21, 'Tiradentes']], 4: [[1, 'Dia do Trabalho']],
      5: [[12, 'Dia dos Namorados']], 8: [[7, 'Independência']], 9: [[12, 'Dia das Crianças'], [15, 'Dia do Professor']], 10: [[15, 'Proclamação da República']],
      11: [[10, 'Aniversário de Londrina'], [25, 'Natal'], [31, 'Fim de ano']] };
    (fixas[mes] || []).forEach(function (x) { add(x[0], x[1]); });
    function nDomingo(n) { var p = new Date(ano, mes, 1), dom = 1 + ((7 - p.getDay()) % 7); return dom + 7 * (n - 1); }
    if (mes === 4) add(nDomingo(2), 'Dia das Mães');
    if (mes === 7) add(nDomingo(2), 'Dia dos Pais');
    if (mes === 10) { var u = new Date(ano, 11, 0).getDate(), dt = new Date(ano, 10, u); var bf = u - ((dt.getDay() + 2) % 7); add(bf, 'Black Friday'); }
    return d.sort(function (a, b) { return a.dia - b.dia; });
  }
  function gradeDoMes(ano, mes) { // semanas começando na segunda
    var off = (new Date(ano, mes, 1).getDay() + 6) % 7, dias = new Date(ano, mes + 1, 0).getDate(), cel = [];
    for (var i = 0; i < off; i++) cel.push(null);
    for (var d = 1; d <= dias; d++) cel.push(d);
    while (cel.length % 7) cel.push(null);
    return cel;
  }
  function diaDoPost(p) { var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(p.data || '')); return m ? { ano: +m[1], mes: +m[2] - 1, dia: +m[3], hora: m[4] + ':' + m[5] } : null; }
  var regras = { datasDoMes: datasDoMes, gradeDoMes: gradeDoMes, diaDoPost: diaDoPost };
  if (typeof module !== 'undefined' && module.exports) module.exports = regras;
  if (!doc) return;

  // ── Estado ───────────────────────────────────────────────────────────────
  var API = 'https://mgb-financeiro.vercel.app/api/redes';
  var aba = 'numeros', ref = new Date(), status = null, nums = {}, resumos = {}, agenda = {}, ideias = [], ultimoPedido = null, painel = null, carregando = {};
  function chave() { return ref.getFullYear() + '-' + String(ref.getMonth() + 1).padStart(2, '0'); }
  function chamar(acao, q, corpo) {
    var u = API + '?acao=' + acao + (q || '');
    return global.fetch(u, corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {})
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || ('Erro ' + r.status)); e.conectar = !!j.conectar; throw e; } return j; }); });
  }
  function pill(t, tom) { return '<span class="red2-pill red2-' + tom + '">' + esc(t) + '</span>'; }
  function rede(r) { return r === 'facebook' ? pill('Facebook', 'fb') : pill('Instagram', 'ig'); }

  function pagina() {
    var pg = doc.getElementById('page-redes');
    if (!pg) {
      pg = doc.createElement('div'); pg.id = 'page-redes'; pg.className = 'red2'; pg.style.display = 'none';
      (doc.querySelector('main.main') || doc.querySelector('main')).appendChild(pg);
      pg.addEventListener('click', clique); pg.addEventListener('change', mudou);
    }
    return pg;
  }
  function desenhar() {
    var pg = pagina(), m = MESES[ref.getMonth()];
    var titulo = { numeros: 'Números de ' + m, criar: 'Criar conteúdo', calendario: 'Calendário de ' + m, conexao: 'Conexão' }[aba];
    var mesNav = aba === 'numeros' || aba === 'calendario';
    pg.innerHTML =
      '<header class="red2-cab"><div class="red2-tit">' +
        (mesNav ? '<button type="button" class="red2-icone" data-red2="mes:-1" aria-label="Mês anterior">‹</button>' : '') +
        '<div><span class="red2-sub">Redes sociais · MGB Mídia</span><h2>' + esc(titulo) + '</h2></div>' +
        (mesNav ? '<button type="button" class="red2-icone" data-red2="mes:1" aria-label="Próximo mês">›</button>' : '') + '</div>' +
        '<div class="red2-acoes">' + (aba === 'numeros' ? '<button type="button" class="red2-btn2" data-red2="atualizar">Atualizar</button>' : '') +
        (aba !== 'conexao' ? '<button type="button" class="red2-btn" data-red2="novo">Criar post</button>' : '') + '</div></header>' +
      '<nav class="red2-abas" aria-label="Seções">' + [['numeros', 'Números'], ['criar', 'Criar conteúdo'], ['calendario', 'Calendário'], ['conexao', 'Conexão']].map(function (a) {
        return '<button type="button" class="red2-aba' + (aba === a[0] ? ' red2-on' : '') + '" aria-pressed="' + (aba === a[0]) + '" data-red2="aba:' + a[0] + '">' + a[1] + '</button>'; }).join('') + '</nav>' +
      '<div id="red2-corpo">' + ({ numeros: telaNumeros, criar: telaCriar, calendario: telaCalendario, conexao: telaConexao }[aba])() + '</div>';
    if (painel) desenharPainel();
  }
  function aviso(txt, tom) { return '<div class="red2-aviso red2-' + (tom || 'atencao') + '">' + txt + '</div>'; }
  function semConexao() {
    return '<section class="red2-bloco red2-vazio"><b>O Metricool da MGB ainda não está ligado ao hub.</b><span>Quando estiver, os números, o calendário e o agendamento aparecem aqui. Criar ideias com a IA já funciona.</span>' +
      '<div><button type="button" class="red2-btn2" data-red2="aba:conexao">Ver como conectar</button></div></section>';
  }

  // ── Números ──
  function telaNumeros() {
    var k = chave(), n = nums[k];
    if (n === undefined) { carregarNumeros(); return '<p class="red2-sub">Carregando os números de ' + MESES[ref.getMonth()] + '…</p>'; }
    if (n && n.semConexao) return semConexao();
    if (n && n.erro) return aviso('Não consegui ler os números: ' + esc(n.erro), 'erro');
    var r = resumos[k];
    var cards = [['Novos seguidores', n.instagram.novosSeguidores == null ? '—' : (n.instagram.novosSeguidores >= 0 ? '+' : '') + num(n.instagram.novosSeguidores), 'no mês', 'instagram'],
      ['Seguidores da página', num(n.facebook.seguidores), 'fim do período', 'facebook'],
      ['Alcance somado', num(n.alcance), 'pessoas alcançadas pelas publicações', ''],
      ['Engajamento', n.engajamento == null ? '—' : String(n.engajamento).replace('.', ',') + '%', num(n.interacoes) + ' interações', '']];
    return '<div class="red2-nums">' + cards.map(function (c) { return '<div class="red2-num"><div><span>' + c[0] + '</span>' + (c[3] ? rede(c[3]) : '') + '</div><b>' + c[1] + '</b><small>' + esc(c[2]) + '</small></div>'; }).join('') + '</div>' +
      '<section class="red2-bloco red2-escuro"><div class="red2-bloco-cab"><b>O que os números dizem</b>' + (r ? '' : '<button type="button" class="red2-btn2" data-red2="resumo">Explicar com a IA</button>') + '</div>' +
        (r === 'carregando' ? '<p>Lendo os números…</p>' : r && r.erro ? '<p>' + esc(r.erro) + '</p>' : r ? '<ul>' + r.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '<p>Toque em "Explicar com a IA" para um resumo em linguagem simples.</p>') + '</section>' +
      '<section class="red2-bloco"><div class="red2-bloco-cab"><h3>Melhores publicações do mês</h3><span class="red2-sub">feed, reels e stories</span></div>' +
        (n.melhores.length ? '<div class="red2-posts">' + n.melhores.map(function (p) {
          var img = seguro(p.imagem), link = seguro(p.link);
          return '<div class="red2-post">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '<div class="red2-semimg">sem imagem</div>') +
            '<div><div class="red2-linha">' + rede(p.rede) + '<span class="red2-sub">' + esc(p.formato) + '</span></div>' +
            '<span>' + num(p.alcance) + ' alcance · ' + num(p.curtidas) + ' curtidas' + (p.salvos ? ' · ' + num(p.salvos) + ' salvos' : '') + '</span>' +
            (link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener">Abrir</a>' : '') + '</div></div>';
        }).join('') + '</div>' : '<p class="red2-sub">Nenhuma publicação no período.</p>') + '</section>' +
      '<section class="red2-bloco red2-tres"><div><b>Publicado no mês</b><span>Instagram: ' + n.instagram.posts + ' posts, ' + n.instagram.reels + ' reels, ' + n.instagram.stories + ' stories<br>Facebook: ' + n.facebook.posts + ' posts</span></div>' +
        '<div><b>Agendado</b><span>' + (agenda[chave()] && agenda[chave()].posts ? agenda[chave()].posts.filter(function (p) { return p.situacao === 'agendado'; }).length + ' publicações' : 'veja no Calendário') + '</span></div>' +
        '<div><b>Fonte</b><span>Metricool, lido ' + new Date(n.atualizadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + '</span></div></section>' +
      (n.avisos && n.avisos.length ? aviso('Alguns números não vieram: ' + esc(n.avisos.join(' · '))) : '');
  }
  function carregarNumeros(forcar) {
    var k = chave();
    if (carregando['n' + k] && !forcar) return;
    carregando['n' + k] = true;
    chamar('numeros', '&mes=' + k).then(function (j) { nums[k] = j; }, function (e) { nums[k] = e.conectar ? { semConexao: true } : { erro: e.message }; })
      .then(function () { carregando['n' + k] = false; if (aba === 'numeros') desenhar(); });
  }

  // ── Criar conteúdo ──
  var PRODUTOS = ['Tela Vertical', 'Rádio Interna', 'TV Interna', 'Vaapty', 'Rádio Moinho', 'Tarobá', 'Estúdio (spots e locução)', 'MGB Mídia (institucional)'];
  var OBJETIVOS = ['Atrair anunciantes', 'Atrair condomínios para a rede', 'Mostrar resultados e bastidores', 'Datas comemorativas', 'Fortalecer a marca MGB'];
  function sel(id, rot, ops, val) { return '<label class="red2-campo">' + rot + '<select id="' + id + '">' + ops.map(function (o) { return '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select></label>'; }
  function telaCriar() {
    var p = ultimoPedido || {}, datas = datasDoMes(ref.getFullYear(), ref.getMonth());
    return '<section class="red2-bloco"><h3>Sobre o que vamos falar?</h3><div class="red2-form4">' +
      sel('red2-prod', 'Produto', PRODUTOS, p.produto) + sel('red2-obj', 'Objetivo', OBJETIVOS, p.objetivo) +
      sel('red2-fmt', 'Formato', ['Qualquer um', 'Post', 'Carrossel', 'Reels', 'Story'], p.formato) + sel('red2-rede', 'Rede', ['Instagram e Facebook', 'Instagram', 'Facebook'], p.rede) + '</div>' +
      '<label class="red2-campo">Algum detalhe? (opcional)<textarea id="red2-det" placeholder="Ex.: lançamos 3 prédios novos; promoção de fim de ano para anunciantes.">' + esc(p.detalhe || '') + '</textarea></label>' +
      '<div class="red2-linha"><button type="button" class="red2-btn" data-red2="gerar"' + (carregando.ideias ? ' disabled' : '') + '>' + (carregando.ideias ? 'Gerando…' : 'Gerar 3 ideias') + '</button><span class="red2-sub">A IA usa os produtos da MGB e as datas do mês. Revise sempre antes de publicar.</span></div></section>' +
      (carregando.erroIdeias ? aviso(esc(carregando.erroIdeias), 'erro') : '') +
      (ideias.length ? '<div class="red2-ideias">' + ideias.map(function (d, i) {
        return '<article class="red2-bloco red2-ideia"><div class="red2-linha">' + pill(d.produto, 'acao') + pill(d.formato, 'neutro') + (d.rede.indexOf('facebook') >= 0 && d.rede.indexOf('instagram') < 0 ? rede('facebook') : rede('instagram')) + '</div>' +
          '<b>' + esc(d.titulo) + '</b><span class="red2-sub">' + esc(d.descricao) + '</span>' +
          '<label class="red2-oculto" for="red2-leg-' + i + '">Legenda da ideia ' + (i + 1) + '</label><textarea id="red2-leg-' + i + '" class="red2-leg" data-red2-leg="' + i + '">' + esc(d.legenda + (d.hashtags.length ? '\n\n' + d.hashtags.join(' ') : '')) + '</textarea>' +
          '<span class="red2-sub">Imagem sugerida: ' + esc(d.imagem) + '</span>' +
          '<div class="red2-linha"><button type="button" class="red2-btn red2-peq" data-red2="agendar-ideia:' + i + '">Agendar</button><button type="button" class="red2-btn2 red2-peq" data-red2="copiar:' + i + '">Copiar legenda</button><button type="button" class="red2-btn2 red2-peq" data-red2="outra:' + i + '">Outra versão</button></div></article>';
      }).join('') + '</div>' : '') +
      (datas.length ? '<section class="red2-bloco red2-linha"><b>Datas de ' + MESES[ref.getMonth()] + ' para aproveitar:</b>' + datas.map(function (x) { return pill(x.nome + ' · ' + String(x.dia).padStart(2, '0') + '/' + String(ref.getMonth() + 1).padStart(2, '0'), 'acao'); }).join('') + '</section>' : '');
  }
  function pedidoAtual() {
    var v = function (id) { return (doc.getElementById(id) || {}).value || ''; };
    var datas = datasDoMes(ref.getFullYear(), ref.getMonth()).map(function (x) { return x.nome + ' (' + x.dia + '/' + (ref.getMonth() + 1) + ')'; }).join(', ');
    return { produto: v('red2-prod'), objetivo: v('red2-obj'), formato: v('red2-fmt') === 'Qualquer um' ? '' : v('red2-fmt'), rede: v('red2-rede'), detalhe: v('red2-det').slice(0, 800), datas: datas };
  }
  function gerar(indice) {
    var p = indice == null ? pedidoAtual() : ultimoPedido;
    if (!p) return;
    ultimoPedido = p; carregando.ideias = true; carregando.erroIdeias = ''; desenhar();
    chamar('ideias', '', p).then(function (j) {
      var novas = (j.ideias || []).filter(function (d) { return d && d.titulo; });
      if (indice == null) ideias = novas; else if (novas[0]) ideias[indice] = novas[0];
    }, function (e) { carregando.erroIdeias = 'Não consegui gerar as ideias: ' + e.message; })
      .then(function () { carregando.ideias = false; if (aba === 'criar') desenhar(); });
  }

  // ── Calendário ──
  function telaCalendario() {
    var k = chave(), a = agenda[k];
    if (a === undefined) { carregarAgenda(); return '<p class="red2-sub">Carregando o calendário…</p>'; }
    if (a && a.semConexao) return semConexao();
    if (a && a.erro) return aviso('Não consegui ler o calendário: ' + esc(a.erro), 'erro');
    var porDia = {};
    a.posts.forEach(function (p) { var d = diaDoPost(p); if (d && d.ano === ref.getFullYear() && d.mes === ref.getMonth()) (porDia[d.dia] = porDia[d.dia] || []).push(p); });
    var hoje = new Date(), ehMes = hoje.getFullYear() === ref.getFullYear() && hoje.getMonth() === ref.getMonth();
    return '<div class="red2-linha">' + pill('Publicado', 'ok') + pill('Agendado', 'acao') + pill('Rascunho', 'atencao') + pill('Erro', 'erro') + '</div>' +
      '<section class="red2-bloco red2-sem-pad red2-rolar"><div class="red2-cal"><div class="red2-cal-sem">' + ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div>' +
      '<div class="red2-cal-dias">' + gradeDoMes(ref.getFullYear(), ref.getMonth()).map(function (d) {
        if (!d) return '<div class="red2-dia red2-fora"></div>';
        return '<div class="red2-dia' + (ehMes && d === hoje.getDate() ? ' red2-hoje' : '') + '"><span>' + d + '</span>' + (porDia[d] || []).map(function (p) {
          var tom = { publicado: 'ok', agendado: 'acao', rascunho: 'atencao', erro: 'erro' }[p.situacao] || 'acao';
          return '<button type="button" class="red2-ev red2-' + tom + '" data-red2="ver:' + esc(p.id) + '" title="' + esc(p.texto.slice(0, 80)) + '">' + esc((diaDoPost(p) || {}).hora || '') + ' ' + esc(p.texto.slice(0, 40) || p.formato) + '</button>';
        }).join('') + '</div>';
      }).join('') + '</div></div></section>';
  }
  function carregarAgenda(forcar) {
    var k = chave();
    if (carregando['a' + k] && !forcar) return;
    carregando['a' + k] = true;
    chamar('agenda', '&mes=' + k).then(function (j) { agenda[k] = j; }, function (e) { agenda[k] = e.conectar ? { semConexao: true } : { erro: e.message }; })
      .then(function () { carregando['a' + k] = false; if (aba === 'calendario' || aba === 'numeros') desenhar(); });
  }

  // ── Conexão ──
  function telaConexao() {
    if (status === null) { status = 'carregando'; chamar('status').then(function (j) { status = j; }, function (e) { status = { erro: e.message }; }).then(function () { if (aba === 'conexao') desenhar(); }); }
    if (status === 'carregando') return '<p class="red2-sub">Verificando a conexão…</p>';
    var s = status || {};
    return '<section class="red2-bloco"><h3>Contas da MGB</h3>' +
      (s.conectado ? '<div class="red2-conta">' + rede('instagram') + '<b>' + esc(s.instagram || 'Instagram') + '</b>' + pill('Conectado', 'ok') + '</div>' +
          '<div class="red2-conta">' + rede('facebook') + '<b>' + esc(s.facebook || 'Página do Facebook') + '</b>' + pill('Conectado', 'ok') + '</div>' +
          (s.marca ? '<p class="red2-sub">Marca no Metricool: ' + esc(s.marca) + '</p>' : '')
        : '<p>' + (s.erro ? esc(s.erro) : 'O Metricool ainda não está ligado ao hub.') + '</p>') +
      '<p class="red2-sub">IA para criar conteúdo: ' + (s.ia ? 'ligada' : 'falta a chave da Anthropic no servidor') + '</p></section>' +
      '<section class="red2-bloco"><h3>Como conectar (uma vez só)</h3><ol class="red2-passos">' +
        '<li>Criar a conta da MGB no Metricool num plano com acesso à API (Advanced ou Custom), com o e-mail comercial@.</li>' +
        '<li>No Metricool, conectar o Instagram e a página do Facebook da MGB.</li>' +
        '<li>Em Configurações da conta › API, copiar o token. O userId e o blogId aparecem no endereço do navegador ao abrir a marca.</li>' +
        '<li>Colar os três na Vercel (projeto mgb-financeiro → Settings → Environment Variables) e fazer o Redeploy. Nunca mandar por mensagem. Pronto: números, calendário e agendamento aparecem aqui.</li></ol></section>' +
      aviso('<b>Só o Eder vê</b> Redes sociais. A Karen não tem acesso a esta área.', 'neutro');
  }

  // ── Painel: novo post / ver post ──
  function desenharPainel() {
    var p = doc.getElementById('red2-painel');
    if (!p) { p = doc.createElement('aside'); p.id = 'red2-painel'; p.className = 'red2'; p.setAttribute('aria-label', 'Publicação'); doc.body.appendChild(p); p.addEventListener('click', clique); p.addEventListener('change', mudou); }
    if (painel.tipo === 'ver') {
      var x = painel.post, d = diaDoPost(x) || {};
      p.innerHTML = '<div class="red2-p-cab"><div><span class="red2-sub">' + esc(x.situacao) + (d.dia ? ' · ' + String(d.dia).padStart(2, '0') + '/' + String(d.mes + 1).padStart(2, '0') + ' às ' + d.hora : '') + '</span><h3>' + esc(x.formato) + '</h3></div><button type="button" class="red2-icone" data-red2="fechar" aria-label="Fechar">×</button></div>' +
        '<div class="red2-linha">' + x.redes.map(rede).join('') + '</div>' +
        (x.imagens.length && seguro(x.imagens[0]) ? '<img class="red2-p-img" src="' + esc(seguro(x.imagens[0])) + '" alt="">' : '') +
        '<p class="red2-p-txt">' + esc(x.texto) + '</p>' + (seguro(x.link) ? '<a href="' + esc(seguro(x.link)) + '" target="_blank" rel="noopener">Ver publicado</a>' : '') +
        (x.situacao !== 'publicado' ? (painel.confirmar ? '<div class="red2-aviso red2-erro">Excluir esta publicação do Metricool?<div class="red2-linha"><button type="button" class="red2-btn red2-perigo" data-red2="excluir-sim">Excluir</button><button type="button" class="red2-btn2" data-red2="excluir-nao">Cancelar</button></div></div>'
          : '<button type="button" class="red2-btn2 red2-perigo2" data-red2="excluir">Excluir</button>') : '') +
        '<p class="red2-sub" role="status">' + esc(painel.msg || '') + '</p>';
      return;
    }
    var f = painel.form, amanha = new Date(Date.now() + 86400000);
    p.innerHTML = '<div class="red2-p-cab"><div><span class="red2-sub">Nova publicação</span><h3>Agendar post</h3></div><button type="button" class="red2-icone" data-red2="fechar" aria-label="Fechar">×</button></div>' +
      '<fieldset class="red2-redes"><legend>Onde publicar</legend><label><input type="checkbox" id="red2-f-ig"' + (f.ig ? ' checked' : '') + '> Instagram</label><label><input type="checkbox" id="red2-f-fb"' + (f.fb ? ' checked' : '') + '> Facebook</label></fieldset>' +
      sel('red2-f-fmt', 'Formato', ['Post', 'Reels', 'Story'], f.formato || 'Post') +
      '<label class="red2-campo">Imagem' + (f.imagem ? '<img class="red2-p-img" src="' + esc(f.imagem) + '" alt="Imagem escolhida">' : '') + '<input type="file" id="red2-f-arq" accept="image/jpeg,image/png,image/webp"></label>' +
      (f.subindo ? '<p class="red2-sub">Enviando a imagem…</p>' : '') +
      '<label class="red2-campo">Legenda<textarea id="red2-f-txt" rows="8">' + esc(f.texto || '') + '</textarea></label>' +
      '<div class="red2-form2"><label class="red2-campo">Dia<input type="date" id="red2-f-dia" value="' + esc(f.dia || amanha.toISOString().slice(0, 10)) + '"></label>' +
      '<label class="red2-campo">Hora<input type="time" id="red2-f-hora" value="' + esc(f.hora || '18:00') + '"></label></div>' +
      '<div class="red2-p-acoes"><button type="button" class="red2-btn" data-red2="salvar"' + (f.enviando || f.subindo ? ' disabled' : '') + '>' + (f.enviando ? 'Agendando…' : 'Agendar') + '</button>' +
      '<button type="button" class="red2-btn2" data-red2="rascunho"' + (f.enviando || f.subindo ? ' disabled' : '') + '>Salvar como rascunho</button>' +
      '<button type="button" class="red2-btn2" data-red2="agora"' + (f.enviando || f.subindo ? ' disabled' : '') + '>Publicar em 5 minutos</button></div>' +
      '<p class="red2-sub" role="status">' + esc(f.msg || 'O Instagram só publica com imagem.') + '</p>';
  }
  function lerForm() {
    var f = painel.form, v = function (id) { return (doc.getElementById(id) || {}).value; };
    f.ig = !!(doc.getElementById('red2-f-ig') || {}).checked; f.fb = !!(doc.getElementById('red2-f-fb') || {}).checked;
    f.formato = v('red2-f-fmt') || f.formato; f.texto = v('red2-f-txt') || ''; f.dia = v('red2-f-dia'); f.hora = v('red2-f-hora');
    return f;
  }
  function enviar(modo) {
    var f = lerForm();
    if (modo === 'agora') { var d = new Date(Date.now() + 5 * 60000); f.dia = d.toISOString().slice(0, 10); f.hora = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); f.dia = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    f.enviando = true; f.msg = ''; desenharPainel();
    chamar('agendar', '', { texto: f.texto, data: f.dia, hora: f.hora, redes: [f.ig && 'instagram', f.fb && 'facebook'].filter(Boolean), imagens: f.imagem ? [f.imagem] : [], formato: f.formato, rascunho: modo === 'rascunho' })
      .then(function () {
        f.enviando = false; painel = null; var p = doc.getElementById('red2-painel'); if (p) p.remove();
        var dt = f.dia.split('-'); ref = new Date(+dt[0], +dt[1] - 1, 1); delete agenda[chave()];
        aba = 'calendario'; desenhar();
      }, function (e) { f.enviando = false; f.msg = e.conectar ? 'O Metricool ainda não está ligado ao hub (veja a aba Conexão).' : e.message; desenharPainel(); });
  }
  function subirImagem(arq) {
    var f = lerForm();
    if (!arq) return;
    f.subindo = true; f.msg = ''; desenharPainel();
    var img = new Image(), url = URL.createObjectURL(arq);
    img.onload = function () {
      var max = 1600, w = img.width, h = img.height, k = Math.min(1, max / Math.max(w, h));
      var c = doc.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      var b64 = c.toDataURL('image/jpeg', 0.86).split(',')[1];
      chamar('imagem', '', { nome: arq.name.replace(/\.[^.]+$/, ''), tipo: 'image/jpeg', base64: b64 })
        .then(function (j) { f.imagem = seguro(j.url); }, function (e) { f.msg = 'Não consegui enviar a imagem: ' + e.message; })
        .then(function () { f.subindo = false; desenharPainel(); });
    };
    img.onerror = function () { f.subindo = false; f.msg = 'Não consegui abrir essa imagem.'; desenharPainel(); };
    img.src = url;
  }
  function fecharPainel() { painel = null; var p = doc.getElementById('red2-painel'); if (p) p.remove(); }

  // ── Eventos ──
  function clique(ev) {
    var b = ev.target.closest('[data-red2]');
    if (!b) return;
    var a = b.getAttribute('data-red2'), i = a.indexOf(':'), acao = i < 0 ? a : a.slice(0, i), arg = i < 0 ? '' : a.slice(i + 1);
    if (acao === 'aba') { aba = arg; fecharPainel(); desenhar(); }
    else if (acao === 'mes') { ref = new Date(ref.getFullYear(), ref.getMonth() + (+arg), 1); desenhar(); }
    else if (acao === 'atualizar') { delete nums[chave()]; delete resumos[chave()]; desenhar(); }
    else if (acao === 'resumo') {
      var k = chave(); resumos[k] = 'carregando'; desenhar();
      chamar('resumo', '', { numeros: nums[k] }).then(function (j) { resumos[k] = j.pontos || []; }, function (e) { resumos[k] = { erro: 'Não consegui explicar: ' + e.message }; }).then(function () { if (aba === 'numeros') desenhar(); });
    }
    else if (acao === 'gerar') gerar(null);
    else if (acao === 'outra') gerar(+arg);
    else if (acao === 'copiar') {
      var t = (doc.getElementById('red2-leg-' + arg) || {}).value || '';
      try { global.navigator.clipboard.writeText(t).then(function () { b.textContent = 'Copiada'; }, function () { b.textContent = 'Copie à mão'; }); } catch (e) { b.textContent = 'Copie à mão'; }
    }
    else if (acao === 'agendar-ideia') {
      var d = ideias[+arg] || {}, txt = (doc.getElementById('red2-leg-' + arg) || {}).value || d.legenda || '';
      painel = { tipo: 'novo', form: { ig: d.rede !== 'facebook', fb: d.rede !== 'instagram', formato: { reels: 'Reels', story: 'Story' }[d.formato] || 'Post', texto: txt } }; desenharPainel();
    }
    else if (acao === 'novo') { painel = { tipo: 'novo', form: { ig: true, fb: true, formato: 'Post' } }; desenharPainel(); }
    else if (acao === 'ver') { var a2 = agenda[chave()]; var post = a2 && a2.posts && a2.posts.filter(function (x) { return String(x.id) === arg; })[0]; if (post) { painel = { tipo: 'ver', post: post }; desenharPainel(); } }
    else if (acao === 'fechar') fecharPainel();
    else if (acao === 'salvar') enviar('agendar');
    else if (acao === 'rascunho') enviar('rascunho');
    else if (acao === 'agora') enviar('agora');
    else if (acao === 'excluir') { painel.confirmar = true; desenharPainel(); }
    else if (acao === 'excluir-nao') { painel.confirmar = false; desenharPainel(); }
    else if (acao === 'excluir-sim') {
      painel.msg = 'Excluindo…'; painel.confirmar = false; desenharPainel();
      chamar('excluir', '', { id: painel.post.id }).then(function () { fecharPainel(); delete agenda[chave()]; desenhar(); }, function (e) { painel.msg = 'Não consegui excluir: ' + e.message; desenharPainel(); });
    }
  }
  function mudou(ev) { if (ev.target && ev.target.id === 'red2-f-arq') subirImagem(ev.target.files && ev.target.files[0]); }

  function estilos() {
    if (doc.getElementById('red2-css')) return;
    var s = doc.createElement('style'); s.id = 'red2-css';
    s.textContent =
      '#page-redes{padding:28px 28px 40px;box-sizing:border-box;font-family:"DM Sans",system-ui,sans-serif;color:#241A38}#page-redes>*{max-width:1180px;margin-left:auto;margin-right:auto}#page-redes>*+*{margin-top:16px}' +
      '#red2-corpo{display:flex;flex-direction:column;gap:16px}' +
      '.red2 h2{margin:0;font-size:28px;font-weight:700}.red2 h3{margin:0;font-size:19px;font-weight:700}.red2-sub{font-size:14px;color:#5D5868}' +
      '.red2-cab{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px}.red2-tit{display:flex;align-items:center;gap:12px}.red2-tit>div{display:flex;flex-direction:column}.red2-acoes{display:flex;gap:10px;flex-wrap:wrap}' +
      '.red2-icone{width:44px;height:44px;border:1px solid #CFC7E6;border-radius:10px;background:#fff;color:#2A1760;font-size:22px;cursor:pointer;flex:none}' +
      '.red2-btn,.red2-btn2{min-height:44px;padding:0 16px;border-radius:10px;font:700 14px "DM Sans",system-ui,sans-serif;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center}' +
      '.red2-btn{border:0;background:#4E38B2;color:#fff}.red2-btn:hover{background:#2A1760}.red2-btn[disabled],.red2-btn2[disabled]{opacity:.5;cursor:not-allowed}.red2-btn2{border:1px solid #CFC7E6;background:#fff;color:#2A1760;font-weight:600}.red2-btn2:hover{background:#ECE8FA}.red2-peq{min-height:36px;font-size:13px}' +
      '.red2-perigo{background:#B42318}.red2-perigo2{color:#B42318;border-color:#F3C2BD}' +
      '.red2-abas{display:flex;gap:8px;flex-wrap:wrap}.red2-aba{min-height:40px;padding:0 14px;border:1px solid #CFC7E6;border-radius:999px;background:#fff;color:#3A3446;font:600 14px "DM Sans",system-ui,sans-serif;cursor:pointer}.red2-aba.red2-on{background:#4E38B2;border-color:#4E38B2;color:#fff}' +
      '.red2-bloco{background:#fff;border:1px solid #E4DFF0;border-radius:18px;padding:20px 22px;display:flex;flex-direction:column;gap:10px;box-sizing:border-box;min-width:0}.red2-sem-pad{padding:0}' +
      '.red2-bloco-cab{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px}' +
      '.red2-escuro{background:#2A1760;border-color:#2A1760;color:#fff}.red2-escuro ul{margin:0;padding-left:20px;line-height:1.7;color:#E9E5F7}.red2-escuro p{margin:0;color:#D9D2F2}.red2-escuro .red2-btn2{background:transparent;color:#fff;border-color:#8B7FD6}' +
      '.red2-nums{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.red2-num{background:#fff;border:1px solid #E4DFF0;border-radius:18px;padding:16px 18px;display:flex;flex-direction:column;gap:4px}' +
      '.red2-num>div{display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:14px;color:#5D5868}.red2-num b{font:600 24px "DM Mono",ui-monospace,monospace}.red2-num small{font-size:13px;color:#5D5868}' +
      '.red2-pill{display:inline-block;font-size:12px;font-weight:700;padding:3px 9px;border-radius:999px;white-space:nowrap}.red2-ig{color:#9D174D;background:#FCE7F3}.red2-fb{color:#1E40AF;background:#E0E7FF}' +
      '.red2-ok{color:#15803D;background:#E8F6EE}.red2-acao{color:#4E38B2;background:#ECE8FA}.red2-atencao{color:#8A4B08;background:#FDF2E3}.red2-erro{color:#B42318;background:#FDECEA}.red2-neutro{color:#5D5868;background:#EFEBF7}' +
      '.red2-posts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.red2-post{border:1px solid #E4DFF0;border-radius:14px;overflow:hidden;display:flex;flex-direction:column}' +
      '.red2-post img,.red2-semimg{width:100%;aspect-ratio:1;object-fit:cover;background:#ECE8FA;display:flex;align-items:center;justify-content:center;color:#4E38B2;font-size:13px}.red2-post>div{padding:10px 12px;display:flex;flex-direction:column;gap:4px;font-size:13px}.red2-post a{color:#4E38B2;font-weight:600}' +
      '.red2-linha{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.red2-tres{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}.red2-tres>div{display:flex;flex-direction:column;gap:4px}.red2-tres span{font-size:14px;color:#5D5868}' +
      '.red2-aviso{border-radius:12px;padding:12px 16px;font-size:14.5px}.red2-vazio{align-items:flex-start}.red2-vazio span{color:#5D5868;font-size:14.5px}' +
      '.red2-form4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.red2-form2{display:grid;grid-template-columns:1fr 1fr;gap:10px}' +
      '.red2-campo{display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:600;color:#3A3446}' +
      '.red2-campo select,.red2-campo input,.red2 textarea{min-height:44px;border:1px solid #CFC7E6;border-radius:10px;padding:8px 12px;font:15px "DM Sans",system-ui,sans-serif;background:#fff;color:#241A38;box-sizing:border-box;width:100%}' +
      '.red2 textarea{min-height:70px;resize:vertical}.red2-leg{min-height:150px!important;font-size:14px!important;background:#F6F4FA!important}' +
      '.red2-ideias{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.red2-ideia b{font-size:16px}' +
      '.red2-rolar{overflow-x:auto}.red2-cal{min-width:700px}.red2-cal-sem,.red2-cal-dias{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}.red2-cal-sem span{padding:10px 8px;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#5D5868}' +
      '.red2-dia{min-height:100px;border-top:1px solid #EFEBF7;border-left:1px solid #EFEBF7;padding:6px;display:flex;flex-direction:column;gap:4px}.red2-dia>span{font-size:13px}.red2-fora{background:#F6F4FA}.red2-hoje{background:#FBFAFE}.red2-hoje>span{color:#4E38B2;font-weight:700}' +
      '.red2-ev{border:0;border-radius:6px;padding:3px 6px;font:600 11.5px "DM Sans",system-ui,sans-serif;text-align:left;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.red2-conta{display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:12px 0;border-top:1px solid #EFEBF7}.red2-conta b{flex:1}.red2-passos{margin:0;padding-left:22px;line-height:1.9;font-size:15px}' +
      '#red2-painel{position:fixed;top:0;right:0;bottom:0;width:min(440px,100vw);z-index:9500;background:#fff;border-left:1px solid #E4DFF0;box-shadow:-12px 0 40px rgba(42,23,96,.12);overflow:auto;box-sizing:border-box;padding:26px;display:flex;flex-direction:column;gap:14px;font-family:"DM Sans",system-ui,sans-serif;color:#241A38}' +
      '.red2-p-cab{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.red2-p-img{width:100%;max-height:260px;object-fit:cover;border-radius:12px;margin:6px 0}.red2-p-txt{white-space:pre-wrap;font-size:14.5px;line-height:1.55;margin:0}.red2-p-acoes{display:flex;flex-direction:column;gap:10px}' +
      '.red2-redes{border:0;padding:0;margin:0;display:flex;gap:18px}.red2-redes legend{font-size:14px;font-weight:600;margin-bottom:6px}.red2-redes label{display:flex;gap:8px;align-items:center;font-size:15px}.red2-redes input{width:20px;height:20px;accent-color:#4E38B2}' +
      '.red2-oculto{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}' +
      '.red2 button:focus-visible,.red2 a:focus-visible{outline:3px solid #6C55DB;outline-offset:2px}' +
      '@media (max-width:900px){.red2-nums,.red2-posts{grid-template-columns:repeat(2,minmax(0,1fr))}.red2-ideias,.red2-form4,.red2-tres{grid-template-columns:1fr}}' +
      '@media (max-width:760px){#page-redes{padding:18px 16px 32px}.red2 h2{font-size:22px}#red2-painel{padding:20px}}';
    doc.head.appendChild(s);
  }

  function menu() {
    if (doc.getElementById('nav-redes')) return;
    var ref0 = doc.getElementById('nav-gerador') || doc.getElementById('nav-leads');
    if (!ref0) return;
    var n = doc.createElement('div');
    n.className = 'sb-nav-item'; n.id = 'nav-redes'; n.title = 'Redes sociais';
    n.setAttribute('onclick', "goPage('redes')");
    n.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1"/></svg>Redes sociais';
    ref0.parentNode.insertBefore(n, ref0.nextSibling);
  }

  function ligar() {
    estilos(); menu(); pagina();
    var gp = global.goPage;
    if (typeof gp === 'function' && !gp.__red2) {
      var ng = function (p) {
        var r = gp.apply(this, arguments), pg = doc.getElementById('page-redes'), nav = doc.getElementById('nav-redes');
        if (p === 'redes') { if (pg) pg.style.display = 'block'; if (nav) nav.classList.add('on'); desenhar(); }
        else { if (pg) pg.style.display = 'none'; if (nav) nav.classList.remove('on'); fecharPainel(); }
        return r;
      };
      ng.__red2 = true; global.goPage = ng;
    }
    doc.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && painel) fecharPainel(); });
  }

  global.MGBRedes = Object.assign({ abrir: function (a) { if (a) aba = a; global.goPage('redes'); } }, regras);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ligar); else ligar();
})(typeof window !== 'undefined' ? window : globalThis);
