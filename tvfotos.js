/* Hub MGB — Tela Vertical com a foto de cada condomínio (pedido do Eder, vídeo de 30/11/2026).
 *
 * A lista "Condomínios" (tvCondosRender, no index.html) vira uma grade de quadradinhos com a foto do prédio.
 * As fotos são as do site da MGB, que já estão em assets/ (mesmas da proposta e do mídia kit).
 * Condomínio sem foto ganha um quadro com as iniciais. O clique abre o condomínio como antes (botão "Abrir").
 * Também deixa as "Despesas compartilhadas" mais compactas (sem a lista de todos os condomínios em cada cartão).
 */
(function (global) {
  'use strict';
  var doc = global.document;
  if (!doc) return;

  var FOTOS = ['ayrton-senna-1.png', 'ayrton-senna-2.png', 'bella-fiori.png', 'dampezzo.jpg', 'ever.jpg', 'itamaraty.jpg', 'lagoa-dourada.png', 'liberty.jpg',
    'malaga.jpg', 'neoville.jpg', 'portinari.png', 'spazio-louvre.png', 'spot.png', 'tay.jpg', 'terra-parque.png', 'uptown.png', 'villa-solare.jpg'];
  function chave(t) {
    return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/^(resid\.?|residencial|cond\.?|condominio|ed\.?|edificio)\s+/, '').replace(/[^a-z0-9]/g, '');
  }
  function fotoDe(nome) {
    var k = chave(nome); if (!k) return '';
    var exata = FOTOS.filter(function (f) { return chave(f.replace(/\.\w+$/, '')) === k; })[0];
    if (exata) return 'assets/' + exata;
    var parcial = FOTOS.filter(function (f) { var fk = chave(f.replace(/\.\w+$/, '')); return fk.length >= 3 && (k.indexOf(fk) > -1 || fk.indexOf(k) > -1); })[0];
    return parcial ? 'assets/' + parcial : '';
  }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function grade() {
    var root = doc.getElementById('tvc-root'); if (!root) return;
    var tab = root.querySelector('table'); if (!tab) return;
    var caixa = tab.parentNode; // div com rolagem que envolve a tabela
    var linhas = Array.prototype.slice.call(tab.querySelectorAll('tbody tr'));
    if (!linhas.length) return;
    var h = linhas.map(function (tr) {
      var td = tr.children; if (td.length < 6) return '';
      var nomeTd = td[0], breve = !!nomeTd.querySelector('span');
      var nome = (breve ? nomeTd.firstChild.textContent : nomeTd.textContent).trim();
      var bt = td[5].querySelector('button'), aberto = /Aberto/.test(bt ? bt.textContent : '');
      var foto = fotoDe(nome), ini = nome.replace(/^(Resid\.?|Residencial|Ed\.?)\s+/i, '').split(/\s+/).slice(0, 2).map(function (x) { return x.charAt(0); }).join('').toUpperCase();
      return '<button type="button" class="tvf-c' + (aberto ? ' tvf-on' : '') + '" data-tvf="' + esc(bt ? bt.getAttribute('onclick') : '') + '" aria-pressed="' + aberto + '">' +
        '<span class="tvf-foto"' + (foto ? ' style="background-image:url(\'' + foto + '\')"' : '') + '>' + (foto ? '' : '<span>' + esc(ini) + '</span>') + (breve ? '<i>em breve</i>' : '') + '</span>' +
        '<span class="tvf-txt"><b>' + esc(nome) + '</b><small>' + esc(td[1].textContent.trim()) + ' telas</small>' +
        '<span class="tvf-num"><em class="tvf-rec">' + esc(td[2].textContent.trim()) + '</em><em class="tvf-desp">' + esc(td[3].textContent.trim()) + '</em></span></span></button>';
    }).join('');
    var g = root.querySelector('.tvf-grade');
    if (!g) { g = doc.createElement('div'); g.className = 'tvf-grade'; caixa.parentNode.insertBefore(g, caixa); }
    g.innerHTML = h;
    caixa.classList.add('tvf-oculta');
  }
  function clique(ev) {
    var b = ev.target.closest && ev.target.closest('.tvf-c'); if (!b) return;
    var m = (b.getAttribute('data-tvf') || '').match(/tvCondoAbrirIdx\((\d+)\)/);
    if (m && typeof global.tvCondoAbrirIdx === 'function') global.tvCondoAbrirIdx(+m[1]);
  }

  var CSS =
    '.tvf-oculta{display:none!important}' +
    '.tvf-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}' +
    '.tvf-c{all:unset;box-sizing:border-box;cursor:pointer;background:#fff;border:1px solid #E3D8BF;border-radius:14px;overflow:hidden;display:flex;flex-direction:column;font-family:"DM Sans",system-ui,sans-serif;color:#16294F;min-width:0}' +
    '.tvf-c:hover{box-shadow:0 6px 18px rgba(22,41,79,.12)}.tvf-c:focus-visible{outline:3px solid #6C55DB;outline-offset:2px}.tvf-c.tvf-on{border-color:#C0A062;box-shadow:0 0 0 2px #C0A062}' +
    '.tvf-foto{position:relative;display:flex;align-items:center;justify-content:center;aspect-ratio:16/10;background:#16294F center/cover no-repeat;color:#E9DDBF;font:700 22px "DM Sans",system-ui,sans-serif}' +
    '.tvf-foto i{position:absolute;top:8px;left:8px;font:600 11px "DM Mono",ui-monospace,monospace;font-style:normal;background:#FCE7D6;color:#8A3B00;border-radius:999px;padding:2px 8px}' +
    '.tvf-txt{display:flex;flex-direction:column;gap:2px;padding:8px 10px 10px;min-width:0}.tvf-txt b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tvf-txt small{font-size:12px;color:#6b6380}' +
    '.tvf-num{display:flex;justify-content:space-between;gap:6px;font:500 12.5px "DM Mono",ui-monospace,monospace;margin-top:2px}.tvf-num em{font-style:normal}.tvf-rec{color:#118A5D}.tvf-desp{color:#B42318}' +
    // Despesas compartilhadas: cartões menores, sem a lista de todos os condomínios (o número já aparece em "N cond.")
    '#desp-comp-grid{display:grid!important;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))!important;gap:8px!important}' +
    '#desp-comp-grid .anunc-card{padding:10px 12px!important;min-height:0!important}#desp-comp-grid .anunc-telas{display:none!important}' +
    '#desp-comp-grid .anunc-valor{font-size:16px!important;margin:2px 0!important}#desp-comp-grid .anunc-actions{margin-top:4px!important}' +
    '@media (max-width:520px){.tvf-grade{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}}';

  function ligar() {
    if (!doc.getElementById('tvf-css')) { var s = doc.createElement('style'); s.id = 'tvf-css'; s.textContent = CSS; doc.head.appendChild(s); }
    var f = global.tvCondosRender;
    if (typeof f === 'function' && !f.__tvf) {
      var g = function () { var r = f.apply(this, arguments); try { grade(); } catch (e) { console.error('tvfotos:', e); } return r; };
      g.__tvf = true; global.tvCondosRender = g;
    }
    doc.addEventListener('click', clique);
    try { grade(); } catch (e) {}
  }

  global.MGBTvFotos = { fotoDe: fotoDe, grade: grade };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ligar); else ligar();
})(typeof window !== 'undefined' ? window : globalThis);
