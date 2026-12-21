/* Hub MGB — tema "Vidro" (pedido do Diego em 01/12/2026, referência: painéis de vidro estilo visionOS).
 *
 * Painéis de vidro fosco (translúcidos, com desfoque) flutuando sobre uma foto desfocada de um prédio da rede.
 * É um tema que LIGA E DESLIGA. Desde 01/12/2026 o Vidro é o PADRÃO (pedido do Diego); o claro fica a um clique. A escolha fica no navegador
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

  var V = 'background:rgba(255,255,255,var(--vd-op,.56))!important;-webkit-backdrop-filter:blur(var(--vd-blur,18px)) saturate(160%);backdrop-filter:blur(var(--vd-blur,18px)) saturate(160%);border-color:rgba(255,255,255,.65)!important;box-shadow:0 8px 28px rgba(31,20,70,.10)!important';
  var V2 = 'background:rgba(255,255,255,.42)!important;border-color:rgba(255,255,255,.55)!important';           // vidro dentro de vidro (sem desfoque de novo)
  var ESC = 'background:rgba(42,23,96,.62)!important;-webkit-backdrop-filter:blur(20px) saturate(150%);backdrop-filter:blur(20px) saturate(150%);border:1px solid rgba(255,255,255,.22)!important;box-shadow:0 10px 30px rgba(20,10,50,.25)!important';
  var T = 'body.tema-vidro ';
  function sel(lista) { return lista.split(',').map(function (x) { return T + x.trim(); }).join(','); }

  var CSS =
    // fundo: foto desfocada com luz quente por cima
    T + '{background:#d9cfe6!important}' +
    'body.tema-vidro::before{content:"";position:fixed;inset:-40px;z-index:-2;background:var(--vd-foto,url("' + FOTO + '")) center/cover no-repeat;filter:blur(var(--vd-fblur,18px)) saturate(110%) sepia(.25);transform:scale(1.05)}' +
    'body.tema-vidro::after{content:"";position:fixed;inset:0;z-index:-1;background:linear-gradient(rgba(20,12,40,var(--vd-esc,0)),rgba(20,12,40,var(--vd-esc,0))),linear-gradient(135deg,rgba(255,206,160,.62) 0%,rgba(250,214,214,.45) 40%,rgba(226,210,246,.45) 75%,rgba(205,200,240,.5) 100%)}' +
    sel('.shell,.main,[id^="page-"],#inicio,.fin2,.page-hdr') + '{background:transparent!important}' +
    // menu lateral de vidro, com cantos arredondados flutuando
    T + '#sidebar{' + V + ';border-right:0!important;margin:10px 0 10px 10px;border-radius:22px;height:calc(100vh - 20px)!important;top:10px!important}' +
    T + '#sidebar.menu2 .sb-nav-item.on,' + T + '#sidebar.menu2 .menu2-sub.on{background:rgba(255,255,255,.75)!important;box-shadow:0 2px 10px rgba(42,23,96,.10)}' +
    T + '#sidebar.menu2 .sb-nav-item:hover,' + T + '#sidebar.menu2 .menu2-cab:hover{background:rgba(255,255,255,.5)!important}' +
    T + '#sidebar .sb-footer{border-top-color:rgba(255,255,255,.6)!important}' + T + '#sidebar>#mgb-pill{border-top-color:rgba(255,255,255,.6)!important}' +
    // cartões e blocos principais
    sel('.fin2-bloco,.ini-card,.ini-mini,.ini-funil-faixa,.ini-rapido button,.ini-carteira button,.pnl-sec,.cli2-cartao,.cli2-bloco:not(.cli2-sem-pad),.tvf-c,.card,.ferr-card,.fin2-mod,.fin2-contas-lista,.anunc-card,.modal,#mgb-novo .card,.mgbd,#menu2-voo,.pnl-rep,.fat2-etapas>li,.fun2-card,.lead-col,.int2-kpi,.int2-card,.int2-olho') + '{' + V + '}' +
    // caixas com fundo branco escrito no HTML (tabelas, formulários, painéis antigos)
    sel('[id^="page-"] [style*="background:#fff"],[id^="page-"] [style*="background: #fff"],[id^="page-"] [style*="background:#FFF"],[id^="page-"] [style*="background:white"],[id^="page-"] [style*="background:var(--surface)"],[id^="page-"] [style*="background:var(--card)"]') + '{' + V2 + '}' +
    sel('[id^="page-"] table,[id^="page-"] thead,[id^="page-"] th') + '{background:transparent!important}' +
    sel('.fin2-conta,.ini-item,.cli2-ev,.int2-rcol') + '{border-color:rgba(255,255,255,.55)!important}' +
    // faixas escuras (resultado do mês, total a repassar, próximo faturamento): vidro roxo
    sel('.fin2-hero,.pnl-faixa,.pnl-rep-total,.ini-mini.ini-escuro,.ini-card.ini-escuro,.fat2-etapas>li.fat2-on') + '{' + ESC + '}' +
    // campos e botões secundários
    sel('input:not([type=checkbox]):not([type=radio]),select,textarea') + '{background:rgba(255,255,255,.7)!important;border-color:rgba(255,255,255,.8)!important}' +
    sel('.ini-btn2,.fun2-btn2,.cli2-btn2,.fin2-bt2,.pnl-bt2,.cli2-chip,.fun2-chip,.fun2-etapa,.mgbd-nao') + '{background:rgba(255,255,255,.6)!important;border-color:rgba(255,255,255,.85)!important}' +
    // barra do celular e cabeçalho do celular
    sel('#mbn,.mbn,.mobile-bottom-nav,.topbar-mobile,.mob-top') + '{background:rgba(255,255,255,.6)!important;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}' +
    // cor de destaque escolhida na Aparência
    sel('.ini-btn:not(.ini-btn2),.cli2-btn,.fun2-btn,.pnl-bt,.mgbd-sim:not(.mgbd-perigo),.nv-s-b1,.fun2-chip.fun2-on,.cli2-chip.cli2-on,.fun2-etapa.fun2-on') + '{background:var(--vd-acc,#4E38B2)!important;border-color:var(--vd-acc,#4E38B2)!important}' +
    sel('#sidebar.menu2 .sb-nav-item.on,#sidebar.menu2 .menu2-sub.on,#sidebar.menu2 .sb-nav-item.on svg') + '{color:var(--vd-acc2,#2A1760)!important}' +
    // painel Aparência
    '#vd-ap-fotos{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}#vd-ap-fotos button{aspect-ratio:4/3;border:2px solid transparent;border-radius:10px;background:#ccc center/cover;cursor:pointer;padding:0}#vd-ap-fotos button[aria-pressed="true"]{border-color:var(--vd-acc,#4E38B2);box-shadow:0 0 0 2px #fff inset}' +
    '#vd-ap-cores{display:flex;gap:8px;flex-wrap:wrap}#vd-ap-cores button{width:32px;height:32px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px #CFC7E6;cursor:pointer}#vd-ap-cores button[aria-pressed="true"]{box-shadow:0 0 0 3px #241A38}' +
    '.vd-ap-l{display:flex;flex-direction:column;gap:4px;font-size:13px;font-weight:600;color:#3A3446}.vd-ap-l span{display:flex;justify-content:space-between}.vd-ap-l output{font:500 12px "DM Mono",ui-monospace,monospace;color:#5D5868}.vd-ap-l input[type=range]{width:100%;accent-color:var(--vd-acc,#4E38B2)}' +
    '.vd-ap-g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.vd-ap-sw{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13.5px;font-weight:600;color:#3A3446}.vd-ap-sw input{width:20px;height:20px;accent-color:var(--vd-acc,#4E38B2)}' +
    '#tema-ap-menu{display:flex;align-items:center;gap:8px;width:100%;min-height:34px;margin:4px 0 0;padding:0 10px;border:1px solid rgba(255,255,255,.8);border-radius:10px;background:rgba(255,255,255,.5);font:600 13px "DM Sans",system-ui,sans-serif;color:#2A1760;cursor:pointer}#tema-ap-menu[hidden]{display:none}.shell.sb-collapsed #tema-ap-menu{display:none}' +
    // botão do tema
    '.tema-bt{display:inline-flex;align-items:center;gap:6px}.tema-bt svg{width:16px;height:16px}' +
    '#tema-bt-menu{display:flex;align-items:center;gap:8px;width:100%;min-height:36px;margin:6px 0 0;padding:0 10px;border:1px dashed #CFC7E6;border-radius:10px;background:none;font:600 13px "DM Sans",system-ui,sans-serif;color:#2A1760;cursor:pointer}' +
    '#tema-bt-menu:hover{background:rgba(236,232,250,.7)}' +
    '.shell.sb-collapsed #tema-bt-menu{display:none}' +
    '@media (max-width:768px){body.tema-vidro #sidebar{margin:0;border-radius:0 22px 22px 0;height:100vh!important;height:100dvh!important;top:0!important}}' +
    // sem suporte a desfoque: vidro mais opaco para continuar legível
    '@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){body.tema-vidro .fin2-bloco,body.tema-vidro .ini-card,body.tema-vidro .ini-mini,body.tema-vidro .pnl-sec,body.tema-vidro .cli2-cartao,body.tema-vidro #sidebar{background:rgba(255,255,255,.88)!important}}';

  // ── Aparência (ajustes do Vidro, guardados no navegador) ──
  var K_AJ = 'mgb_tema_ajustes';
  var FOTOS = ['terra-parque.png', 'uptown.png', 'spazio-louvre.png', 'lagoa-dourada.png', 'villa-solare.jpg', 'malaga.jpg', 'itamaraty.jpg', 'neoville.jpg'];
  var CORES = [['#4E38B2', '#2A1760', 'Roxo MGB'], ['#2563EB', '#1E3A8A', 'Azul'], ['#DB2777', '#831843', 'Rosa'], ['#EA580C', '#7C2D12', 'Laranja'], ['#15803D', '#14532D', 'Verde'], ['#0E7490', '#164E63', 'Azul-petróleo']];
  var PADRAO = { blur: 18, op: 56, esc: 0, foto: 'terra-parque.png', cor: 0, mov: true };
  function ajustes() { try { return Object.assign({}, PADRAO, JSON.parse(global.localStorage.getItem(K_AJ) || '{}') || {}); } catch (e) { return Object.assign({}, PADRAO); } }
  function aplicarAjustes(a) {
    var st = doc.body.style;
    st.setProperty('--vd-blur', a.blur + 'px'); st.setProperty('--vd-op', String(a.op / 100)); st.setProperty('--vd-esc', String(a.esc / 100));
    st.setProperty('--vd-foto', 'url("assets/' + a.foto + '")');
    var c = CORES[a.cor] || CORES[0]; st.setProperty('--vd-acc', c[0]); st.setProperty('--vd-acc2', c[1]);
    doc.body.classList.toggle('nv-sem-mov', !a.mov);
  }
  function salvarAjustes(a) { try { global.localStorage.setItem(K_AJ, JSON.stringify(a)); } catch (e) {} aplicarAjustes(a); }
  function aparencia() {
    if (!doc.body.classList.contains('tema-vidro')) alternar();
    try { if (global.mgbDialogoEstilos) global.mgbDialogoEstilos(); } catch (e) {}
    var a = ajustes(), antes = JSON.stringify(a);
    var fundo = doc.createElement('div'); fundo.className = 'mgbd-fundo'; fundo.style.background = 'rgba(36,26,56,.18)';
    fundo.innerHTML = '<div class="mgbd" role="dialog" aria-modal="true" aria-labelledby="vd-ap-t" style="width:min(520px,100%)"><h2 id="vd-ap-t">Aparência</h2><p style="font-size:13px;color:#5D5868">Vidro, fundo e movimento. As mudanças aparecem na hora e ficam só neste navegador.</p>' +
      '<div class="vd-ap-g"><label class="vd-ap-l"><span>Desfoque do vidro <output id="vd-o-blur"></output></span><input type="range" min="0" max="40" step="1" data-ap="blur"></label>' +
      '<label class="vd-ap-l"><span>Opacidade dos painéis <output id="vd-o-op"></output></span><input type="range" min="30" max="92" step="1" data-ap="op"></label>' +
      '<label class="vd-ap-l"><span>Escurecer o fundo <output id="vd-o-esc"></output></span><input type="range" min="0" max="60" step="1" data-ap="esc"></label>' +
      '<label class="vd-ap-sw">Animações ao trocar de tela<input type="checkbox" data-ap="mov"></label></div>' +
      '<div class="vd-ap-l"><span>Cor de destaque</span><div id="vd-ap-cores" role="group" aria-label="Cor de destaque">' + CORES.map(function (c, i) { return '<button type="button" data-cor="' + i + '" title="' + c[2] + '" aria-label="' + c[2] + '" style="background:' + c[0] + '"></button>'; }).join('') + '</div></div>' +
      '<div class="vd-ap-l"><span>Foto de fundo (prédios da rede)</span><div id="vd-ap-fotos" role="group" aria-label="Foto de fundo">' + FOTOS.map(function (f) { return '<button type="button" data-foto="' + f + '" aria-label="' + f.replace(/\.\w+$/, '').replace(/-/g, ' ') + '" style="background-image:url(\'assets/' + f + '\')"></button>'; }).join('') + '</div></div>' +
      '<div class="mgbd-acoes"><button type="button" class="mgbd-nao" data-ap-acao="padrao">Voltar ao padrão</button><button type="button" class="mgbd-nao" data-ap-acao="cancelar">Cancelar</button><button type="button" class="mgbd-sim" data-ap-acao="ok">Pronto</button></div></div>';
    doc.body.appendChild(fundo);
    function pintar() {
      fundo.querySelector('[data-ap="blur"]').value = a.blur; fundo.querySelector('#vd-o-blur').textContent = a.blur + ' px';
      fundo.querySelector('[data-ap="op"]').value = a.op; fundo.querySelector('#vd-o-op').textContent = a.op + '%';
      fundo.querySelector('[data-ap="esc"]').value = a.esc; fundo.querySelector('#vd-o-esc').textContent = a.esc + '%';
      fundo.querySelector('[data-ap="mov"]').checked = !!a.mov;
      Array.prototype.forEach.call(fundo.querySelectorAll('[data-cor]'), function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-cor') === a.cor)); });
      Array.prototype.forEach.call(fundo.querySelectorAll('[data-foto]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-foto') === a.foto)); });
      aplicarAjustes(a);
    }
    function fechar(salvar) { if (salvar) salvarAjustes(a); else aplicarAjustes(JSON.parse(antes)); fundo.remove(); doc.removeEventListener('keydown', tecla, true); }
    function tecla(ev) { if (ev.key === 'Escape') { ev.preventDefault(); fechar(false); } }
    fundo.addEventListener('input', function (ev) { var k = ev.target.getAttribute('data-ap'); if (!k) return; a[k] = k === 'mov' ? ev.target.checked : +ev.target.value; pintar(); });
    fundo.addEventListener('change', function (ev) { if (ev.target.getAttribute('data-ap') === 'mov') { a.mov = ev.target.checked; pintar(); } });
    fundo.addEventListener('click', function (ev) {
      var c = ev.target.closest('[data-cor]'); if (c) { a.cor = +c.getAttribute('data-cor'); pintar(); return; }
      var f = ev.target.closest('[data-foto]'); if (f) { a.foto = f.getAttribute('data-foto'); pintar(); return; }
      var ac = ev.target.closest('[data-ap-acao]'); if (!ac) { if (ev.target === fundo) fechar(false); return; }
      var x = ac.getAttribute('data-ap-acao');
      if (x === 'padrao') { a = Object.assign({}, PADRAO); pintar(); } else fechar(x === 'ok');
    });
    doc.addEventListener('keydown', tecla, true);
    pintar();
    setTimeout(function () { var r = fundo.querySelector('input'); if (r) r.focus(); }, 30);
  }

  function ligado() { try { return global.localStorage.getItem(K) !== 'claro'; } catch (e) { return true; } } // 01/12: Vidro virou o padrão (Diego); quem escolheu o claro continua no claro
  function aplicar(on) {
    doc.body.classList.toggle('tema-vidro', !!on);
    var apb = doc.getElementById('tema-ap-menu'); if (apb) apb.hidden = !on;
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
    var ap = doc.createElement('button'); ap.type = 'button'; ap.id = 'tema-ap-menu'; ap.textContent = 'Aparência do Vidro…';
    ap.addEventListener('click', aparencia); ft.appendChild(ap);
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
    aplicarAjustes(ajustes());
    aplicar(ligado());
    botaoMenu(); botaoInicio();
    var h = global.buildHome;
    if (typeof h === 'function' && !h.__tema) { var g = function () { var r = h.apply(this, arguments); setTimeout(botaoInicio, 0); return r; }; g.__tema = true; global.buildHome = g; }
    doc.addEventListener('mgb:perfil', function () { setTimeout(botaoInicio, 0); });
    var pg = doc.getElementById('page-home'), t = null;
    if (pg && global.MutationObserver) new global.MutationObserver(function () { clearTimeout(t); t = setTimeout(botaoInicio, 50); }).observe(pg, { childList: true, subtree: true });
  }

  global.MGBTema = { alternar: alternar, ligado: ligado, aparencia: aparencia, ajustes: ajustes };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ligar); else ligar();
})(typeof window !== 'undefined' ? window : globalThis);
