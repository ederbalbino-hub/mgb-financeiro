/* Hub MGB — tema "Vidro" (pedido do Diego em 01/12/2026, referência: painéis de vidro estilo visionOS).
 *
 * Painéis de vidro fosco (translúcidos, com desfoque) flutuando sobre uma foto desfocada de um prédio da rede.
 * É um tema que LIGA E DESLIGA: o visual claro aprovado continua sendo o padrão. A escolha fica no navegador
 * de cada pessoa (localStorage "mgb_tema"). Botão "Visual: Vidro / Claro" no Início e no pé do menu.
 * Só CSS por cima das telas: nada muda nos dados nem no comportamento.
 * Vidro claro (texto escuro continua legível em todas as telas, inclusive nas que têm cores escritas no HTML).
 */
(function (global) {
  'use strict';
  var doc = global.document;
  if (!doc) return;
  var K = 'mgb_tema';
  var FOTO = 'assets/terra-parque.png';

  var V = 'background:rgba(255,255,255,.56)!important;-webkit-backdrop-filter:blur(18px) saturate(160%);backdrop-filter:blur(18px) saturate(160%);border-color:rgba(255,255,255,.65)!important;box-shadow:0 8px 28px rgba(31,20,70,.10)!important';
  var V2 = 'background:rgba(255,255,255,.42)!important;border-color:rgba(255,255,255,.55)!important';           // vidro dentro de vidro (sem desfoque de novo)
  var ESC = 'background:rgba(42,23,96,.62)!important;-webkit-backdrop-filter:blur(20px) saturate(150%);backdrop-filter:blur(20px) saturate(150%);border:1px solid rgba(255,255,255,.22)!important;box-shadow:0 10px 30px rgba(20,10,50,.25)!important';
  var T = 'body.tema-vidro ';
  function sel(lista) { return lista.split(',').map(function (x) { return T + x.trim(); }).join(','); }

  var CSS =
    // fundo: foto desfocada com luz quente por cima
    T + '{background:#d9cfe6!important}' +
    'body.tema-vidro::before{content:"";position:fixed;inset:-40px;z-index:-2;background:url("' + FOTO + '") center/cover no-repeat;filter:blur(18px) saturate(110%) sepia(.25);transform:scale(1.05)}' +
    'body.tema-vidro::after{content:"";position:fixed;inset:0;z-index:-1;background:linear-gradient(135deg,rgba(255,206,160,.62) 0%,rgba(250,214,214,.45) 40%,rgba(226,210,246,.45) 75%,rgba(205,200,240,.5) 100%)}' +
    sel('.shell,.main,[id^="page-"],#inicio,.fin2,.page-hdr') + '{background:transparent!important}' +
    // menu lateral de vidro, com cantos arredondados flutuando
    T + '#sidebar{' + V + ';border-right:0!important;margin:10px 0 10px 10px;border-radius:22px;height:calc(100vh - 20px)!important;top:10px!important}' +
    T + '#sidebar.menu2 .sb-nav-item.on,' + T + '#sidebar.menu2 .menu2-sub.on{background:rgba(255,255,255,.75)!important;box-shadow:0 2px 10px rgba(42,23,96,.10)}' +
    T + '#sidebar.menu2 .sb-nav-item:hover,' + T + '#sidebar.menu2 .menu2-cab:hover{background:rgba(255,255,255,.5)!important}' +
    T + '#sidebar .sb-footer{border-top-color:rgba(255,255,255,.6)!important}' + T + '#sidebar>#mgb-pill{border-top-color:rgba(255,255,255,.6)!important}' +
    // cartões e blocos principais
    sel('.fin2-bloco,.ini-card,.ini-mini,.ini-funil-faixa,.ini-rapido button,.ini-carteira button,.pnl-sec,.cli2-cartao,.cli2-bloco:not(.cli2-sem-pad),.tvf-c,.card,.ferr-card,.fin2-mod,.fin2-contas-lista,.anunc-card,.modal,#mgb-novo .card,.mgbd,#menu2-voo,.pnl-rep,.fat2-etapas>li,.fun2-card,.lead-col') + '{' + V + '}' +
    // caixas com fundo branco escrito no HTML (tabelas, formulários, painéis antigos)
    sel('[id^="page-"] [style*="background:#fff"],[id^="page-"] [style*="background: #fff"],[id^="page-"] [style*="background:#FFF"],[id^="page-"] [style*="background:white"],[id^="page-"] [style*="background:var(--surface)"],[id^="page-"] [style*="background:var(--card)"]') + '{' + V2 + '}' +
    sel('[id^="page-"] table,[id^="page-"] thead,[id^="page-"] th') + '{background:transparent!important}' +
    sel('.fin2-conta,.ini-item,.cli2-ev') + '{border-color:rgba(255,255,255,.55)!important}' +
    // faixas escuras (resultado do mês, total a repassar, próximo faturamento): vidro roxo
    sel('.fin2-hero,.pnl-faixa,.pnl-rep-total,.ini-mini.ini-escuro,.ini-card.ini-escuro,.fat2-etapas>li.fat2-on') + '{' + ESC + '}' +
    // campos e botões secundários
    sel('input:not([type=checkbox]):not([type=radio]),select,textarea') + '{background:rgba(255,255,255,.7)!important;border-color:rgba(255,255,255,.8)!important}' +
    sel('.ini-btn2,.fun2-btn2,.cli2-btn2,.fin2-bt2,.pnl-bt2,.cli2-chip,.fun2-chip,.fun2-etapa,.mgbd-nao') + '{background:rgba(255,255,255,.6)!important;border-color:rgba(255,255,255,.85)!important}' +
    // barra do celular e cabeçalho do celular
    sel('#mbn,.mbn,.mobile-bottom-nav,.topbar-mobile,.mob-top') + '{background:rgba(255,255,255,.6)!important;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}' +
    // botão do tema
    '.tema-bt{display:inline-flex;align-items:center;gap:6px}.tema-bt svg{width:16px;height:16px}' +
    '#tema-bt-menu{display:flex;align-items:center;gap:8px;width:100%;min-height:36px;margin:6px 0 0;padding:0 10px;border:1px dashed #CFC7E6;border-radius:10px;background:none;font:600 13px "DM Sans",system-ui,sans-serif;color:#2A1760;cursor:pointer}' +
    '#tema-bt-menu:hover{background:rgba(236,232,250,.7)}' +
    '.shell.sb-collapsed #tema-bt-menu{display:none}' +
    '@media (max-width:768px){body.tema-vidro #sidebar{margin:0;border-radius:0 22px 22px 0;height:100vh!important;top:0!important}}' +
    // sem suporte a desfoque: vidro mais opaco para continuar legível
    '@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){body.tema-vidro .fin2-bloco,body.tema-vidro .ini-card,body.tema-vidro .ini-mini,body.tema-vidro .pnl-sec,body.tema-vidro .cli2-cartao,body.tema-vidro #sidebar{background:rgba(255,255,255,.88)!important}}';

  function ligado() { try { return global.localStorage.getItem(K) === 'vidro'; } catch (e) { return false; } }
  function aplicar(on) {
    doc.body.classList.toggle('tema-vidro', !!on);
    Array.prototype.forEach.call(doc.querySelectorAll('[data-tema-bt]'), function (b) { b.textContent = on ? 'Voltar ao visual claro' : 'Experimentar visual Vidro'; });
  }
  function alternar() {
    var on = !doc.body.classList.contains('tema-vidro');
    try { global.localStorage.setItem(K, on ? 'vidro' : 'claro'); } catch (e) {}
    aplicar(on);
  }
  function botaoMenu() {
    var ft = doc.querySelector('#sidebar .sb-footer');
    if (!ft || doc.getElementById('tema-bt-menu')) return;
    var b = doc.createElement('button'); b.type = 'button'; b.id = 'tema-bt-menu'; b.setAttribute('data-tema-bt', '');
    b.addEventListener('click', alternar); ft.appendChild(b);
    aplicar(doc.body.classList.contains('tema-vidro'));
  }
  function botaoInicio() {
    var topo = doc.querySelector('#inicio .ini-topo-bt');
    if (!topo || topo.querySelector('[data-tema-bt]')) return;
    var b = doc.createElement('button'); b.type = 'button'; b.className = 'ini-btn ini-btn2 tema-bt'; b.setAttribute('data-tema-bt', '');
    b.addEventListener('click', alternar); topo.appendChild(b);
    aplicar(doc.body.classList.contains('tema-vidro'));
  }

  function ligar() {
    if (!doc.getElementById('tema-vidro-css')) { var s = doc.createElement('style'); s.id = 'tema-vidro-css'; s.textContent = CSS; doc.head.appendChild(s); }
    aplicar(ligado());
    botaoMenu(); botaoInicio();
    var h = global.buildHome;
    if (typeof h === 'function' && !h.__tema) { var g = function () { var r = h.apply(this, arguments); setTimeout(botaoInicio, 0); return r; }; g.__tema = true; global.buildHome = g; }
    doc.addEventListener('mgb:perfil', function () { setTimeout(botaoInicio, 0); });
    var pg = doc.getElementById('page-home'), t = null;
    if (pg && global.MutationObserver) new global.MutationObserver(function () { clearTimeout(t); t = setTimeout(botaoInicio, 50); }).observe(pg, { childList: true, subtree: true });
  }

  global.MGBTema = { alternar: alternar, ligado: ligado };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ligar); else ligar();
})(typeof window !== 'undefined' ? window : globalThis);
