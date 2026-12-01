/* Hub MGB — sino de avisos (pedido do Diego em 01/12/2026; referência: dashboard de vidro com sino de notificações).
 * A busca ⌘K / Ctrl+K continua com o busca.js (já existia); aqui só o sino.
 *
 *  • Os mesmos itens do "Esperando por você" do Início, numa janelinha de vidro, com "Todos / Não lidos",
 *    "Marcar todos como lidos" e os botões de ação na própria linha (repassados ao Início, que já sabe o que fazer).
 *  • Número de não lidos no sino (no canto do logo, no computador, e no topo, no celular).
 *  • "Lido" fica guardado no navegador de cada pessoa (localStorage "mgb_avisos_lidos").
 */
(function (global) {
  'use strict';
  var doc = global.document;
  if (!doc) return;
  var K_LIDOS = 'mgb_avisos_lidos';

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var SINO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>';

  function lidos() { try { return JSON.parse(global.localStorage.getItem(K_LIDOS) || '{}') || {}; } catch (e) { return {}; } }
  function gravarLidos(o) { try { global.localStorage.setItem(K_LIDOS, JSON.stringify(o)); } catch (e) {} }
  function avisos() {
    return Array.prototype.map.call(doc.querySelectorAll('#inicio [aria-labelledby="ini-pend"] .ini-item'), function (it) {
      var b = it.querySelector('.ini-txt b'), s = it.querySelector('.ini-txt span'), p = it.querySelector('.ini-ponto');
      var tit = b ? b.textContent.trim() : '';
      return { id: tit, titulo: tit, det: s ? s.textContent.trim() : '', cor: p ? p.style.background : '#4E38B2',
        bts: Array.prototype.map.call(it.querySelectorAll('[data-ini]'), function (x) { return [x.textContent.trim(), x.getAttribute('data-ini'), !x.classList.contains('ini-btn2')]; }) };
    });
  }

  var sino = null, filtroSino = 'todos';
  function contar() {
    var L = lidos(), n = avisos().filter(function (a) { return !L[a.id]; }).length;
    Array.prototype.forEach.call(doc.querySelectorAll('[data-nv-sino] .nv-badge'), function (b) { b.textContent = n > 9 ? '9+' : String(n); b.hidden = !n; });
    Array.prototype.forEach.call(doc.querySelectorAll('[data-nv-sino]'), function (b) { b.setAttribute('aria-label', n ? 'Avisos: ' + n + ' não lido' + (n > 1 ? 's' : '') : 'Avisos'); });
  }
  function abrirSino(botao) {
    try { if (global.MGBInicio && global.MGBInicio.montar) global.MGBInicio.montar(); } catch (e) {}
    if (!sino) {
      sino = doc.createElement('div'); sino.id = 'nv-sino'; sino.setAttribute('role', 'dialog'); sino.setAttribute('aria-label', 'Avisos'); sino.hidden = true; doc.body.appendChild(sino);
      sino.addEventListener('click', function (ev) {
        var f = ev.target.closest('[data-nv-f]'); if (f) { filtroSino = f.getAttribute('data-nv-f'); desenharSino(); return; }
        if (ev.target.closest('[data-nv-lertudo]')) { var L = lidos(); avisos().forEach(function (a) { L[a.id] = 1; }); gravarLidos(L); desenharSino(); contar(); return; }
        var b = ev.target.closest('[data-nv-ini]');
        if (b) {
          var ac = b.getAttribute('data-nv-ini'), L2 = lidos(); L2[b.getAttribute('data-nv-id')] = 1; gravarLidos(L2);
          var alvo = Array.prototype.filter.call(doc.querySelectorAll('#inicio [data-ini]'), function (x) { return x.getAttribute('data-ini') === ac; })[0];
          fecharSino(); contar(); if (alvo) alvo.click();
        }
      });
      sino.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { var d = sino.__de; fecharSino(); if (d) d.focus(); } });
    }
    if (!sino.hidden && sino.__de === botao) { fecharSino(); return; }
    sino.__de = botao; desenharSino(); sino.hidden = false;
    var r = botao.getBoundingClientRect(), W = Math.min(380, global.innerWidth - 16);
    sino.style.width = W + 'px';
    var x = r.left; if (x + W > global.innerWidth - 8) x = global.innerWidth - W - 8;
    sino.style.left = Math.max(8, x) + 'px'; sino.style.top = Math.round(r.bottom + 8) + 'px';
    botao.setAttribute('aria-expanded', 'true');
    var f0 = sino.querySelector('button'); if (f0) setTimeout(function () { f0.focus(); }, 20);
  }
  function fecharSino() { if (!sino) return; sino.hidden = true; if (sino.__de) sino.__de.setAttribute('aria-expanded', 'false'); }
  function desenharSino() {
    var L = lidos(), A = avisos(), nao = A.filter(function (a) { return !L[a.id]; });
    var mostra = filtroSino === 'nao' ? nao : A;
    sino.innerHTML = '<div class="nv-s-cab"><b>Avisos</b><span>' + (nao.length ? nao.length + ' não lido' + (nao.length > 1 ? 's' : '') : 'tudo lido') + '</span>' +
      (nao.length ? '<button type="button" class="nv-s-ler" data-nv-lertudo>Marcar todos como lidos</button>' : '') + '</div>' +
      '<div class="nv-s-filtro" role="group" aria-label="Filtro"><button type="button" data-nv-f="todos" aria-pressed="' + (filtroSino === 'todos') + '">Todos</button><button type="button" data-nv-f="nao" aria-pressed="' + (filtroSino === 'nao') + '">Não lidos</button></div>' +
      '<div class="nv-s-lista">' + (mostra.length ? mostra.map(function (a) {
        return '<div class="nv-s-item' + (L[a.id] ? '' : ' nv-s-novo') + '"><span class="nv-s-ponto" style="background:' + esc(a.cor) + '"></span><div class="nv-s-txt"><b>' + esc(a.titulo) + '</b><span>' + esc(a.det) + '</span>' +
          (a.bts.length ? '<div class="nv-s-bts">' + a.bts.map(function (x) { return '<button type="button" class="' + (x[2] ? 'nv-s-b1' : 'nv-s-b2') + '" data-nv-ini="' + esc(x[1]) + '" data-nv-id="' + esc(a.id) + '">' + esc(x[0]) + '</button>'; }).join('') + '</div>' : '') + '</div></div>';
      }).join('') : '<p class="nv-vazio">' + (filtroSino === 'nao' ? 'Nenhum aviso novo.' : 'Nada esperando por você agora.') + '</p>') + '</div>';
  }

  function montarBotoes() {
    var logo = doc.querySelector('#sidebar .logo-area');
    if (logo && !doc.getElementById('nv-sino-menu')) {
      var b = doc.createElement('button'); b.type = 'button'; b.id = 'nv-sino-menu'; b.setAttribute('data-nv-sino', '');
      b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-expanded', 'false'); b.title = 'Avisos';
      b.innerHTML = SINO + '<span class="nv-badge" hidden></span>'; logo.appendChild(b);
    }
    var ham = doc.querySelector('.hamburger');
    if (ham && !doc.getElementById('nv-mob')) {
      var m = doc.createElement('span'); m.id = 'nv-mob';
      m.innerHTML = '<button type="button" data-nv-sino aria-haspopup="dialog" aria-expanded="false" aria-label="Avisos">' + SINO + '<span class="nv-badge" hidden></span></button>';
      ham.parentNode.insertBefore(m, ham);
    }
    contar();
  }

  var CSS =
    '#sidebar .logo-area{position:relative}' +
    '#nv-sino-menu{position:absolute;top:18px;right:14px;width:36px;height:36px;border:1px solid #E4DFF0;border-radius:10px;background:#F6F4FA;color:#2A1760;display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0}' +
    '#nv-sino-menu:hover{border-color:#CFC7E6;background:#ECE8FA}#nv-sino-menu svg,#nv-mob svg{width:18px;height:18px}' +
    '.shell.sb-collapsed #nv-sino-menu{position:relative;top:auto;right:auto;margin:8px auto 0}' +
    '.nv-badge{position:absolute;top:-5px;right:-5px;min-width:17px;height:17px;padding:0 4px;box-sizing:border-box;border-radius:999px;background:#B42318;color:#fff;font:700 11px/17px "DM Sans",system-ui,sans-serif;text-align:center}' +
    '.nv-badge[hidden]{display:none}' +
    '#nv-mob{display:none;align-items:center;gap:2px;margin-left:auto}#nv-mob button{position:relative;width:40px;height:40px;border:0;background:none;color:#2A1760;border-radius:10px;display:flex;align-items:center;justify-content:center;cursor:pointer}' +
    '@media (max-width:768px){#nv-mob{display:flex}#nv-sino-menu{display:none}}' +
    '#nv-mob #mgb-pill{position:relative!important;right:auto!important;bottom:auto!important;z-index:auto!important;margin-left:2px}' +
    '#nv-mob #mgb-pill>button{height:36px!important;width:36px;padding:0!important;border:0!important;box-shadow:none!important;background:none!important;justify-content:center}' +
    '#nv-mob #mgb-pill>button>span:not(.av){display:none}#nv-mob #mgb-pill .av{width:32px;height:32px;font-size:13px}' +
    '#nv-mob #mgb-painel{position:fixed!important;top:62px!important;right:8px!important;bottom:auto!important;left:auto!important;width:min(300px,calc(100vw - 16px))!important;z-index:100200}' +
    '#nv-sino{position:fixed;z-index:100300;max-height:70vh;display:flex;flex-direction:column;background:rgba(255,255,255,.9);-webkit-backdrop-filter:blur(24px) saturate(160%);backdrop-filter:blur(24px) saturate(160%);border:1px solid rgba(255,255,255,.85);border-radius:16px;box-shadow:0 18px 50px rgba(42,23,96,.25);font-family:"DM Sans",system-ui,sans-serif;color:#241A38;animation:nvSurge .2s cubic-bezier(.3,.8,.3,1);box-sizing:border-box}' +
    '#nv-sino[hidden]{display:none}' +
    '.nv-s-cab{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:12px 14px 6px}.nv-s-cab b{font-size:15px}.nv-s-cab>span{font-size:12.5px;color:#5D5868;flex:1}' +
    '.nv-s-ler{border:1px solid #E4DFF0;background:#fff;border-radius:999px;font:600 12px "DM Sans",system-ui,sans-serif;color:#2A1760;padding:4px 10px;cursor:pointer}' +
    '.nv-s-filtro{display:inline-flex;margin:4px 14px 6px;padding:3px;background:#F1EDF9;border-radius:999px;align-self:flex-start}' +
    '.nv-s-filtro button{border:0;background:none;border-radius:999px;padding:5px 12px;font:600 12.5px "DM Sans",system-ui,sans-serif;color:#5D5868;cursor:pointer}.nv-s-filtro button[aria-pressed="true"]{background:#fff;color:#241A38;box-shadow:0 1px 4px rgba(42,23,96,.12)}' +
    '.nv-s-lista{overflow:auto;padding:4px 8px 10px}' +
    '.nv-s-item{display:flex;gap:10px;padding:9px 8px;border-radius:12px}.nv-s-item+.nv-s-item{border-top:1px solid #EFEBF7}.nv-s-novo{background:rgba(236,232,250,.55)}' +
    '.nv-s-ponto{width:9px;height:9px;border-radius:50%;margin-top:6px;flex:none}.nv-s-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.nv-s-txt b{font-size:13.5px}.nv-s-txt span{font-size:12.5px;color:#5D5868}' +
    '.nv-s-bts{display:flex;flex-wrap:wrap;gap:6px;margin-top:5px}.nv-s-bts button{min-height:30px;padding:0 10px;border-radius:8px;font:700 12.5px "DM Sans",system-ui,sans-serif;cursor:pointer}' +
    '.nv-s-b1{border:0;background:#4E38B2;color:#fff}.nv-s-b2{border:1px solid #CFC7E6;background:#fff;color:#2A1760}' +
    '.nv-vazio{margin:0;padding:18px 12px;font-size:14px;color:#5D5868;text-align:center}' +
    '#nv-sino-menu:focus-visible,#nv-mob button:focus-visible,#nv-sino button:focus-visible{outline:3px solid #6C55DB;outline-offset:2px}' +
    '@keyframes nvSurge{from{opacity:0;transform:translateY(8px) scale(.98);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}' +
    '.nv-mat{animation:nvMat .5s cubic-bezier(.3,.8,.3,1) both}' +
    '@keyframes nvMat{from{opacity:0;transform:translateY(10px) scale(.985);filter:blur(8px)}to{opacity:1;transform:none;filter:none}}' +
    '@media (prefers-reduced-motion:reduce){#nv-sino,.nv-mat{animation:none}}body.nv-sem-mov #nv-sino,body.nv-sem-mov .nv-mat{animation:none}' +
    'body.tema-vidro #nv-sino-menu{background:rgba(255,255,255,.55);border-color:rgba(255,255,255,.75)}';

  // ── Troca de tela "materializa": os blocos aparecem do desfoque, um depois do outro (referência visionOS) ──
  // Respeita "reduzir movimento" do sistema e o ajuste do hub (body.nv-sem-mov).
  var BLOCOS = '#inicio>*,.ini-resumo>*,.fin2>*,.fin2-g2>*,.fin2-g3>*,.cli2-grade>*,.tvf-grade>*,.pnl-secoes,.pnl-faixa,.fat2-etapas>li,#page-relatorios .pnl-rep-total,#page-relatorios .rel2-cols>*,.lead-col';
  function materializar() {
    if (doc.body.classList.contains('nv-sem-mov')) return;
    try { if (global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
    var pg = Array.prototype.filter.call(doc.querySelectorAll('.main [id^="page-"],#main [id^="page-"],[id^="page-"]'), function (x) { return x.offsetParent && /^page-[a-z]+$/.test(x.id); })[0];
    if (!pg) return;
    var els = Array.prototype.filter.call(pg.querySelectorAll(BLOCOS), function (e) { var r = e.getBoundingClientRect(); return r.height > 0 && r.top < global.innerHeight + 40; });
    els = els.filter(function (e) { return !els.some(function (o) { return o !== e && o.contains(e); }); }).slice(0, 16);
    els.forEach(function (e, i) { e.classList.remove('nv-mat'); void e.offsetWidth; e.style.animationDelay = Math.min(i, 10) * 45 + 'ms'; e.classList.add('nv-mat'); });
    setTimeout(function () { els.forEach(function (e) { e.classList.remove('nv-mat'); e.style.animationDelay = ''; }); }, 1100);
  }
  var matT = null;
  function agendar() { clearTimeout(matT); matT = setTimeout(materializar, 40); }

  // ── Celular: a bolinha da conta (acesso.js) sai do canto de baixo, onde cobria botões, e vai para o topo ao lado do sino ──
  function celular() { return !!(global.matchMedia && global.matchMedia('(max-width: 768px)').matches); }
  function contaNoTopo() {
    var pill = doc.getElementById('mgb-pill'), mob = doc.getElementById('nv-mob');
    if (!pill || !mob) return;
    if (celular()) { if (pill.parentNode !== mob) mob.appendChild(pill); }
    else if (pill.parentNode === mob) doc.body.appendChild(pill); // o menu.js leva para o pé do menu no computador
  }

  function ligar() {
    if (!doc.getElementById('nv-css')) { var s = doc.createElement('style'); s.id = 'nv-css'; s.textContent = CSS; doc.head.appendChild(s); }
    montarBotoes();
    doc.addEventListener('click', function (ev) {
      var s = ev.target.closest && ev.target.closest('[data-nv-sino]'); if (s) { abrirSino(s); return; }
      if (sino && !sino.hidden && !sino.contains(ev.target)) fecharSino();
    });
    doc.addEventListener('mgb:perfil', function () { setTimeout(function () { montarBotoes(); contar(); }, 50); });
    var gp = global.goPage;
    if (typeof gp === 'function' && !gp.__nv) { var g = function () { var r = gp.apply(this, arguments); setTimeout(contar, 300); agendar(); return r; }; g.__nv = true; global.goPage = g; }
    ['showContabTab', 'showRelTab', 'switchOvTab', 'showOpPanel', 'drillMod', 'goOperacional'].forEach(function (n) {
      var f = global[n]; if (typeof f !== 'function' || f.__nvm) return;
      var w = function () { var r = f.apply(this, arguments); agendar(); return r; }; w.__nvm = true; global[n] = w;
    });
    var pg = doc.getElementById('page-home'), t = null;
    if (pg && global.MutationObserver) new global.MutationObserver(function () { clearTimeout(t); t = setTimeout(contar, 120); }).observe(pg, { childList: true, subtree: true });
    setTimeout(contar, 1500);
    contaNoTopo();
    if (global.MutationObserver) new global.MutationObserver(function () { var p = doc.getElementById('mgb-pill'); if (p && celular() && p.parentNode !== doc.getElementById('nv-mob')) contaNoTopo(); }).observe(doc.body, { childList: true });
    if (global.matchMedia) { var mq = global.matchMedia('(max-width: 768px)'); if (mq.addEventListener) mq.addEventListener('change', function () { setTimeout(contaNoTopo, 0); }); }
  }

  global.MGBNavega = { materializar: materializar, abrirSino: function () { var b = doc.querySelector('[data-nv-sino]'); if (b) abrirSino(b); } };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ligar); else ligar();
})(typeof window !== 'undefined' ? window : globalThis);
