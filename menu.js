/* Hub MGB — menu lateral no desenho aprovado em 18/11/2026 (canvas "Hub MGB — proposta visual").
 *
 * Uma lista curta de áreas (Início, Faturamento, Financeiro, Clientes e contratos, Tela Vertical, Comercial,
 * Rádio Moinho, Ferramentas). Área com uma página só vira um item direto; área com várias abre e fecha.
 * Quem vê o quê continua no acesso.js (data-mgb-bloq); este arquivo só reorganiza e estiliza.
 * A conta do usuário (nome, Ver como, Sair) desce para o pé do menu no computador.
 */
(function (global) {
  'use strict';
  var doc = global.document;
  if (!doc) return;
  var K_ABERTOS = 'mgb_menu_abertos';
  var NOMES = { 'nav-contratos': 'Clientes e contratos', 'nav-telavertical': 'Tela Vertical', 'nav-radioops': 'Rádio Moinho' };
  var ICONES = {
    'Faturamento': '<path d="M6 3h9l3 3v15H6z"/><path d="M9 11h6M9 15h6"/>',
    'Financeiro': '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    'Comercial': '<path d="M3 11l18-8-8 18-2-8z"/>',
    'Ferramentas': '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
    'Clientes e contratos': '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 11h6M19 8v6"/>',
    'Rádio Moinho': '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l10-5M16 14h.01M8 14h4"/>',
    'Tela Vertical': '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    'Repasses': '<path d="M4 7h13l-3-3M20 17H7l3 3"/>',
  };

  // ── Submenus (pedido do Eder, 30/11): as abas de dentro da página viram itens do menu lateral ──
  // Os itens novos herdam do item original quem pode ver (data-mgb-bloq do acesso.js); o original fica escondido.
  var SUBS = [
    { orig: 'nav-contabilidade', itens: [['fat:fat', 'Faturamento'], ['fat:recibo', 'Recibos'], ['fat:nota', 'Nota Fiscal avulsa'], ['fat:leo', 'Léo']] },
    { orig: 'nav-relatorios', grupo: 'Repasses', itens: [['rel:mercadao', 'Mercadão'], ['rel:vaapty', 'Vaapty'], ['rel:elev', 'Tela Vertical']] },
    { orig: 'nav-custos', itens: [['ov:visao', 'Resumo do mês'], ['ov:lanc', 'Visão Receita'], ['ov:desp', 'Contas do mês'], ['ov:emp', 'Empresa']] }
  ];
  function lerGlobal(n) { try { return global.Function('return typeof ' + n + '!=="undefined"?' + n + ':undefined')(); } catch (e) { return undefined; } }
  function abaContab(k) { return Array.prototype.filter.call(doc.querySelectorAll('#page-contabilidade .ferr-tab'), function (t) { return (t.getAttribute('onclick') || '').indexOf("'" + k + "'") > -1; })[0] || null; }
  function ir(id) {
    var p = id.split(':'), area = p[0], k = p[1];
    if (area === 'fat') {
      if (k === 'fat' && typeof global.fatAbrirFaturamento === 'function') { global.fatAbrirFaturamento(); return; }
      global.goPage('contabilidade'); try { global.showContabTab(k, abaContab(k)); } catch (e) {}
    } else if (area === 'rel') {
      global.goPage('relatorios'); try { global.showRelTab(k, doc.querySelector('#page-relatorios .rel-tab[data-reltab="' + k + '"]')); } catch (e) {}
    } else if (area === 'ov') {
      global.goPage('overview'); if (k !== 'visao') try { global.switchOvTab(k); } catch (e) {}
    }
    try { global.scrollTo(0, 0); } catch (e) {}
    marcarSub();
  }
  function subAtual() {
    var pg = lerGlobal('curPage');
    if (pg === 'contabilidade') { var t = doc.querySelector('#page-contabilidade .ferr-tab.on'); var m = t && (t.getAttribute('onclick') || '').match(/'(\w+)'/); return 'fat:' + (m ? m[1] : 'recibo'); }
    if (pg === 'relatorios') { var r = doc.querySelector('#page-relatorios .rel-tab.active'); return 'rel:' + (r ? r.getAttribute('data-reltab') : 'mercadao'); }
    if (pg === 'overview') return 'ov:' + (lerGlobal('curOvTab') || 'visao');
    return '';
  }
  function marcarSub() {
    var at = subAtual();
    Array.prototype.forEach.call(doc.querySelectorAll('#sidebar .menu2-sub'), function (it) {
      var on = it.getAttribute('data-sub') === at; it.classList.toggle('on', on);
      if (on) it.setAttribute('aria-current', 'page'); else it.removeAttribute('aria-current');
    });
    SUBS.forEach(function (S) { var o = doc.getElementById(S.orig); if (o) o.classList.remove('on'); });
    // página com submenu: as abas de dentro somem (o menu lateral faz esse papel)
    doc.body.classList.add('menu2-com-subs');
    // título da página = item do submenu (a página Faturamento já tem o título próprio)
    doc.body.classList.toggle('menu2-sub-fat', at === 'fat:fat');
    var NOME = {}; SUBS.forEach(function (S) { S.itens.forEach(function (x) { NOME[x[0]] = x[1]; }); });
    var tit = at.indexOf('fat:') === 0 ? doc.querySelector('#page-contabilidade > .page-hdr .page-title') : at.indexOf('rel:') === 0 ? doc.querySelector('#page-relatorios .page-title') : null;
    if (tit && NOME[at]) tit.textContent = (at.indexOf('rel:') === 0 ? 'Repasses · ' : '') + NOME[at];
  }
  function montarSubs() {
    SUBS.forEach(function (S) {
      var o = doc.getElementById(S.orig); if (!o) return;
      if (S.grupo && !o.__menu2grupo) {
        o.__menu2grupo = true;
        var g0 = o.closest('.sb-grupo'), ng = doc.createElement('div');
        ng.className = 'sb-grupo'; ng.innerHTML = '<div class="sb-lbl" style="margin-top:10px">' + S.grupo + '</div>';
        g0.parentNode.insertBefore(ng, g0.nextSibling); ng.appendChild(o);
      }
      o.classList.add('menu2-subst');
      var ant = o;
      S.itens.forEach(function (x) {
        var it = doc.querySelector('#sidebar .menu2-sub[data-sub="' + x[0] + '"]');
        if (!it) {
          it = doc.createElement('div'); it.className = 'sb-nav-item menu2-sub'; it.setAttribute('data-sub', x[0]);
          it.setAttribute('role', 'link'); it.tabIndex = 0; it.textContent = x[1];
          it.addEventListener('click', function () { ir(x[0]); });
          it.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ir(x[0]); } });
          ant.parentNode.insertBefore(it, ant.nextSibling);
        }
        if (o.hasAttribute('data-mgb-bloq')) it.setAttribute('data-mgb-bloq', ''); else it.removeAttribute('data-mgb-bloq');
        ant = it;
      });
    });
  }

  function ler() { try { return JSON.parse(global.localStorage.getItem(K_ABERTOS) || '{}') || {}; } catch (e) { return {}; } }
  function gravar(o) { try { global.localStorage.setItem(K_ABERTOS, JSON.stringify(o)); } catch (e) {} }
  function visivel(el) { return el && !el.hasAttribute('data-mgb-bloq') && el.style.display !== 'none' && !el.classList.contains('menu2-subst'); }
  function svg(nome) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONES[nome] || '') + '</svg>'; }
  function trocarTexto(item, texto) {
    if (!item.hasAttribute('data-menu-orig')) {
      var n = Array.prototype.filter.call(item.childNodes, function (x) { return x.nodeType === 3 && x.textContent.trim(); })[0];
      item.setAttribute('data-menu-orig', n ? n.textContent.trim() : '');
    }
    var alvo = Array.prototype.filter.call(item.childNodes, function (x) { return x.nodeType === 3 && x.textContent.trim(); })[0];
    if (alvo) alvo.textContent = texto;
  }

  function organizar() {
    var sb = doc.getElementById('sidebar');
    if (!sb) return;
    sb.classList.add('menu2');
    montarSubs(); marcarSub();
    var abertos = ler();
    sb.querySelectorAll('.sb-grupo').forEach(function (g) {
      if (g.classList.contains('sb-grupo-inicio')) return;
      var lbl = g.querySelector(':scope > .sb-lbl');
      if (!lbl) return;
      var nome = lbl.getAttribute('data-menu-nome') || lbl.textContent.trim();
      lbl.setAttribute('data-menu-nome', nome);
      var itens = Array.prototype.filter.call(g.querySelectorAll('.sb-nav-item'), visivel);
      var mods = g.querySelector('#sb-modules');
      var nMods = mods && visivel(mods) ? mods.querySelectorAll('.mod-item').length : 0;
      var unico = itens.length === 1 && !nMods;
      g.classList.toggle('menu2-unico', unico);
      g.classList.toggle('menu2-varios', !unico);
      Array.prototype.forEach.call(g.querySelectorAll('.sb-nav-item'), function (it) {
        var orig = it.getAttribute('data-menu-orig');
        if (unico && it === itens[0] && NOMES[it.id]) trocarTexto(it, NOMES[it.id]);
        else if (orig) trocarTexto(it, orig);
      });
      if (unico) return;
      var cab = g.querySelector(':scope > .menu2-cab');
      if (!cab) {
        cab = doc.createElement('button');
        cab.type = 'button';
        cab.className = 'menu2-cab';
        var CURTO = { 'Clientes e contratos': 'Clientes', 'Rádio Moinho': 'Rádio' };
        cab.innerHTML = svg(nome) + '<span>' + (CURTO[nome] ? CURTO[nome] + '<span class="menu2-longo">' + nome.slice(CURTO[nome].length) + '</span>' : nome) + '</span><svg class="menu2-seta" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
        cab.addEventListener('click', function () {
          var sh = doc.querySelector('.shell');
          if (recolhido()) { abrirVoo(cab, true); return; }
          var a = ler(), aberto = !g.classList.contains('menu2-aberto');
          a[nome] = aberto; gravar(a);
          g.classList.toggle('menu2-aberto', aberto);
          cab.setAttribute('aria-expanded', String(aberto));
        });
        g.insertBefore(cab, lbl);
      }
      var temAtivo = !!g.querySelector('.sb-nav-item.on,.mod-item.on,.mod-item.active');
      var aberto = abertos[nome] !== undefined ? (abertos[nome] || temAtivo) : temAtivo;
      g.classList.toggle('menu2-aberto', aberto);
      cab.setAttribute('aria-expanded', String(aberto));
    });
    // Faturamento abre direto na tela do Faturamento (Recibos, Nota Fiscal e Léo seguem nas abas de cima)
    var fat = doc.getElementById('nav-contabilidade');
    if (fat && !fat.__menu2) {
      fat.__menu2 = true;
      fat.setAttribute('onclick', "typeof fatAbrirFaturamento==='function'?fatAbrirFaturamento():goPage('contabilidade')");
    }
    levarConta();
  }

  // ── Menu recolhido: janelinha com o nome (item único) ou com os submenus (área com vários) ──
  function recolhido() {
    var sh = doc.querySelector('.shell');
    return !!(sh && sh.classList.contains('sb-collapsed') && !(global.matchMedia && global.matchMedia('(max-width: 768px)').matches));
  }
  var voo = null, vooDe = null, vooTimer = null;
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fecharVoo() { clearTimeout(vooTimer); if (voo) voo.hidden = true; if (vooDe) vooDe.classList.remove('menu2-voo-on'); vooDe = null; }
  function fecharLogo() { clearTimeout(vooTimer); vooTimer = setTimeout(fecharVoo, 180); }
  function textoItem(it) { return (it.getAttribute('data-menu-orig') && !it.closest('.menu2-unico') ? it.getAttribute('data-menu-orig') : it.textContent).replace(/\s+/g, ' ').trim(); }
  function abrirVoo(el, fixo) {
    if (!voo) {
      voo = doc.createElement('div'); voo.id = 'menu2-voo'; voo.hidden = true; doc.body.appendChild(voo);
      voo.addEventListener('mouseenter', function () { clearTimeout(vooTimer); });
      voo.addEventListener('mouseleave', fecharLogo);
      voo.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-voo]'); if (!b) return;
        var alvo = alvosAtuais[+b.getAttribute('data-voo')]; fecharVoo(); if (alvo) alvo.click();
      });
      voo.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { var d = vooDe; fecharVoo(); if (d) d.focus(); } });
    }
    clearTimeout(vooTimer);
    if (vooDe === el && !voo.hidden) { if (fixo) fecharVoo(); return; }
    if (vooDe) vooDe.classList.remove('menu2-voo-on');
    var alvos = [], h = '';
    if (el.classList.contains('menu2-cab')) {
      var g = el.closest('.sb-grupo'), lbl = g.querySelector(':scope > .sb-lbl');
      h = '<div class="voo-t">' + esc(lbl ? lbl.getAttribute('data-menu-nome') : '') + '</div>';
      Array.prototype.forEach.call(g.querySelectorAll(':scope > .sb-nav-item'), function (it) {
        if (!visivel(it)) return;
        h += '<button type="button" data-voo="' + alvos.length + '"' + (it.classList.contains('on') ? ' class="on"' : '') + '>' + esc(textoItem(it)) + '</button>'; alvos.push(it);
      });
      var mods = g.querySelector('#sb-modules');
      if (mods && visivel(mods) && mods.querySelector('.mod-item')) {
        h += '<div class="voo-sep">Módulos</div>';
        Array.prototype.forEach.call(mods.querySelectorAll('.mod-item'), function (it) {
          var dot = it.querySelector('.mod-dot');
          h += '<button type="button" data-voo="' + alvos.length + '"' + (it.classList.contains('on') ? ' class="on"' : '') + '><span class="mod-dot" style="background:' + esc(dot ? dot.style.background : '#ccc') + '"></span>' + esc(it.textContent.trim()) + '</button>'; alvos.push(it);
        });
      }
      voo.className = '';
    } else {
      h = '<div class="voo-t">' + esc(textoItem(el)) + '</div>'; voo.className = 'voo-so-nome';
    }
    voo.innerHTML = h; voo.hidden = false; alvosAtuais = alvos;
    var r = el.getBoundingClientRect(), H = voo.offsetHeight;
    voo.style.left = Math.round(r.right + 10) + 'px';
    voo.style.top = Math.round(Math.max(8, Math.min(r.top, global.innerHeight - H - 8))) + 'px';
    vooDe = el; el.classList.add('menu2-voo-on');
    if (fixo) { var b1 = voo.querySelector('button.on') || voo.querySelector('button'); if (b1) b1.focus(); }
  }
  var alvosAtuais = [];
  function ligarVoo() {
    var sb = doc.getElementById('sidebar'); if (!sb || sb.__voo) return; sb.__voo = true;
    sb.addEventListener('mouseover', function (ev) {
      if (!recolhido()) return;
      var el = ev.target.closest('.menu2-cab, .sb-grupo-inicio > .sb-nav-item, .menu2-unico > .sb-nav-item');
      if (el && sb.contains(el)) abrirVoo(el, false);
    });
    sb.addEventListener('mouseleave', function () { if (recolhido()) fecharLogo(); });
    sb.addEventListener('focusin', function (ev) {
      if (!recolhido()) return;
      var el = ev.target.closest('.menu2-cab, .sb-grupo-inicio > .sb-nav-item, .menu2-unico > .sb-nav-item');
      if (el) abrirVoo(el, false);
    });
    doc.addEventListener('click', function (ev) { if (voo && !voo.hidden && !voo.contains(ev.target) && !ev.target.closest('#sidebar .menu2-cab')) fecharVoo(); });
  }

  // A pílula da conta (acesso.js) vira o pé do menu no computador; no celular continua flutuando.
  function levarConta() {
    var sb = doc.getElementById('sidebar'), pill = doc.getElementById('mgb-pill');
    if (!sb || !pill) return;
    var pc = !(global.matchMedia && global.matchMedia('(max-width: 768px)').matches);
    if (pc && pill.parentNode !== sb) sb.appendChild(pill);
    else if (!pc && pill.parentNode === sb) doc.body.appendChild(pill);
  }

  function estilos() {
    if (doc.getElementById('menu2-css')) return;
    var s = doc.createElement('style');
    s.id = 'menu2-css';
    s.textContent =
      '#sidebar.menu2{background:#fff;border-right:1px solid #E4DFF0;font-family:"DM Sans",system-ui,sans-serif}' +
      '#sidebar.menu2 .logo-area{padding:22px 20px 14px;border-bottom:0}#sidebar.menu2 .logo-sub{display:none}#sidebar.menu2 .logo-name{font-size:13px;color:#5D5868;font-weight:600}' +
      '#sidebar.menu2 .sb-scroll{padding:6px 12px 12px;flex:1 1 auto;min-height:0;overflow-y:auto}' +
      // pé do menu (resumo do mês + conta) com altura própria: em tela baixa só a lista de áreas rola (bug de 24/11)
      '#sidebar.menu2 .logo-area,#sidebar.menu2 .sb-footer,#sidebar.menu2>#mgb-pill{flex-shrink:0}' +
      // 06/12 (tela da Karen, notebook baixo): topo e pé fixos deixavam a lista de módulos com 3 itens e barra de rolagem.
      // Em tela baixa o resumo Receita/Despesa/Lucro sai do menu (a Home e o Financeiro já mostram; o botão do visual e o aviso de Salvando/Salvo ficam) e o topo aperta.
      '@media (max-height:780px){#sidebar.menu2 .sb-footer>*:not(#tema-bt-menu):not(#tema-ap-menu):not(#sync-status){display:none!important}#sidebar.menu2 .sb-footer{padding:6px 4px 4px!important}#sidebar.menu2 .logo-area{padding:8px 20px 4px!important}#sidebar.menu2 .sb-scroll{padding-top:2px}#sidebar.menu2 .sb-nav-item,#sidebar.menu2 .menu2-cab{min-height:38px!important}#sidebar.menu2 .menu2-varios>.sb-nav-item{min-height:34px!important}}' +
      '@media (max-height:760px){#sidebar.menu2 .logo-area{padding:14px 20px 8px}#sidebar.menu2 .sb-footer{padding:8px 4px 4px}#sidebar.menu2 .sb-footer #sb-mes-lbl{margin-bottom:4px!important}#sidebar.menu2>#mgb-pill{padding:6px 12px}}' +
      '#sidebar.menu2 .sb-lbl{display:none}' +
      '#sidebar.menu2 .sb-nav-item,#sidebar.menu2 .menu2-cab{display:flex;align-items:center;gap:12px;min-height:44px;padding:0 12px;margin:0 0 2px;border-radius:10px;font:600 15px "DM Sans",system-ui,sans-serif;color:#3A3446;box-shadow:none;cursor:pointer}' +
      '#sidebar.menu2 .sb-nav-item svg,#sidebar.menu2 .menu2-cab svg{width:20px;height:20px;flex:none;opacity:1;color:currentColor}' +
      '#sidebar.menu2 .sb-nav-item:hover,#sidebar.menu2 .menu2-cab:hover{background:#F6F4FA;color:#241A38}' +
      '#sidebar.menu2 .sb-nav-item.on{background:#ECE8FA;color:#2A1760;font-weight:700;box-shadow:none}#sidebar.menu2 .sb-nav-item.on svg{color:#4E38B2}' +
      '#sidebar.menu2 .menu2-cab{width:100%;border:0;background:none;text-align:left}#sidebar.menu2 .menu2-cab span{flex:1}' +
      '#sidebar.menu2 .menu2-seta{width:16px!important;height:16px!important;color:#5D5868!important;transition:transform .15s}' +
      '#sidebar.menu2 .menu2-aberto>.menu2-cab .menu2-seta{transform:rotate(90deg)}' +
      '#sidebar.menu2 .menu2-varios:has(.sb-nav-item.on)>.menu2-cab{color:#2A1760;font-weight:700}' +
      '#sidebar.menu2 .menu2-varios>.sb-nav-item,#sidebar.menu2 .menu2-varios>#sb-modules{display:none}' +
      '#sidebar.menu2 .menu2-varios.menu2-aberto>.sb-nav-item:not([data-mgb-bloq]),#sidebar.menu2 .menu2-varios.menu2-aberto>#sb-modules:not([data-mgb-bloq]){display:block}' +
      '#sidebar.menu2 .menu2-varios.menu2-aberto>.sb-nav-item:not([data-mgb-bloq]){display:flex}' +
      '#sidebar.menu2 .menu2-varios>.sb-nav-item{min-height:38px;padding-left:44px;font-size:14px;font-weight:500}#sidebar.menu2 .menu2-varios>.sb-nav-item svg{display:none}' +
      '#sidebar.menu2 .menu2-varios>#sb-modules{padding-left:32px}#sidebar.menu2 #sb-modules .mod-item{font-size:13.5px;min-height:34px}' +
      '#sidebar.menu2 .menu2-unico>.menu2-cab{display:none!important}' +
      '#sidebar.menu2 .menu2-subst{display:none!important}' +
      '#sidebar.menu2 .menu2-varios.menu2-aberto>#sb-modules:not([data-mgb-bloq])::before{content:"Módulos";display:block;font:700 12px "DM Sans",system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#8A8496;margin:8px 0 4px 12px}' +
      '#sidebar.menu2 .menu2-sub.on{background:#ECE8FA;color:#2A1760;font-weight:700}' +
      // as abas de dentro da página viram submenu: escondidas na página
      'body.menu2-com-subs #page-contabilidade div:has(>.ferr-tab),body.menu2-com-subs #page-overview>div:has(>.mtab),body.menu2-com-subs #page-relatorios div:has(>.rel-tab),body.menu2-com-subs #mod-tabs{display:none!important}' +
      // resumo do mês sempre à vista no pé do menu (pedido do Eder, 23/11)
      '#sidebar.menu2 .sb-footer{border-top:1px solid #E4DFF0;margin:0 12px;padding:12px 4px 8px;font-family:"DM Sans",system-ui,sans-serif}' +
      '#sidebar.menu2 .sb-footer #sb-mes-lbl{font-size:13px!important;font-weight:700;color:#5D5868!important;letter-spacing:.06em!important;margin-bottom:8px!important}' +
      '#sidebar.menu2 .sb-footer span[style*="font-size:9px"]{font-size:13px!important}' +
      '#sidebar.menu2 .sb-footer #sb-rec-mes,#sidebar.menu2 .sb-footer #sb-desp-mes,#sidebar.menu2 .sb-footer #sb-lucro-mes{font-size:14px!important}' +
      '#sidebar.menu2 .sb-footer>div[style*="justify-content"]{margin-bottom:6px!important}' +
      '#sidebar.menu2>#mgb-pill{position:relative;right:auto;bottom:auto;margin:0;padding:12px;border-top:1px solid #E4DFF0}' +
      '#sidebar.menu2>#mgb-pill>button{width:100%;height:auto;min-height:48px;border:0;box-shadow:none;border-radius:10px;padding:6px 8px;background:none;text-align:left;font-size:14px}' +
      '#sidebar.menu2>#mgb-pill>button:hover{background:#F6F4FA}#sidebar.menu2>#mgb-pill .av{width:36px;height:36px;background:#2A1760;font-size:14px;flex:none}' +
      '#sidebar.menu2>#mgb-pill #mgb-painel{position:absolute;left:12px;right:12px;bottom:calc(100% + 6px);width:auto}' +
      '@media(min-width:769px){' +
        // Menu recolhido (pedido do Eder, 30/11): só os ícones; o nome (e os submenus) aparecem ao passar o mouse
        '.shell.sb-collapsed{grid-template-columns:64px 1fr!important}.shell.sb-collapsed .sb-toggle-btn{left:50px!important}' +
        '.shell.sb-collapsed #sidebar.menu2 .logo-area{padding:16px 8px 10px!important}.shell.sb-collapsed #sidebar.menu2 .logo-name{display:none}' +
        '.shell.sb-collapsed #sidebar.menu2 .sb-scroll{padding:8px 8px!important}' +
        '.shell.sb-collapsed #sidebar.menu2 .sb-footer{display:none}' +
        '.shell.sb-collapsed #sidebar.menu2 .menu2-varios>.sb-nav-item,.shell.sb-collapsed #sidebar.menu2 .menu2-varios>#sb-modules{display:none!important}' +
        '.shell.sb-collapsed #sidebar.menu2 .menu2-varios>.menu2-cab,.shell.sb-collapsed #sidebar.menu2 .menu2-unico>.sb-nav-item:not([data-mgb-bloq]):not(.menu2-subst),.shell.sb-collapsed #sidebar.menu2 .sb-grupo-inicio>.sb-nav-item{display:flex!important;align-items:center;justify-content:center;width:48px;height:44px;min-height:44px;padding:0!important;margin:0 auto 4px;font-size:0!important;gap:0;border-radius:12px;position:relative}' +
        '.shell.sb-collapsed #sidebar.menu2 .menu2-cab>span,.shell.sb-collapsed #sidebar.menu2 .menu2-cab svg.menu2-seta{display:none!important}' +
        '.shell.sb-collapsed #sidebar.menu2 .sb-nav-item svg,.shell.sb-collapsed #sidebar.menu2 .menu2-cab svg{width:22px;height:22px;display:block!important}' +
        '.shell.sb-collapsed #sidebar.menu2 .sb-nav-item>*:not(svg){display:none!important}' +
        '.shell.sb-collapsed #sidebar.menu2 .menu2-varios:has(.sb-nav-item.on)>.menu2-cab,.shell.sb-collapsed #sidebar.menu2 .menu2-varios:has(.mod-item.on)>.menu2-cab,.shell.sb-collapsed #sidebar.menu2 .menu2-voo-on{background:#ECE8FA;color:#2A1760}' +
        '.shell.sb-collapsed #sidebar.menu2 .menu2-varios:has(.sb-nav-item.on)>.menu2-cab svg{color:#4E38B2}' +
        '.shell.sb-collapsed #sidebar.menu2>#mgb-pill>button>span:not(.av){display:none}.shell.sb-collapsed #sidebar.menu2>#mgb-pill{padding:8px 6px}.shell.sb-collapsed #sidebar.menu2>#mgb-pill>button{justify-content:center;padding:4px}' +
        '.shell.sb-collapsed #sidebar.menu2>#mgb-pill #mgb-painel{position:fixed;left:72px;right:auto;bottom:16px;width:260px;z-index:1000}' +
        '#menu2-voo{position:fixed;z-index:1200;min-width:180px;max-width:260px;background:#fff;border:1px solid #E4DFF0;border-radius:12px;box-shadow:0 12px 32px rgba(42,23,96,.18);padding:6px;font-family:"DM Sans",system-ui,sans-serif}' +
        '#menu2-voo[hidden]{display:none}#menu2-voo .voo-t{font:700 13px "DM Sans",system-ui,sans-serif;color:#241A38;padding:6px 10px}' +
        '#menu2-voo.voo-so-nome{min-width:0;padding:2px}#menu2-voo button{display:flex;align-items:center;gap:8px;width:100%;min-height:36px;border:0;border-radius:8px;background:none;text-align:left;padding:0 10px;font:500 14px "DM Sans",system-ui,sans-serif;color:#3A3446;cursor:pointer}' +
        '#menu2-voo button:hover,#menu2-voo button:focus-visible{background:#F6F4FA;outline:none}#menu2-voo button.on{background:#ECE8FA;color:#2A1760;font-weight:700}' +
        '#menu2-voo .voo-sep{font:700 11px "DM Sans",system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#8A8496;padding:8px 10px 2px}#menu2-voo .mod-dot{width:8px;height:8px;border-radius:50%;flex:none}' +
      '}';
    doc.head.appendChild(s);
  }

  function ligar() {
    estilos();
    organizar();
    ligarVoo();
    doc.addEventListener('mgb:perfil', function () { setTimeout(organizar, 0); });
    // páginas trocam o item ativo: reabre a área do item ativo
    ['showContabTab', 'showRelTab', 'switchOvTab'].forEach(function (nome) {
      var f = global[nome];
      if (typeof f !== 'function' || f.__menu2) return;
      var g = function () { var r = f.apply(this, arguments); try { setTimeout(marcarSub, 0); } catch (e) {} return r; };
      g.__menu2 = true; global[nome] = g;
    });
    ['goPage', 'goOperacional'].forEach(function (nome) {
      var f = global[nome];
      if (typeof f !== 'function' || f.__menu2) return;
      var g = function (pg) {
        // a mesma página redesenhada (ex.: dados carregados) voltava para a 1ª aba: mantém o submenu escolhido
        var antes = lerGlobal('curPage'), sub0 = nome === 'goPage' ? subAtual() : '';
        var r = f.apply(this, arguments);
        try {
          if (sub0 && antes === pg && subAtual() !== sub0) {
            var k = sub0.split(':')[1];
            if (pg === 'contabilidade') global.showContabTab(k, abaContab(k));
            else if (pg === 'relatorios') global.showRelTab(k, doc.querySelector('#page-relatorios .rel-tab[data-reltab="' + k + '"]'));
            else if (pg === 'overview' && k !== 'visao') global.switchOvTab(k);
          }
        } catch (e) {}
        try { setTimeout(organizar, 0); } catch (e) {} return r;
      };
      g.__menu2 = true;
      global[nome] = g;
    });
    // a pílula é recriada pelo acesso.js: observa o body para trazê-la de volta ao menu
    if (global.MutationObserver) new global.MutationObserver(function () { var p = doc.getElementById('mgb-pill'); if (p && p.parentNode === doc.body) levarConta(); })
      .observe(doc.body, { childList: true });
    if (global.matchMedia) { var mq = global.matchMedia('(max-width: 768px)'); if (mq.addEventListener) mq.addEventListener('change', levarConta); }
  }

  global.MGBMenu = { organizar: organizar, ir: ir, subAtual: subAtual };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ligar); else ligar();
})(typeof window !== 'undefined' ? window : globalThis);
