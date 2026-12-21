/* Hub MGB — Esteira de previsão de vendas (21/12/2026, Eder).
 *
 * Só LEITURA: mostra, mês a mês no ano, o que já está fechado e o que o funil pode trazer. Não grava nada.
 * Alimenta-se sozinha de três fontes do próprio hub:
 *   1. receita cadastrada por cliente (módulos + anunciantes da Tela Vertical + vendas avulsas);
 *   2. leads FECHADOS no funil que ainda esperam cadastro (valor mensal × meses do contrato do lead);
 *   3. leads abertos do funil (opcional): valor mensal × chance da etapa.
 * Fica embaixo do funil de vendas, sempre à vista; redesenha junto com o funil.
 * As regras são puras (testadas em bot/test/esteira.test.js); a tela só desenha.
 */
(function (global) {
  'use strict';
  var doc = global.document;
  var MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  var CHANCE = { novo: 10, contatado: 25, negociando: 50 };   // chance de fechar por etapa do funil
  var SEM_MENSAL = ['taroba', 'massa', 'radioops', 'condo'];   // produtos em que o valor do lead não é mensalidade
  var MESES_PADRAO = 12;

  // ── Regras puras ─────────────────────────────────────────────────────────
  function r2(x) { return Math.round((Number(x) || 0) * 100) / 100; }
  function zeros() { return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; }
  function soma(a, b) { return a.map(function (v, i) { return r2(v + b[i]); }); }
  function total(v) { return r2(v.reduce(function (a, x) { return a + x; }, 0)); }
  function mesSeguinte(iso) { var p = String(iso).split('-'), a = Number(p[0]), m = Number(p[1]) + 1; if (m > 12) { m = 1; a++; } return a + '-' + String(m).padStart(2, '0'); }
  // Espalha um valor mensal a partir de 'AAAA-MM' por N meses; devolve os 12 meses do ano pedido.
  function espalhar(inicio, meses, mensal, ano) {
    var out = zeros(); mensal = Number(mensal) || 0; meses = parseInt(meses, 10) || 0;
    if (!/^\d{4}-\d{2}/.test(String(inicio || '')) || !(mensal > 0) || !(meses > 0)) return out;
    var a = Number(String(inicio).slice(0, 4)), m = Number(String(inicio).slice(5, 7)) - 1;
    for (var k = 0; k < meses; k++) { if (a + Math.floor((m + k) / 12) === ano) out[(m + k) % 12] = r2(mensal); }
    return out;
  }
  function temCadastro(l) { return !!(l && l.itemCriado && l.itemCriado !== 'None'); }
  // Lead FECHADO que ainda não virou cadastro: entra na esteira pelo contrato do próprio lead (1º pagamento + meses).
  // Devolve {v:[12]} ou {semDados:true} quando falta valor/meses (Tarobá, Massa, Moinho, condomínio, lead antigo).
  function leadFechadoPendente(l, ano) {
    if (!l || l.estagio !== 'fechado' || temCadastro(l) || l.avulsa) return null;
    var ct = l.contrato || {}, ini = ct.paga || String(ct.inicio || '').slice(0, 7);
    if (l.formaPg === 'permuta' || SEM_MENSAL.indexOf(l.produto) >= 0 || !(Number(l.valor) > 0) || !ini || !(parseInt(ct.meses, 10) > 0)) return { semDados: true };   // permuta não é dinheiro
    return { v: espalhar(ini, ct.meses, l.valor, ano) };
  }
  // Lead ABERTO: começa no mês seguinte ao retorno marcado (ou no mês que vem), por 12 meses, pesado pela chance da etapa.
  function leadAbertoPrevisao(l, ano, hojeMes) {
    if (!l || !CHANCE[l.estagio]) return null;
    if (l.formaPg === 'permuta' || SEM_MENSAL.indexOf(l.produto) >= 0 || !(Number(l.valor) > 0)) return { semDados: true };
    var ret = String(l.lembrete || '').slice(0, 7), ini = mesSeguinte(ret && ret >= hojeMes ? ret : hojeMes), ch = CHANCE[l.estagio];
    var cheio = espalhar(ini, MESES_PADRAO, l.valor, ano);
    return { inicio: ini, chance: ch, cheio: cheio, v: cheio.map(function (x) { return r2(x * ch / 100); }) };
  }
  // Rádio Mercadão (21/12, Eder): o local (R$ 950) e as lojas que anunciam ficam num grupo só. As lojas vivem como itens da
  // Rádio Interna e/ou no cadastro do Mercadão; a que só existe no cadastro entra pelo valor mensal dele, sem contar duas vezes.
  // linhas = linhas já montadas; nomesMercadao = nomes das lojas (grade dos Blocos + cadastro); cadastro = clientesInfo.mercadao.
  function agruparMercadao(linhas, nomesMercadao, cadastro, ano) {
    var chave = function (n) { return String(n || '').trim().toLowerCase(); }, merc = {}, tem = {};
    (nomesMercadao || []).concat(Object.keys(cadastro || {})).forEach(function (n) { merc[chave(n)] = true; });
    var out = (linhas || []).map(function (l) {
      if (l.mod !== 'radio') return l;
      var k = chave(l.nome), ehLocal = /^mercad[aã]o\b/.test(k);
      if (!ehLocal && !merc[k]) return l;
      tem[k] = true; return { mod: 'mercadao', nome: l.nome, v: l.v };
    });
    Object.keys(cadastro || {}).forEach(function (n) {
      var c = cadastro[n] || {}; if (tem[chave(n)]) return;
      out.push({ mod: 'mercadao', nome: n, v: espalhar(c.inicio, c.meses, c.valorMensal, ano) });
    });
    return out;
  }
  // Monta a esteira do ano. linhas = [{mod, nome, v:[12]}] já cadastradas; leads = leads do funil.
  function montar(ano, linhas, leads, hojeMes) {
    var fechadas = (linhas || []).filter(function (l) { return l.v.some(Boolean); }).map(function (l) { return { mod: l.mod, nome: l.nome, v: l.v.map(r2) }; });
    var pendentes = [], previstas = [], semDados = { fechados: [], abertos: [] };
    (leads || []).forEach(function (l) {
      var p = leadFechadoPendente(l, ano);
      if (p) { if (p.semDados) semDados.fechados.push(l.nome); else if (p.v.some(Boolean)) pendentes.push({ mod: l.produto, nome: l.nome, v: p.v, lead: l.id, vendedor: l.vendedor || '' }); return; }
      var a = leadAbertoPrevisao(l, ano, hojeMes);
      if (a) { if (a.semDados) semDados.abertos.push(l.nome); else if (a.v.some(Boolean)) previstas.push({ mod: l.produto, nome: l.nome, v: a.v, cheio: a.cheio, chance: a.chance, inicio: a.inicio, etapa: l.estagio, lead: l.id, vendedor: l.vendedor || '' }); }
    });
    var somar = function (L) { return L.reduce(function (a, l) { return soma(a, l.v); }, zeros()); };
    var tc = somar(fechadas), tp = somar(pendentes);
    return { ano: ano, fechadas: fechadas, pendentes: pendentes, previstas: previstas, semDados: semDados,
      totCadastrado: tc, totPendente: tp, totFechado: soma(tc, tp), totPrevisto: somar(previstas) };
  }
  // Último mês com valor quando o contrato acaba antes de dezembro (-1 = vai até o fim do ano ou não tem valor).
  function fimNoAno(v) { for (var i = 11; i >= 0; i--) if (v[i] > 0) return i < 11 ? i : -1; return -1; }

  var regras = { CHANCE: CHANCE, espalhar: espalhar, leadFechadoPendente: leadFechadoPendente, leadAbertoPrevisao: leadAbertoPrevisao, agruparMercadao: agruparMercadao, montar: montar, fimNoAno: fimNoAno, total: total, mesSeguinte: mesSeguinte };
  if (typeof module !== 'undefined' && module.exports) module.exports = regras;
  if (!doc) return;

  // ── Leitura do hub (não grava nem chama save: usa as mesmas leituras das outras telas) ──
  function ler(nome, padrao) { try { var v = (0, eval)(nome); return v == null ? padrao : v; } catch (e) { return padrao; } }
  function fn(nome) { var f = ler(nome, null); return typeof f === 'function' ? f : null; }
  function linhasDoHub(ano) {
    var out = [], MODULES = ler('MODULES', []), recOfMes = fn('recOfMes');
    MODULES.forEach(function (m) {
      if (m.id === 'elev') {   // Tela Vertical: a receita é por anunciante (os condomínios são só rateio)
        ler('anunciantes', []).forEach(function (a) { if (a && a.inicio && a.valor) out.push({ mod: 'elev', nome: a.nome, v: espalhar(a.inicio, a.meses || 1, a.valor, ano) }); });
        return;
      }
      if (!recOfMes) return;
      (m.items || []).forEach(function (item) { var v = zeros(); for (var k = 0; k < 12; k++) v[k] = r2(recOfMes(m.id, item, ano, k)); out.push({ mod: m.id, nome: item, v: v }); });
    });
    var L = ler('MGBLancar', null), av = ler('receitasAvulsas', null);
    if (L && L.receitasDoMes && av) { var porItem = {}; for (var k = 0; k < 12; k++) L.receitasDoMes(av, ano, k).forEach(function (x) { var n = L.itemReceita(x); porItem[n] = porItem[n] || zeros(); porItem[n][k] = r2(porItem[n][k] + (Number(x.valor) || 0)); });
      Object.keys(porItem).forEach(function (n) { out.push({ mod: '_avulsa', nome: n, v: porItem[n] }); }); }
    // Receita avulsa digitada direto no mês (fora de cliente). Lê o objeto sem criar chave.
    var fin = ler('fin', {}) || {}, fa = fin[ano] || {}, man = zeros(), k2;
    for (k2 = 0; k2 < 12; k2++) man[k2] = r2((fa[k2] || {}).receita);
    if (man.some(Boolean)) out.push({ mod: '_avulsa', nome: 'Receita avulsa do mês (lançada à mão)', v: man });
    // Rádio Mercadão num grupo só: o local + as lojas (grade dos Blocos e cadastro do Mercadão)
    var nomesMerc = [], N = ler('MGBNovo', null);
    try { if (N && N.ocupacaoBlocos) nomesMerc = N.ocupacaoBlocos(JSON.parse(global.localStorage.getItem('mgb_blocos_v4')) || {}).nomes || []; } catch (e) {}
    return agruparMercadao(out, nomesMerc, (ler('clientesInfo', {}) || {}).mercadao || {}, ano);
  }

  // ── Tela ─────────────────────────────────────────────────────────────────
  var st = { ano: null, funil: false, aberto: {} };
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function brl(v) { return 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function curto(v) { return Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 }); }
  function nomeMod(id) {
    if (id === '_avulsa') return 'Vendas e receitas avulsas'; if (id === 'mercadao') return 'Rádio Mercadão';
    var m = ler('MODULES', []).filter(function (x) { return x.id === id; })[0]; return m ? String(m.label || id).split('—')[0].trim() : id;
  }
  function css() {
    if (doc.getElementById('est-css')) return;
    var s = doc.createElement('style'); s.id = 'est-css';
    s.textContent =
            '#leads-esteira{display:block;padding:18px 28px 40px;font-family:"DM Sans",system-ui,sans-serif;color:#241A38;scroll-margin-top:12px}' +
      '.est-topo{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:12px}.est-sub{font-size:12.5px;color:#6B7280}' +
      '.est-seg{display:inline-flex;background:#EFEBF7;border-radius:10px;padding:3px}.est-seg button{border:0;background:transparent;font:inherit;font-weight:600;color:#6B7280;padding:6px 14px;border-radius:8px;cursor:pointer}.est-seg button.on{background:#fff;color:#4E38B2;box-shadow:0 1px 3px rgba(42,23,96,.15)}' +
      '.est-chk{display:inline-flex;gap:6px;align-items:center;font-size:13px;font-weight:500;cursor:pointer}' +
      '.est-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:14px}.est-kpi{background:#fff;border:1px solid #E4DDF1;border-radius:14px;padding:14px 16px}' +
      '.est-kpi .l{font-size:11px;text-transform:uppercase;letter-spacing:.6px;color:#6B7280;font-weight:600}.est-kpi .v{font-family:"DM Mono",ui-monospace,monospace;font-size:20px;margin-top:4px}.est-kpi .d{font-size:11.5px;color:#6B7280;margin-top:2px}' +
      '.est-card{background:#fff;border:1px solid #E4DDF1;border-radius:14px;padding:16px;margin-bottom:14px}.est-card h3{font-size:15px;margin:0 0 4px;font-weight:700}' +
      '.est-leg{display:flex;flex-wrap:wrap;gap:16px;font-size:12px;color:#6B7280;margin:6px 0 2px}.est-leg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-2px}' +
      '#leads-esteira svg text{font-family:"DM Sans",sans-serif;fill:#6B7280;font-size:11px}#leads-esteira svg .val{fill:#241A38;font-weight:600;font-size:10.5px}' +
      '.est-rolo{overflow-x:auto;border:1px solid #E4DDF1;border-radius:12px;margin-top:10px}.est-rolo table{border-collapse:collapse;width:100%;font-size:12.5px;min-width:1060px}' +
      '.est-rolo th,.est-rolo td{padding:6px 8px;text-align:right;white-space:nowrap;border-bottom:1px solid #F1EDF9}.est-rolo th{font-size:10.5px;text-transform:uppercase;letter-spacing:.5px;color:#6B7280;background:#FBFAFD}' +
      '.est-rolo th:first-child,.est-rolo td:first-child{text-align:left;position:sticky;left:0;background:#fff;min-width:220px;max-width:260px;overflow:hidden;text-overflow:ellipsis;border-right:1px solid #F1EDF9}.est-rolo th:first-child{background:#FBFAFD}' +
      '.est-rolo td.z{color:#C9C2D9}.est-rolo td.fim{box-shadow:inset -3px 0 0 #A16207}.est-rolo td.hoje,.est-rolo th.hoje{background:#F7F3FF}' +
      '.est-rolo tr.grp td,.est-rolo tr.grp td:first-child{background:#F1EDF9;font-weight:700;cursor:pointer}.est-rolo tr.tot td,.est-rolo tr.tot td:first-child{font-weight:700;background:#EFEAFB;border-top:2px solid #4E38B2}' +
      '.est-rolo tr.pend td:first-child{color:#7A5200}.est-rolo tr.prev td{color:#9D2B67}.est-rolo tr.prev td:first-child{color:#241A38}' +
      '.est-tag{display:inline-block;font-size:10px;font-weight:600;border-radius:999px;padding:1px 7px;margin-left:6px;background:#F1EDF9;color:#6B7280}.est-tag.a{background:#FFF1D6;color:#7A5200}.est-tag.r{background:#FCE7F3;color:#9D174D}' +
      '.est-nota{font-size:11.5px;color:#6B7280;margin-top:8px;line-height:1.5}#est-tip{position:fixed;pointer-events:none;background:#2A1760;color:#fff;border-radius:8px;padding:7px 10px;font-size:12px;display:none;z-index:99999;box-shadow:0 6px 18px rgba(0,0,0,.2)}' +
      '@media (max-width:640px){#leads-esteira{padding:6px 12px 30px}.est-rolo th:first-child,.est-rolo td:first-child{min-width:150px;max-width:150px}}';
    doc.head.appendChild(s);
  }
  function cels(v, marcaFim, mesHoje) {
    var fim = marcaFim ? fimNoAno(v) : -1;
    return v.map(function (x, i) { return '<td class="' + (x ? '' : 'z') + (i === fim ? ' fim' : '') + (i === mesHoje ? ' hoje' : '') + '"' + (i === fim ? ' title="Último mês do contrato"' : '') + '>' + (x ? curto(x) : '·') + '</td>'; }).join('') + '<td><b>' + curto(total(v)) + '</b></td>';
  }
  function grafico(E, usarFunil) {
    var W = 1100, H = 240, pl = 46, pb = 26, pt = 20, iw = (W - pl - 8) / 12, bw = Math.min(46, iw * 0.62);
    var pilha = E.totFechado.map(function (v, i) { return v + (usarFunil ? E.totPrevisto[i] : 0); }), max = Math.max.apply(null, pilha.concat([1]));
    var passo = Math.pow(10, Math.floor(Math.log10(max))); if (max / passo < 2.5) passo /= 2; var topo = Math.ceil(max / passo) * passo;
    var y = function (v) { return pt + (H - pt - pb) * (1 - v / topo); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block" role="img" aria-label="Receita prevista mês a mês em ' + E.ano + '">' +
      '<defs><pattern id="est-hach" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#F6C6DE"/><rect width="3" height="6" fill="#E879B0"/></pattern></defs>';
    for (var t = 0; t <= topo + 0.001; t += passo) s += '<line x1="' + pl + '" x2="' + W + '" y1="' + y(t) + '" y2="' + y(t) + '" stroke="#EDE8F5"/><text x="' + (pl - 6) + '" y="' + (y(t) + 4) + '" text-anchor="end">' + (t >= 1000 ? (t / 1000).toLocaleString('pt-BR') + ' mil' : t) + '</text>';
    E.totFechado.forEach(function (v, i) {
      var x = pl + iw * i + (iw - bw) / 2, yf = y(v), p = usarFunil ? E.totPrevisto[i] : 0, yp = y(v + p);
      if (v > 0) s += '<rect x="' + x + '" y="' + yf + '" width="' + bw + '" height="' + (y(0) - yf) + '" rx="' + (p > 0 ? 0 : 4) + '" fill="#4E38B2"/>';
      if (p > 0) s += '<rect x="' + x + '" y="' + yp + '" width="' + bw + '" height="' + Math.max(0, yf - yp - 2) + '" rx="3" fill="url(#est-hach)"/>';
      if (v + p > 0) s += '<text class="val" x="' + (x + bw / 2) + '" y="' + (yp - 5) + '" text-anchor="middle">' + curto(v + p) + '</text>';
      s += '<text x="' + (x + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + MESES[i] + '</text><rect class="est-alvo" data-i="' + i + '" x="' + (pl + iw * i) + '" y="' + pt + '" width="' + iw + '" height="' + (H - pt - pb) + '" fill="transparent"/>';
    });
    return s + '</svg>';
  }
  function desenhar() {
    var box = doc.getElementById('leads-esteira'); if (!box) return;
    var h = new Date(), hojeMes = h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0');
    if (!st.ano) st.ano = h.getMonth() === 11 ? h.getFullYear() + 1 : h.getFullYear();   // em dezembro o ano que interessa já é o próximo
    var ano = st.ano, mesHoje = ano === h.getFullYear() ? h.getMonth() : -1;
    var E = montar(ano, linhasDoHub(ano), ler('leads', []), hojeMes), uf = st.funil;
    var tf = total(E.totFechado), tp = total(E.totPrevisto), nMeses = E.totFechado.filter(Boolean).length || 1;
    var anos = [h.getFullYear() - 1, h.getFullYear(), h.getFullYear() + 1];
    var html = '<div class="est-topo"><div><div style="font-size:17px;font-weight:700">Esteira de previsão de vendas</div><div class="est-sub">Mês a mês: o que já está fechado e o que o funil pode trazer. Alimentada sozinha pelo cadastro e pelo funil.</div></div>' +
      '<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><div class="est-seg">' + anos.map(function (a) { return '<button data-ano="' + a + '" class="' + (a === ano ? 'on' : '') + '">' + a + '</button>'; }).join('') + '</div>' +
      '<label class="est-chk"><input type="checkbox" id="est-funil"' + (uf ? ' checked' : '') + '> Somar o funil aberto</label></div></div>';
    html += '<div class="est-kpis">' +
      '<div class="est-kpi"><div class="l">Fechado em ' + ano + '</div><div class="v">' + brl(tf) + '</div><div class="d">' + (E.fechadas.length + E.pendentes.length) + ' clientes na esteira</div></div>' +
      '<div class="est-kpi"><div class="l">Média por mês</div><div class="v">' + brl(tf / nMeses) + '</div><div class="d">nos ' + nMeses + ' meses com receita</div></div>' +
      '<div class="est-kpi"><div class="l">Fechado esperando cadastro</div><div class="v" style="color:#7A5200">' + brl(total(E.totPendente)) + '</div><div class="d">' + E.pendentes.length + ' do funil, já dentro do fechado</div></div>' +
      '<div class="est-kpi"><div class="l">Funil aberto (× chance)</div><div class="v" style="color:' + (uf ? '#9D2B67' : '#6B7280') + '">' + brl(tp) + '</div><div class="d">' + E.previstas.length + (E.previstas.length === 1 ? ' negócio' : ' negócios') + (uf ? '' : ' · fora da soma') + '</div></div>' +
      '<div class="est-kpi"><div class="l">Total previsto</div><div class="v">' + brl(tf + (uf ? tp : 0)) + '</div><div class="d">fechado' + (uf ? ' + funil' : '') + '</div></div></div>';
    html += '<div class="est-card"><h3>Mês a mês</h3><div class="est-leg"><span><i style="background:#4E38B2"></i>Fechado</span>' + (uf ? '<span><i style="background:repeating-linear-gradient(45deg,#E879B0 0 3px,#F6C6DE 3px 6px)"></i>Funil aberto (valor × chance)</span>' : '') + '</div>' + grafico(E, uf) + '</div>';

    var t = '<tr><th>Cliente</th>' + MESES.map(function (m, i) { return '<th class="' + (i === mesHoje ? 'hoje' : '') + '">' + m + '</th>'; }).join('') + '<th>Ano</th></tr>';
    var ordem = []; ler('MODULES', []).forEach(function (m) { ordem.push(m.id); if (m.id === 'radio') ordem.push('mercadao'); }); if (ordem.indexOf('mercadao') < 0) ordem.push('mercadao'); ordem.push('_avulsa');
    ordem.forEach(function (id) {
      var L = E.fechadas.filter(function (l) { return l.mod === id; }); if (!L.length) return;
      var sub = L.reduce(function (a, l) { return soma(a, l.v); }, zeros()), ab = st.aberto[id] !== false;
      t += '<tr class="grp" data-grp="' + id + '"><td>' + (ab ? '▾ ' : '▸ ') + esc(nomeMod(id)) + ' <span class="est-tag">' + L.length + '</span></td>' + cels(sub, false, mesHoje) + '</tr>';
      if (ab) L.sort(function (a, b) { return total(b.v) - total(a.v); }).forEach(function (l) { t += '<tr><td title="' + esc(l.nome) + '">' + esc(l.nome) + '</td>' + cels(l.v, true, mesHoje) + '</tr>'; });
    });
    if (E.pendentes.length) {
      t += '<tr class="grp" data-grp="_pend"><td>' + (st.aberto._pend !== false ? '▾ ' : '▸ ') + 'Fechado no funil, esperando cadastro <span class="est-tag a">' + E.pendentes.length + '</span></td>' + cels(E.totPendente, false, mesHoje) + '</tr>';
      if (st.aberto._pend !== false) E.pendentes.forEach(function (l) { t += '<tr class="pend"><td title="' + esc(l.nome) + '">' + esc(l.nome) + '<span class="est-tag">' + esc(nomeMod(l.mod)) + '</span>' + (l.vendedor ? '<span class="est-tag">' + esc(l.vendedor) + '</span>' : '') + '</td>' + cels(l.v, true, mesHoje) + '</tr>'; });
    }
    t += '<tr class="tot"><td>Total fechado</td>' + cels(E.totFechado, false, mesHoje) + '</tr>';
    if (uf && E.previstas.length) {
      t += '<tr class="grp" data-grp="_prev"><td>' + (st.aberto._prev !== false ? '▾ ' : '▸ ') + 'Funil aberto <span class="est-tag r">valor × chance</span></td>' + cels(E.totPrevisto, false, mesHoje) + '</tr>';
      if (st.aberto._prev !== false) E.previstas.forEach(function (l) { t += '<tr class="prev"><td title="' + esc(l.nome) + '">' + esc(l.nome) + '<span class="est-tag r">' + l.chance + '%</span>' + (l.vendedor ? '<span class="est-tag">' + esc(l.vendedor) + '</span>' : '') + '</td>' + cels(l.v, false, mesHoje) + '</tr>'; });
      t += '<tr class="tot"><td>Total previsto</td>' + cels(soma(E.totFechado, E.totPrevisto), false, mesHoje) + '</tr>';
    }
    var notas = ['A barrinha amarela marca o último mês do contrato no ano. Tarobá e Rádio Moinho são lançados mês a mês, por isso os meses futuros aparecem vazios até o lançamento.'];
    if (E.semDados.fechados.length) notas.push('Fechados no funil sem valor mensal, sem meses de contrato ou em permuta (não entram na conta): ' + E.semDados.fechados.map(esc).join(', ') + '.');
    notas.push('Funil aberto: cada lead conta pelo valor mensal × chance da etapa (Novo ' + CHANCE.novo + '%, Contatado ' + CHANCE.contatado + '%, Negociando ' + CHANCE.negociando + '%), começando no mês seguinte ao retorno marcado, por ' + MESES_PADRAO + ' meses.' +
      (E.semDados.abertos.length ? ' Ficam de fora ' + E.semDados.abertos.length + ' leads sem valor, em permuta ou de produto sem mensalidade (Tarobá, Massa, Moinho, condomínio).' : ''));
    html += '<div class="est-card"><h3>Fechado: lançamento mês a mês</h3><div class="est-sub">Clique no nome do produto para abrir ou fechar a lista.</div><div class="est-rolo"><table>' + t + '</table></div><div class="est-nota">' + notas.join('<br>') + '</div></div><div id="est-tip"></div>';
    box.innerHTML = html;

    [].forEach.call(box.querySelectorAll('[data-ano]'), function (b) { b.onclick = function () { st.ano = Number(b.getAttribute('data-ano')); desenhar(); }; });
    box.querySelector('#est-funil').onchange = function () { st.funil = this.checked; desenhar(); };
    [].forEach.call(box.querySelectorAll('tr.grp'), function (tr) { tr.onclick = function () { var k = tr.getAttribute('data-grp'); st.aberto[k] = st.aberto[k] === false; desenhar(); }; });
    var tip = box.querySelector('#est-tip');
    [].forEach.call(box.querySelectorAll('.est-alvo'), function (r) {
      r.onmousemove = function (ev) { var i = Number(r.getAttribute('data-i'));
        tip.innerHTML = '<b>' + MESES[i] + '/' + ano + '</b><br>Fechado: ' + brl(E.totFechado[i]) + (uf ? '<br>Funil: ' + brl(E.totPrevisto[i]) + '<br>Total: ' + brl(E.totFechado[i] + E.totPrevisto[i]) : '');
        tip.style.display = 'block'; tip.style.left = Math.min(ev.clientX + 14, global.innerWidth - 190) + 'px'; tip.style.top = (ev.clientY + 14) + 'px'; };
      r.onmouseleave = function () { tip.style.display = 'none'; };
    });
  }
  // A esteira mora embaixo do funil (21/12, Eder), sempre à vista e já com os dados do hub.
  function garantir() {
    var pg = doc.getElementById('page-leads'); if (!pg) return null;
    css();
    var box = doc.getElementById('leads-esteira');
    if (!box) { box = doc.createElement('div'); box.id = 'leads-esteira'; var board = doc.getElementById('leads-board'); if (board && board.parentNode === pg) pg.insertBefore(box, board.nextSibling); else pg.appendChild(box); }
    return box;
  }
  function atualizar() {
    var box = garantir(); if (!box) return;
    try { desenhar(); } catch (e) { console.error('esteira:', e); box.innerHTML = '<div class="est-card">Não consegui montar a esteira agora. Atualize a página e tente de novo.</div>'; }
  }
  // Botão do cabeçalho: rola até a esteira. (alternar(false) é chamado ao entrar no CRM: não faz nada.)
  function alternar(forcar) {
    if (forcar === false) return;
    var box = garantir(); if (!box) return;
    if (!box.firstChild) atualizar();
    try { box.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { box.scrollIntoView(); }
  }
  // Toda vez que o funil é redesenhado (abrir o CRM, lead salvo, fechado, apagado) a esteira acompanha.
  var bl = global.buildLeads;
  if (typeof bl === 'function' && !bl.__est) {
    var nb = function () { var r = bl.apply(this, arguments); atualizar(); return r; };
    nb.__est = true; if (bl.__v2) nb.__v2 = true; global.buildLeads = nb;
  }
  regras.alternar = alternar; regras.desenhar = desenhar; regras.linhasDoHub = linhasDoHub;
  global.MGBEsteira = regras;
})(typeof window !== 'undefined' ? window : globalThis);
