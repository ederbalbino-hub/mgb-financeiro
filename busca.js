/* Hub MGB — Busca global ⌘K (01/12/2026, ideia trazida do Twenty CRM).
 *
 * Um campo só acha tudo: leads do funil (abre a janela do lead), clientes cadastrados
 * (abre a ficha em Clientes e contratos) e as telas do hub (clica no item real do menu,
 * então respeita o que cada perfil pode ver — item bloqueado nem aparece).
 * Abre com ⌘K / Ctrl+K ou pelo "Buscar" no topo do menu. Esc fecha; ↑↓ e Enter navegam.
 */
(function (global) {
  'use strict';
  var doc = global.document;

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ler(nome, padrao) { try { var v = global.eval('typeof ' + nome + "!=='undefined'?" + nome + ':undefined'); return v === undefined ? padrao : v; } catch (e) { return padrao; } }
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function brl(v) { return Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  var PROD = { elev: 'Tela Vertical', vaapty: 'Vaapty', radio: 'Rádio', tv: 'TV Interna', mercadao: 'Rádio Mercadão', condo: 'Condomínio', taroba: 'Tarobá', massa: 'Rede Massa' };
  var EST = { novo: 'Novo', contatado: 'Contatado', negociando: 'Negociando', fechado: 'Fechado', perdido: 'Perdido' };

  var sel = 0, itensVisiveis = [];

  // ── Fontes ───────────────────────────────────────────────────────────────
  function fonteTelas() {
    var out = [], vistos = {};
    ['.sb-nav-item', '.menu2-cab', '.mod-item'].forEach(function (selCss) {
      Array.prototype.forEach.call(doc.querySelectorAll('#sidebar ' + selCss), function (el) {
        if (el.hasAttribute('data-mgb-bloq')) return;
        var nome = (el.textContent || '').trim().replace(/\s+/g, ' ');
        if (!nome || vistos[nome]) return;
        vistos[nome] = 1;
        out.push({ grupo: 'Telas do hub', nome: nome, det: '', ico: '🧭', ir: function () { el.click(); } });
      });
    });
    return out;
  }
  function fonteLeads() {
    return (ler('leads', []) || []).filter(Boolean).map(function (l) {
      return {
        grupo: 'Leads (funil)', nome: l.nome || '', ico: '🎯',
        det: [PROD[l.produto] || l.produto, EST[l.estagio] || l.estagio, l.valor ? 'R$ ' + brl(l.valor) + '/mês' : '', l.responsavel || ''].filter(Boolean).join(' · '),
        extra: [l.responsavel, l.tel, l.email, l.finNome, l.finTel, l.finEmail, l.obs].concat((l.contatos || []).map(function (c) { return [c.nome, c.funcao, c.tel, c.email].join(' '); })).filter(Boolean).join(' '),
        ir: function () { try { global.goPage('leads'); } catch (e) {} try { global.openLeadModal('edit', l.id); } catch (e) {} }
      };
    });
  }
  function fonteClientes() {
    var C = global.MGBClientes;
    if (!C || typeof C.dados !== 'function') return [];
    var lista = [];
    try { lista = C.dados() || []; } catch (e) { return []; }
    return lista.map(function (g) {
      var mods = []; (g.contratos || []).forEach(function (c) { if (c.modLabel && mods.indexOf(c.modLabel) < 0) mods.push(c.modLabel); });
      return {
        grupo: 'Clientes', nome: g.nome || '', ico: '🏷️', det: mods.join(' · '),
        extra: [g.responsavel, g.email, g.finNome, g.finTel, g.finEmail, (g.contratos || []).map(function (c) { return c.item; }).join(' ')].filter(Boolean).join(' '),
        ir: function () { try { C.abrirPorNome(g.nome); } catch (e) {} }
      };
    });
  }

  function buscar(q) {
    var termos = norm(q).split(/\s+/).filter(Boolean);
    var tudo = fonteLeads().concat(fonteClientes(), fonteTelas());
    if (!termos.length) return tudo.filter(function (i) { return i.grupo === 'Telas do hub'; }).slice(0, 9);
    var out = tudo.filter(function (i) {
      var palheiro = norm(i.nome + ' ' + (i.det || '') + ' ' + (i.extra || ''));
      return termos.every(function (t) { return palheiro.indexOf(t) >= 0; });
    });
    // nome que COMEÇA com o termo vem primeiro
    var t0 = termos[0];
    out.sort(function (a, b) {
      var pa = norm(a.nome).indexOf(t0) === 0 ? 0 : 1, pb = norm(b.nome).indexOf(t0) === 0 ? 0 : 1;
      return pa - pb;
    });
    return out.slice(0, 14);
  }

  // ── Janela ───────────────────────────────────────────────────────────────
  function desenhar() {
    var inp = doc.getElementById('bgk-inp'), box = doc.getElementById('bgk-lista');
    if (!inp || !box) return;
    itensVisiveis = buscar(inp.value);
    if (sel >= itensVisiveis.length) sel = Math.max(0, itensVisiveis.length - 1);
    if (!itensVisiveis.length) { box.innerHTML = '<div class="bgk-nada">Nada encontrado. Tenta parte do nome.</div>'; return; }
    var html = '', grupoAtual = '';
    itensVisiveis.forEach(function (i, ix) {
      if (i.grupo !== grupoAtual) { grupoAtual = i.grupo; html += '<div class="bgk-grupo">' + esc(i.grupo) + '</div>'; }
      html += '<div class="bgk-item' + (ix === sel ? ' bgk-sel' : '') + '" data-ix="' + ix + '">' +
        '<span class="bgk-ico">' + i.ico + '</span><div><b>' + esc(i.nome) + '</b>' +
        (i.det ? '<span>' + esc(i.det) + '</span>' : '') + '</div></div>';
    });
    box.innerHTML = html;
  }

  function escolher(ix) {
    var i = itensVisiveis[ix];
    if (!i) return;
    fechar();
    try { i.ir(); } catch (e) {}
  }

  function abrir() {
    var w = doc.getElementById('bgk-wrap');
    if (!w) {
      w = doc.createElement('div'); w.id = 'bgk-wrap';
      w.innerHTML = '<div id="bgk-caixa" role="dialog" aria-modal="true" aria-label="Busca global">' +
        '<input id="bgk-inp" type="text" placeholder="Buscar lead, cliente ou tela do hub…" autocomplete="off">' +
        '<div id="bgk-lista"></div>' +
        '<div class="bgk-dica"><span>↑↓ navega</span><span>Enter abre</span><span>Esc fecha</span></div></div>';
      doc.body.appendChild(w);
      w.addEventListener('mousedown', function (ev) { if (ev.target === w) fechar(); });
      w.querySelector('#bgk-lista').addEventListener('click', function (ev) {
        var it = ev.target.closest('.bgk-item'); if (it) escolher(+it.getAttribute('data-ix'));
      });
      var inp = w.querySelector('#bgk-inp');
      inp.addEventListener('input', function () { sel = 0; desenhar(); });
      inp.addEventListener('keydown', function (ev) {
        if (ev.key === 'ArrowDown') { ev.preventDefault(); sel = Math.min(sel + 1, itensVisiveis.length - 1); desenhar(); }
        else if (ev.key === 'ArrowUp') { ev.preventDefault(); sel = Math.max(sel - 1, 0); desenhar(); }
        else if (ev.key === 'Enter') { ev.preventDefault(); escolher(sel); }
        else if (ev.key === 'Escape') { ev.preventDefault(); fechar(); }
      });
    }
    w.style.display = 'flex';
    sel = 0;
    var inp = doc.getElementById('bgk-inp');
    inp.value = ''; desenhar();
    setTimeout(function () { inp.focus(); }, 30);
  }
  function fechar() { var w = doc.getElementById('bgk-wrap'); if (w) w.style.display = 'none'; }
  function aberta() { var w = doc.getElementById('bgk-wrap'); return !!(w && w.style.display !== 'none'); }

  // ── Gatilhos: ⌘K / Ctrl+K + botão no topo do menu ───────────────────────
  doc.addEventListener('keydown', function (ev) {
    if ((ev.metaKey || ev.ctrlKey) && String(ev.key).toLowerCase() === 'k') { ev.preventDefault(); aberta() ? fechar() : abrir(); }
  });

  function botaoMenu() {
    var sb = doc.getElementById('sidebar');
    if (!sb || doc.getElementById('bgk-abrir')) return;
    var b = doc.createElement('button');
    b.id = 'bgk-abrir'; b.type = 'button';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span>Buscar</span><kbd>' + (navigator.platform && navigator.platform.indexOf('Mac') >= 0 ? '⌘K' : 'Ctrl+K') + '</kbd>';
    b.addEventListener('click', abrir);
    sb.insertBefore(b, sb.firstChild);
  }

  function estilos() {
    if (doc.getElementById('bgk-css')) return;
    var s = doc.createElement('style'); s.id = 'bgk-css';
    s.textContent =
      '#bgk-wrap{position:fixed;inset:0;z-index:120000;display:flex;align-items:flex-start;justify-content:center;padding:12vh 16px 16px;background:rgba(20,12,40,.45);backdrop-filter:blur(3px)}' +
      '#bgk-caixa{width:100%;max-width:560px;background:#fff;border-radius:16px;box-shadow:0 24px 60px -12px rgba(20,12,40,.45);overflow:hidden;font-family:"DM Sans",system-ui,sans-serif;color:#241A38}' +
      '#bgk-inp{width:100%;border:0;outline:0;padding:16px 20px;font:500 16px "DM Sans",system-ui,sans-serif;border-bottom:1px solid #ECE8F5;box-sizing:border-box;color:#241A38;background:#fff}' +
      '#bgk-lista{max-height:min(420px,55vh);overflow:auto;padding:6px}' +
      '.bgk-grupo{font:700 10.5px "DM Sans",system-ui,sans-serif;letter-spacing:.07em;text-transform:uppercase;color:#8A8499;padding:10px 12px 4px}' +
      '.bgk-item{display:flex;gap:10px;align-items:center;padding:9px 12px;border-radius:10px;cursor:pointer}' +
      '.bgk-item:hover,.bgk-item.bgk-sel{background:#ECE8FA}' +
      '.bgk-item b{display:block;font-size:14px;color:#241A38}.bgk-item span{display:block;font-size:12px;color:#6B6380}' +
      '.bgk-ico{flex:none;font-size:15px}' +
      '.bgk-nada{padding:22px 16px;font-size:13.5px;color:#6B6380;text-align:center}' +
      '.bgk-dica{display:flex;gap:14px;justify-content:flex-end;padding:8px 14px;border-top:1px solid #ECE8F5;font-size:11px;color:#8A8499}' +
      '#bgk-abrir{display:flex;align-items:center;gap:9px;width:calc(100% - 20px);margin:10px 10px 4px;min-height:40px;padding:0 12px;border:1px solid #DDD6EE;border-radius:12px;background:#fff;color:#6B6380;font:500 13.5px "DM Sans",system-ui,sans-serif;cursor:pointer;box-sizing:border-box}' +
      '#bgk-abrir:hover{background:#F6F4FA;color:#241A38}' +
      '#bgk-abrir kbd{margin-left:auto;font:600 10.5px "DM Sans",system-ui,sans-serif;color:#8A8499;border:1px solid #DDD6EE;border-radius:6px;padding:2px 6px;background:#F6F4FA}' +
      '.shell.sb-collapsed #bgk-abrir span,.shell.sb-collapsed #bgk-abrir kbd{display:none}' +
      '.shell.sb-collapsed #bgk-abrir{width:48px;justify-content:center;padding:0;margin:10px auto 4px}' +
      '@media (max-width:760px){#bgk-wrap{padding-top:8vh}}';
    doc.head.appendChild(s);
  }

  function iniciar() { estilos(); botaoMenu(); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', function () { setTimeout(iniciar, 400); });
  else setTimeout(iniciar, 400);   // depois do menu.js montar o menu novo

  global.MGBBusca = { abrir: abrir, fechar: fechar };
})(window);
