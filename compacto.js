/* Hub MGB — densidade (pedido do Eder no vídeo de 30/11/2026): "tudo menor, sem espaço em branco;
 * bateu o olho na tela, tem que aparecer tudo numa tela só". Só os números principais continuam grandes.
 *
 * Este arquivo só ajusta tamanhos (CSS por cima dos módulos) e arruma Repasses em duas colunas.
 * Carrega por último, depois de painel.js, financeiro.js, faturamento.js e telas2.js.
 */
(function (global) {
  'use strict';
  var doc = global.document;
  if (!doc) return;

  var CSS =
    // ── cabeçalho de página ──
    '.page-hdr{padding:14px 22px 2px!important;gap:8px!important}' +
    '.page-title{font-size:21px!important}.page-sub{font-size:13px!important;margin-top:1px!important}' +
    '.fin2-topo h2{font-size:24px!important;line-height:1.15!important}.fin2-topo p{font-size:13px!important}.fin2-topo{gap:10px!important}' +
    '.fin2{gap:12px!important;padding-top:14px!important}' +
    // ── faixa escura do topo (hero) ──
    '.fin2-hero{padding:14px 20px!important;gap:16px!important;border-radius:14px!important}' +
    '.fin2-hero-txt{gap:8px!important}.fin2-hero h3{font-size:22px!important}.fin2-hero p{font-size:13px!important}' +
    '.fin2-hero-nums{gap:10px!important}.fin2-hero-nums b{font-size:16px!important}.fin2-hero-nums span,.fin2-hero-nums small{font-size:12.5px!important}' +
    '.fin2-hero-anel{flex:0 0 auto!important}' +
    // ── blocos e cartões ──
    '.fin2-bloco{padding:14px 16px!important;border-radius:14px!important;gap:6px!important}' +
    '.fin2-bloco h3,.fin2-bloco h4{font-size:15px!important}' +
    '.fin2-g2,.fin2-g3{gap:12px!important}' +
    '.fin2-mod{padding:10px 12px!important}' +
    // ── listas: Contas do mês e linhas ──
    '.fin2-conta{padding:8px 16px!important;gap:10px!important}.fin2-conta-txt b,.fin2-conta-txt strong{font-size:14px!important}.fin2-conta-txt small,.fin2-conta-txt span{font-size:12.5px!important}' +
    '.fin2-linha{padding:8px 0!important}' +
    // ── tabelas em geral (Léo, módulos, Empresa, clientes) ──
    '[id^="page-"] table td{padding-top:6px!important;padding-bottom:6px!important}' +
    '[id^="page-"] table th{padding-top:7px!important;padding-bottom:7px!important;font-size:12px!important}' +
    '[id^="page-"] .card,[id^="page-"] .ferr-card{padding:14px 16px!important}' +
    '.pnl-faixa{padding:8px 14px!important;border-radius:12px!important}.pnl-faixa-t b{font-size:16px!important}' +
    '#page-contabilidade #ferr-fat{padding:0 22px 16px!important;box-sizing:border-box}body.menu2-sub-fat #page-contabilidade>.page-hdr{display:none!important}' +
    // ── Faturamento: as 4 etapas menores e juntas ──
    '.fat2-etapas{gap:6px!important}.fat2-etapas>li{padding:8px 12px!important;min-height:0!important;border-radius:10px!important}' +
    '.fat2-etapas>li b,.fat2-etapas>li strong{font-size:16px!important}.fat2-etapas>li span,.fat2-etapas>li small{font-size:12.5px!important}' +
    // ── Módulo: lançamentos (formulário de baixo e abas de unidade) ──
    '#page-custos .ltab,#page-custos .ltab-btn{padding:8px 10px!important;font-size:13px!important}' +
    '#page-custos input,#page-custos select{min-height:32px!important;height:32px!important;font-size:13px!important}' +
    '#page-custos .badd{min-height:34px!important;padding:0 14px!important;font-size:13px!important}' +
    // ── Repasses: duas colunas (dados do repasse | relatório) e unidades em grade ──
    '#page-relatorios .pnl-faixa,#page-relatorios .pnl-raiz{display:none!important}' +
    '.pnl-rep-total{padding:10px 14px!important}.pnl-rep-total b{font-size:20px!important}' +
    '@media (min-width:1100px){#page-relatorios .rel2-cols{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:12px;align-items:start}#page-relatorios .rel2-cols>*{margin:0!important;min-width:0}}' +
    '#page-relatorios .rel2-unids{display:grid!important;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:4px 12px}' +
    '#page-relatorios .rel2-unids label{display:flex!important;align-items:center;gap:8px;min-height:32px;font-size:13.5px}' +
    // ── celular ──
    '@media (max-width:760px){.page-title{font-size:19px!important}.fin2-topo h2{font-size:21px!important}.fin2-hero{padding:12px 14px!important}.fin2-hero h3{font-size:19px!important}}';

  function estilos() {
    if (doc.getElementById('compacto-css')) return;
    var s = doc.createElement('style'); s.id = 'compacto-css'; s.textContent = CSS; doc.head.appendChild(s);
  }

  // Repasses: o bloco "forma de repasse" e o formulário do relatório lado a lado; unidades (caixas de marcar) em grade
  function repassesColunas() {
    ['mercadao', 'vaapty', 'elev'].forEach(function (id) {
      var sub = doc.getElementById('rel-sub-' + id); if (!sub) return;
      var rep = sub.querySelector(':scope > .pnl-rep-raiz');
      var cols = sub.querySelector(':scope > .rel2-cols');
      // o painel.js redesenha o bloco no topo do fluxo: o antigo (dentro das colunas) sai
      if (rep && cols) { var velho = cols.querySelector(':scope > .pnl-rep-raiz'); if (velho) velho.remove(); }
      if (!rep && cols && cols.querySelector(':scope > .pnl-rep-raiz') && sub.style.display === 'none') { cols.querySelector(':scope > .pnl-rep-raiz').remove(); }
      if (!rep && cols) rep = cols.querySelector(':scope > .pnl-rep-raiz');
      if (!rep) { if (cols) { while (cols.firstChild) sub.insertBefore(cols.firstChild, cols); cols.remove(); } return; }
      var prox = rep.nextElementSibling === cols ? (cols && cols.children[1]) : rep.nextElementSibling;
      if (!cols) { cols = doc.createElement('div'); cols.className = 'rel2-cols'; sub.insertBefore(cols, rep); }
      if (rep.parentNode !== cols) cols.insertBefore(rep, cols.firstChild);
      if (prox && prox.parentNode !== cols && prox !== cols) cols.appendChild(prox);
      // caixas de marcar das unidades: o pai comum vira grade
      var caixas = sub.querySelectorAll('input[type=checkbox]');
      var pais = [];
      Array.prototype.forEach.call(caixas, function (c) { var l = c.closest('label'); var p = l && l.parentNode; if (p && pais.indexOf(p) < 0) pais.push(p); });
      pais.forEach(function (p) { if (p.querySelectorAll(':scope > label > input[type=checkbox]').length >= 2) p.classList.add('rel2-unids'); });
    });
  }

  function ligar() {
    estilos();
    var f = global.showRelTab;
    if (typeof f === 'function' && !f.__comp) {
      var g = function () { var r = f.apply(this, arguments); setTimeout(repassesColunas, 30); return r; };
      g.__comp = true; global.showRelTab = g;
    }
    var gp = global.goPage;
    if (typeof gp === 'function' && !gp.__comp) {
      var g2 = function (p) { var r = gp.apply(this, arguments); if (p === 'relatorios') setTimeout(repassesColunas, 60); return r; };
      g2.__comp = true; global.goPage = g2;
    }
    if (global.MutationObserver) {
      var pg = doc.getElementById('page-relatorios'), t = null;
      if (pg) new global.MutationObserver(function () { clearTimeout(t); t = setTimeout(repassesColunas, 80); }).observe(pg, { childList: true, subtree: true });
    }
  }

  global.MGBCompacto = { repassesColunas: repassesColunas };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ligar); else ligar();
})(typeof window !== 'undefined' ? window : globalThis);
