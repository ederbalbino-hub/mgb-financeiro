/* Hub MGB — Início (Home) no desenho aprovado em 18/11/2026 (canvas "Hub MGB — proposta visual").
 *
 * Monta, dentro de #page-home, a tela nova: "Precisa de você hoje", Faturamento do mês, Próximo
 * faturamento, Funil (Eder), Resultado do mês (Eder), Lançar e Carteira. Usa só dados e funções que o
 * hub já tem (fatEmissoes, leads, MODULES, MGBNovo, fatAbrirFaturamento, leadsPendentes, togglePrivate).
 *
 * Os avisos especiais que já existiam (Mercadão, Vaapty, virada do Faturamento, pendências antigas,
 * Rádio Ops e a renovação por telefone do acesso.js) continuam sendo calculados pelas funções de
 * sempre: o bloco só os move para "Outros avisos" e aplica o visual novo.
 */
(function (global) {
  'use strict';
  var doc = global.document;

  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var AVISOS_NO_ROTEIRO = ['home-merc-alert', 'home-vaapty-alert', 'home-fat-pend'];   // já são etapas do Roteiro do mês da Karen
  var AVISOS_ANTIGOS = ['home-merc-alert', 'home-vaapty-alert', 'home-fat-virada', 'home-fat-pend', 'home-rops-alert'];

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function reais(v) { return 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }
  function ler(nome, padrao) { try { var v = global.eval('typeof ' + nome + "!=='undefined'?" + nome + ':undefined'); return v === undefined ? padrao : v; } catch (e) { return padrao; } }
  function usuario() { try { return (global.MGBAcesso && global.MGBAcesso.usuario && global.MGBAcesso.usuario()) || null; } catch (e) { return null; } }
  function visiveis() { return !!ler('valuesVisible', false); }

  // ── Regras puras (testadas em bot/test/inicio.test.js) ────────────────────
  function competencia(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }

  function resumoFaturamento(emissoes, comp) {
    var r = { total: 0, valor: 0, pagos: 0, pendentes: 0, vencidos: 0, semStatus: 0, vencidosNomes: [], semNota: [], erros: [] };
    Object.keys(emissoes || {}).forEach(function (k) {
      var i = k.lastIndexOf('|');
      if (i < 0 || k.slice(i + 1) !== comp) return;
      var e = emissoes[k] || {};
      if (e.status === 'erro') { r.erros.push(e.cliente || k.slice(0, i)); return; } // não foi cobrado: vira pendência, não "sem status"
      r.total++;
      r.valor += Number(e.valor) || 0;
      var pg = e.pgManual ? 'pago' : e.pg;
      if (pg === 'pago') r.pagos++;
      else if (pg === 'vencido') { r.vencidos++; r.vencidosNomes.push(e.cliente || k.slice(0, i)); }
      else if (pg === 'pendente' || pg === 'aguardando') r.pendentes++;
      else r.semStatus++;
      var esperaNota = e.modo === 'ambos' || e.modo === 'nota';
      if (esperaNota && !e.nf && e.status !== 'cancelada' && (e.paymentId || e.invoiceId)) r.semNota.push(e.cliente || k.slice(0, i));
    });
    return r;
  }

  function proximoFaturamento(hoje) {
    var alvo = new Date(hoje.getFullYear(), hoje.getMonth(), 5);
    if (hoje.getDate() > 5) alvo = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 5);
    var dias = Math.round((new Date(alvo.getFullYear(), alvo.getMonth(), alvo.getDate()) - new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())) / 86400000);
    return { data: alvo, dias: dias, comp: competencia(alvo) };
  }

  function contarFunil(lista) {
    var c = { novo: 0, contatado: 0, negociando: 0, fechado: 0, perdido: 0, semCadastro: 0 };
    (lista || []).forEach(function (l) {
      if (!l) return;
      if (c[l.estagio] !== undefined) c[l.estagio]++;
      if (l.estagio === 'fechado' && (!l.itemCriado || l.itemCriado === 'None')) c.semCadastro++;
    });
    return c;
  }

  // Boletos vencidos dos meses anteriores (até 3 meses), que o resumo do mês não mostra (27/11).
  function vencidosAnteriores(emissoes, comp, quantos) {
    var lim = quantos || 3, out = [];
    var mm = /^(\d{4})-(\d{2})$/.exec(comp || ''); if (!mm) return out;
    var ref = +mm[1] * 12 + (+mm[2] - 1);
    Object.keys(emissoes || {}).forEach(function (k) {
      var i = k.lastIndexOf('|'), c = /^(\d{4})-(\d{2})$/.exec(i < 0 ? '' : k.slice(i + 1)); if (!c) return;
      var d = ref - (+c[1] * 12 + (+c[2] - 1)); if (d < 1 || d > lim) return;
      var e = emissoes[k] || {};
      if (!e.pgManual && e.pg === 'vencido' && e.status !== 'cancelada') out.push({ cliente: e.cliente || k.slice(0, i), comp: k.slice(i + 1), valor: Number(e.valor) || 0 });
    });
    return out.sort(function (a, b) { return a.comp < b.comp ? -1 : a.comp > b.comp ? 1 : a.cliente.localeCompare(b.cliente, 'pt-BR'); });
  }

  // Cobranças de meses anteriores ainda não pagas — MESMA regra do aviso antigo da Home (fatPendAnterioresHome): qualquer
  // idade, vencido ou ainda "aguardando" (o status de mês antigo só atualiza quando alguém abre aquele mês). O Roteiro da
  // Karen usa esta lista para poder esconder o aviso antigo sem perder nada (revisor 06/12).
  function abertosAnteriores(emissoes, comp) {
    var out = [];
    Object.keys(emissoes || {}).forEach(function (k) {
      var i = k.lastIndexOf('|'), mes = i < 0 ? '' : k.slice(i + 1);
      if (!/^\d{4}-\d{2}$/.test(mes) || mes >= comp) return;
      var e = emissoes[k] || {};
      if (!e.paymentId || e.pgManual || e.pg === 'pago' || e.pg === 'cancelado' || e.status === 'cancelada') return;
      out.push({ cliente: e.cliente || k.slice(0, i).replace(/^hub-[a-z]+-/, ''), comp: mes, valor: Number(e.boleto) || Number(e.valor) || 0, vencido: e.pg === 'vencido' });
    });
    return out.sort(function (a, b) { return a.comp < b.comp ? -1 : a.comp > b.comp ? 1 : a.cliente.localeCompare(b.cliente, 'pt-BR'); });
  }

  // Promessas de pagamento (27/11): as que chegaram no dia (ou passaram) e o boleto ainda não foi pago.
  function promessasDoDia(promessas, emissoes, hojeISO) {
    var out = [];
    Object.keys(promessas || {}).forEach(function (k) {
      var p = promessas[k] || {}, e = (emissoes || {})[k] || {};
      if (!p.data || p.data > hojeISO) return;
      if (e.pgManual || e.pg === 'pago' || e.status === 'cancelada') return;
      var i = k.lastIndexOf('|');
      out.push({ cliente: p.cliente || e.cliente || k.slice(0, i), comp: k.slice(i + 1), data: p.data, atrasada: p.data < hojeISO });
    });
    return out.sort(function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; });
  }

  // Contratos enviados à Assinafy que ainda não voltaram assinados (contrato e aditivo de renovação).
  function aguardandoAssinatura(info, agora) {
    var out = [], t = (agora || new Date()).getTime();
    Object.keys(info || {}).forEach(function (mod) {
      if (mod.charAt(0) === '_') return;
      Object.keys(info[mod] || {}).forEach(function (nome) {
        var i = info[mod][nome]; if (!i || typeof i !== 'object') return;
        var pend = [];
        // assinaturaBaixa (20/12/2026): posta sozinha quando o documento não existe mais na Assinafy (404) — nunca seria assinado.
        // Não há baixa manual de propósito: a lista serve para cobrar quem falta. assinaturaFalta/Ja = nomes que a Assinafy devolve.
        if (i.assinafyDocId && !i.assinadoEm && !i.assinaturaBaixa) pend.push({ tipo: 'contrato', em: i.assinafyEnviadoEm, falta: i.assinaturaFalta, ja: i.assinaturaJa });
        if (i.aditivo && i.aditivo.docId && !i.aditivo.assinadoEm && !i.aditivo.baixa) pend.push({ tipo: 'aditivo', em: i.aditivo.enviadoEm, falta: i.aditivo.falta, ja: i.aditivo.ja });
        pend.forEach(function (p) {
          var dias = p.em ? Math.max(0, Math.floor((t - new Date(p.em).getTime()) / 86400000)) : null;
          out.push({ mod: mod, nome: nome, tipo: p.tipo, dias: dias, falta: Array.isArray(p.falta) ? p.falta : [], ja: Array.isArray(p.ja) ? p.ja : [] });
        });
      });
    });
    return out.sort(function (a, b) { return (b.dias || 0) - (a.dias || 0) || a.nome.localeCompare(b.nome, 'pt-BR'); });
  }

  function saudacao(hora) { return hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'; }

  // Roteiro do mês da Karen (02/12/2026): a rotina estabelecida, com status medido nos dados.
  // Mesmo calendário dos avisos do celular (bot/lib/pontes/avisos.js): dia 4 alíquota → dia 5 notas →
  // conferir números → cobrança todo dia → repasses na virada (janela dos avisos Mercadão/Vaapty:
  // dia ≤10 = mês anterior, dia ≥25 = mês atual). Status: 'feito' | 'fazer' | 'aguarda' | 'info'.
  // f: {dia, mesNome, fat:{total,vencidos,semNota[]}, antesN, aliquotaDoMes, merc:{janela,rotulo,enviado},
  //     vaapty:{janela,temBase,rotulo,enviado}, taroba:{lancadas,unidades}}
  function roteiroMes(f) {
    var p = [];
    p.push({ id: 'aliq', quando: 'dia 4', titulo: 'Alíquota ISS do mês', ir: 'fat',
      desc: f.aliquotaDoMes ? 'informada — as notas podem sair' : 'pedir ao Eder (as notas saem dia 5)',
      status: f.aliquotaDoMes ? 'feito' : (f.dia >= 4 ? 'fazer' : 'aguarda') });
    p.push({ id: 'notas', quando: 'dia 5', titulo: 'Emitir as notas de ' + f.mesNome, ir: 'fat',
      desc: f.fat.total ? plural(f.fat.total, 'cobrança emitida', 'cobranças emitidas') : (f.dia >= 5 ? 'nada emitido ainda — abrir o Faturamento e emitir' : 'antes: conferir clientes e valores na lista'),
      status: f.fat.total ? 'feito' : (f.dia >= 5 ? 'fazer' : 'aguarda') });
    if (f.fat.total) p.push({ id: 'semnota', quando: 'após emitir', titulo: 'Conferir os números das notas', ir: 'fat',
      desc: f.fat.semNota.length ? plural(f.fat.semNota.length, 'nota ainda sem número na prefeitura', 'notas ainda sem número na prefeitura') + ': ' + f.fat.semNota.slice(0, 4).join(', ') + (f.fat.semNota.length > 4 ? '…' : '') : 'todas as notas com número',
      status: f.fat.semNota.length ? 'fazer' : 'feito' });
    var venc = (f.fat.vencidos || 0) + (f.antesN || 0);
    var vNomes = (f.vencNomes || []).filter(Boolean);
    p.push({ id: 'cobranca', quando: 'todo dia', titulo: 'Cobrar vencidos e dar baixa', ir: f.irVenc || 'atrasados',
      desc: venc ? plural(venc, 'cobrança em aberto', 'cobranças em aberto') + (vNomes.length ? ': ' + vNomes.slice(0, 4).join(', ') + (vNomes.length > 4 ? '…' : '') : '') + ' — cobrar ou dar baixa se pagou por fora' : 'nada vencido agora',
      status: venc ? 'fazer' : 'feito' });
    if (f.merc && f.merc.janela) p.push({ id: 'merc', quando: 'virada', titulo: 'Repasse do Mercadão (' + f.merc.rotulo + ')', ir: 'card:home-merc-alert',
      desc: f.merc.enviado ? 'relatório enviado' : 'gerar e enviar o relatório ao Mercadão',
      status: f.merc.enviado ? 'feito' : 'fazer' });
    if (f.vaapty && f.vaapty.janela && f.vaapty.temBase) p.push({ id: 'vaapty', quando: 'virada', titulo: 'Repasse da Vaapty (' + f.vaapty.rotulo + ')', ir: 'card:home-vaapty-alert',
      desc: f.vaapty.enviado ? 'relatório enviado' : 'gerar e enviar o relatório à franqueadora',
      status: f.vaapty.enviado ? 'feito' : 'fazer' });
    if (f.taroba && f.taroba.unidades) p.push({ id: 'taroba', quando: 'quando fechar', titulo: 'Lançar a comissão da Tarobá', ir: 'mod:taroba',
      desc: f.taroba.lancadas ? f.taroba.lancadas + ' de ' + f.taroba.unidades + ' unidades com valor em ' + f.mesNome : 'quando a comissão fechar, lance no módulo — o cliente entra sozinho no Faturamento',
      status: f.taroba.lancadas ? 'feito' : 'info' });
    if (f.massa && f.massa.unidades) p.push({ id: 'massa', quando: 'quando fechar', titulo: 'Lançar a comissão da Rede Massa', ir: 'mod:massa',
      desc: f.massa.lancadas ? f.massa.lancadas + ' de ' + f.massa.unidades + ' emissoras com valor em ' + f.mesNome : 'quando a relação de comissão chegar, lance no módulo — a emissora entra sozinha no Faturamento',
      status: f.massa.lancadas ? 'feito' : 'info' });
    return p;
  }

  // Etapa FEITA aparece marcada no dia em que ficou pronta e some no dia seguinte (06/12, pedido do Eder:
  // a Karen via a mesma tarefa em cima e embaixo, e as já feitas continuavam na lista). `feitos` = {id: 'AAAA-MM-DD'}
  // do primeiro dia em que a etapa foi vista como feita; etapa que volta a ter o que fazer perde a data.
  function roteiroDoDia(passos, feitos, hojeISO) {
    var novo = {}, vis = [], saiu = 0;
    (passos || []).forEach(function (p) {
      if (p.status !== 'feito') { vis.push(p); return; }
      var d = (feitos || {})[p.id]; if (!d || d > hojeISO) d = hojeISO;
      novo[p.id] = d;
      if (d === hojeISO) vis.push(p); else saiu++;
    });
    return { passos: vis, feitos: novo, saiu: saiu };
  }

  var regras = { roteiroDoDia: roteiroDoDia, abertosAnteriores: abertosAnteriores, resumoFaturamento: resumoFaturamento, proximoFaturamento: proximoFaturamento, contarFunil: contarFunil, saudacao: saudacao,
    vencidosAnteriores: vencidosAnteriores, aguardandoAssinatura: aguardandoAssinatura, promessasDoDia: promessasDoDia, roteiroMes: roteiroMes };
  if (typeof module !== 'undefined' && module.exports) module.exports = regras;
  if (!doc) return;

  // ── Montagem ─────────────────────────────────────────────────────────────
  // 30/11 (Eder, referência do TikTok): cada pendência traz as ações na própria linha
  function item(cor, titulo, detalhe, botao, acao, primario, extras) {
    var bts = (botao ? '<button type="button" class="' + (primario ? 'ini-btn' : 'ini-btn ini-btn2') + '" data-ini="' + acao + '">' + botao + '</button>' : '') +
      (extras || []).map(function (x) { return '<button type="button" class="ini-btn ini-btn2" data-ini="' + x[1] + '">' + x[0] + '</button>'; }).join('');
    return '<div class="ini-item" style="border-left-color:' + cor + '"><span class="ini-ponto" style="background:' + cor + '"></span>' +
      '<div class="ini-txt"><b>' + titulo + '</b>' + (detalhe ? '<span>' + detalhe + '</span>' : '') + '</div>' +
      (bts ? '<div class="ini-acoes">' + bts + '</div>' : '') + '</div>';
  }

  function montar() {
    var raiz = doc.getElementById('inicio');
    var pg = doc.getElementById('page-home');
    if (!pg) return;
    if (!raiz) {
      raiz = doc.createElement('div');
      raiz.id = 'inicio';
      pg.insertBefore(raiz, pg.firstChild);
      raiz.addEventListener('click', clique);
    }
    doc.body.classList.add('inicio-novo');

    var u = usuario() || { nome: '', papel: '' };
    // Segue o perfil efetivo do acesso.js: "Ver como Karen" mostra o Início da Karen.
    var perfil = '';
    try { perfil = (global.MGBAcesso && global.MGBAcesso.perfil && global.MGBAcesso.perfil()) || ''; } catch (e) {}
    var eder = perfil ? perfil.indexOf('admin') === 0 : u.papel === 'admin';
    var hoje = new Date();
    var comp = competencia(hoje);
    var emissoes = ler('fatEmissoes', {});
    var fat = resumoFaturamento(emissoes, comp);
    var prox = proximoFaturamento(hoje);
    var funil = contarFunil(ler('leads', []));
    var retornos = 0;
    try { retornos = eder && typeof global.leadsPendentes === 'function' ? global.leadsPendentes().length : 0; } catch (e) { retornos = 0; }
    var ver = visiveis();
    var nomeMes = MESES[hoje.getMonth()];

    // Precisa de você hoje
    var itens = [];
    var noRoteiro = perfil === 'financeiro';   // cobrança, notas sem número e repasses já estão no Roteiro do mês
    if (fat.vencidos && !noRoteiro) itens.push(item('#B42318', plural(fat.vencidos, 'boleto de ' + nomeMes + ' vencido', 'boletos de ' + nomeMes + ' vencidos'),
      'Cobrar ou dar baixa se o cliente pagou por fora · ' + esc(fat.vencidosNomes.slice(0, 4).join(', ')) + (fat.vencidosNomes.length > 4 ? '…' : ''), 'Cobrar', 'atrasados', true, [['Caiu um Pix', 'ir:pix']]));
    if (fat.erros.length) itens.push(item('#B42318', plural(fat.erros.length, 'cobrança de ' + nomeMes + ' deu erro', 'cobranças de ' + nomeMes + ' deram erro'),
      esc(fat.erros.slice(0, 4).join(', ')) + (fat.erros.length > 4 ? '…' : '') + ' · não foi cobrado; corrija os dados e emita de novo', 'Ver', 'fat', !fat.vencidos));
    var hISO = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0') + '-' + String(hoje.getDate()).padStart(2, '0');
    var prom = promessasDoDia((ler('notaConfig', {}) || {}).promessas, emissoes, hISO);
    if (prom.length) {
      var promAtr = prom.filter(function (p) { return p.atrasada; }).length;
      itens.push(item(promAtr ? '#B42318' : '#B45309', plural(prom.length, 'promessa de pagamento para conferir', 'promessas de pagamento para conferir'),
        esc(prom.slice(0, 4).map(function (p) { return p.cliente + ' (' + (p.atrasada ? 'prometeu ' + p.data.slice(8, 10) + '/' + p.data.slice(5, 7) : 'hoje') + ')'; }).join(', ')) + (prom.length > 4 ? '…' : '') +
        ' · veja se o dinheiro caiu e dê baixa, ou cobre de novo', 'Ver boletos', 'fat:' + prom[0].comp, false, [['Caiu um Pix', 'ir:pix']]));
    }
    var antes = vencidosAnteriores(emissoes, comp, 3);
    if (antes.length && !noRoteiro) itens.push(item('#B42318', plural(antes.length, 'boleto vencido de mês anterior', 'boletos vencidos de meses anteriores'),
      esc(antes.slice(0, 4).map(function (v) { return v.cliente + ' (' + MESES[+v.comp.slice(5) - 1] + ')'; }).join(', ')) + (antes.length > 4 ? '…' : '') + ' · ainda sem pagamento no Asaas',
      'Cobrar', 'fatv:' + antes[0].comp, !fat.vencidos, [['Caiu um Pix', 'ir:pix']]));
    var assin = aguardandoAssinatura(ler('clientesInfo', {}), hoje);
    if (assin.length) itens.push(item('#B45309', plural(assin.length, 'contrato aguardando assinatura', 'contratos aguardando assinatura'),
      esc(assin.slice(0, 4).map(function (a) { return a.nome + (a.tipo === 'aditivo' ? ' (aditivo)' : '') + (a.falta.length ? ' — falta ' + a.falta.join(' e ') + ' assinar' : a.dias != null ? ' · ' + (a.dias === 1 ? '1 dia' : a.dias + ' dias') : ''); }).join('; ')) + (assin.length > 4 ? '…' : '') +
      ' · o hub confere sozinho de tempos em tempos', 'Ver lista', 'assinlista', false, [['Conferir agora', 'assin']]));
    var contas = []; try { contas = global.MGBFinanceiro && global.MGBFinanceiro.contasAvisar ? global.MGBFinanceiro.contasAvisar(hoje) : []; } catch (e) { contas = []; }
    var contasVenc = contas.filter(function (c) { return c.venc.dias <= 0; });
    if (contas.length) itens.push(item(contasVenc.length ? '#B42318' : '#B45309',
      contasVenc.length ? plural(contasVenc.length, 'conta vencida ou vencendo hoje', 'contas vencidas ou vencendo hoje') + (contas.length > contasVenc.length ? ' e ' + (contas.length - contasVenc.length) + ' na semana' : '')
        : plural(contas.length, 'conta vence esta semana', 'contas vencem esta semana'),
      esc(contas.slice(0, 4).map(function (c) { return c.titulo + ' (' + c.venc.txt + ')'; }).join(', ')) + (contas.length > 4 ? '…' : ''), 'Ver contas', 'ir:contas'));
    // Relatório da Tela Vertical do mês anterior ainda não marcado como enviado ao Jadson (desde nov/2026)
    var mA = new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1), kA = competencia(mA), rel = ler('relAjustes', {}) || {};
    var rpA = null; try { rpA = eder && global.MGBFluxos && global.MGBFluxos.repasseDoMes ? global.MGBFluxos.repasseDoMes(mA.getFullYear(), mA.getMonth()) : null; } catch (e) { rpA = null; }
    if (rpA && rpA.pendente) itens.push(item('#B42318', 'Tela Vertical fechou ' + MESES[mA.getMonth()] + ' no vermelho: quem cobriu?',
      'Faltaram ' + (ver ? esc(reais(-rpA.resultado)) : 'R$ ••••') + ' · o valor entra no investido de quem cobrir', 'Decidir', 'tvrel:' + kA, true));
    if (eder && kA >= '2026-11' && !((rel.tvEnviado || {})[kA])) itens.push(item('#4E38B2', 'Relatório da Tela Vertical de ' + MESES[mA.getMonth()] + ' para o Jadson',
      'Ainda não marcado como enviado · o painel mostra o repasse de 50% para cada sócio', 'Abrir painel', 'tvrel:' + kA));
    if (fat.semNota.length && !noRoteiro) itens.push(item('#B45309', plural(fat.semNota.length, 'nota de ' + nomeMes + ' sem número', 'notas de ' + nomeMes + ' sem número'),
      esc(fat.semNota.slice(0, 4).join(', ')) + (fat.semNota.length > 4 ? '…' : '') + ' · o boleto saiu, a nota não voltou da prefeitura', 'Conferir', 'fat'));
    if (funil.semCadastro) itens.push(item('#4E38B2', plural(funil.semCadastro, 'cliente fechado esperando cadastro', 'clientes fechados esperando cadastro'),
      eder ? 'A Karen recebe e-mail e cadastra pelo Novo cliente' : 'Entrar em contato, fechar o contrato e cadastrar pelo Novo cliente', eder ? '' : 'Cadastrar', 'novo'));
    if (retornos) itens.push(item('#4E38B2', plural(retornos, 'retorno do funil para hoje ou atrasado', 'retornos do funil para hoje ou atrasados'), 'Contatos com retorno marcado até hoje', 'Abrir funil', 'funil', !fat.vencidos));

    var h = '';
    var podeDesp = !!(global.MGBLancar && global.MGBLancar.despesa);
    h += '<header class="ini-topo"><div><span class="ini-data">' + esc(hoje.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })) + '</span>' +
      '<h1>' + saudacao(hoje.getHours()) + (u.nome ? ', ' + esc(u.nome) : '') + '</h1></div><div class="ini-topo-bt">' +
      (eder ? '<button type="button" class="ini-btn" data-ini="lead">+ Novo lead</button>' : '<button type="button" class="ini-btn" data-ini="novo">+ Novo cliente</button>') +
      (podeDesp ? '<button type="button" class="ini-btn ini-btn2" data-ini="despesa">+ Despesa</button><button type="button" class="ini-btn ini-btn2" data-ini="receita">+ Receita</button>' : '') +
      '<button type="button" class="ini-btn ini-btn2" data-ini="valores">' + (ver ? 'Ocultar valores' : 'Mostrar valores') + '</button></div></header>';

    // Resumo de tudo (cartões pequenos; só os números principais grandes)
    var v = function (x) { return ver ? esc(reais(x)) : 'R$ ••••'; };
    var cards = [];
    var barra = fat.total
      ? '<div class="ini-barra" role="img" aria-label="' + fat.pagos + ' pagos, ' + fat.pendentes + ' pendentes, ' + fat.vencidos + ' vencidos, ' + fat.semStatus + ' sem status">' +
        '<span style="flex:' + fat.pagos + ';background:#15803D"></span><span style="flex:' + fat.pendentes + ';background:#E0A458"></span>' +
        '<span style="flex:' + fat.vencidos + ';background:#B42318"></span><span style="flex:' + fat.semStatus + ';background:#CFC7E6"></span></div>' +
        '<small>' + fat.pagos + ' pagos · ' + fat.pendentes + ' abertos · ' + fat.vencidos + ' vencidos</small>'
      : '<small>nada emitido ainda</small>';
    cards.push('<button type="button" class="ini-mini" data-ini="fat"><span>Faturamento de ' + nomeMes + '</span><b>' + (ver ? esc(reais(fat.valor)) : 'R$ ••••') + '</b>' + barra + '</button>');
    cards.push('<button type="button" class="ini-mini ini-escuro" data-ini="fatprox"><span>Próximo faturamento</span><b>' + prox.data.getDate() + ' de ' + MESES[prox.data.getMonth()] + '</b><small>' +
      (prox.dias === 0 ? 'é hoje' : prox.dias === 1 ? 'amanhã' : 'daqui a ' + prox.dias + ' dias') + ' · preparar</small></button>');
    if (eder) {
      var a = hoje.getFullYear(), m = hoje.getMonth(), rec = 0, desp = 0, pes = null;
      try { rec = global.finGetRec(a, m) || 0; desp = global.finGetDesp(a, m) || 0; } catch (e) {}
      try { pes = (global.pessoalRecMes(a, m) || 0) - (global.pessoalDespMes(a, m) || 0); } catch (e) { pes = null; }
      // 01/12 (referência de vidro): minigráfico dos últimos 6 meses em cada número
      var serie = function (fn) { var o = []; for (var k = 5; k >= 0; k--) { var d = new Date(a, m - k, 1); try { o.push(Number(fn(d.getFullYear(), d.getMonth())) || 0); } catch (e) { o.push(0); } } return o; };
      var sR = serie(global.finGetRec), sD = serie(global.finGetDesp), sL = sR.map(function (x, i) { return x - sD[i]; });
      var spark = function (sr, cor) {
        var mx = Math.max.apply(null, sr), mn = Math.min.apply(null, sr), d = mx - mn || 1, W = 72, H = 22;
        var pts = sr.map(function (y, i) { return (i * W / (sr.length - 1)).toFixed(1) + ',' + (H - 2 - (y - mn) / d * (H - 4)).toFixed(1); });
        return '<svg class="ini-spark" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><polyline points="' + pts.join(' ') + '" fill="none" stroke="' + cor + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="' + pts[pts.length - 1].split(',')[0] + '" cy="' + pts[pts.length - 1].split(',')[1] + '" r="2.2" fill="' + cor + '"/></svg>';
      };
      var tend = function (sr) { var u = sr[sr.length - 1], p = sr[sr.length - 2]; if (!p) return ''; var x = Math.round((u - p) / Math.abs(p) * 100); return ' · ' + (x >= 0 ? '+' : '') + x + '% vs mês passado'; };
      cards.push('<button type="button" class="ini-mini" data-ini="ir:fin"><span>Receita · ' + nomeMes + '</span><b>' + v(rec) + '</b><small>até agora' + (ver ? tend(sR) : '') + '</small>' + spark(sR, '#15803D') + '</button>');
      cards.push('<button type="button" class="ini-mini" data-ini="ir:contas"><span>Despesa · ' + nomeMes + '</span><b>' + v(desp) + '</b><small>até agora' + (ver ? tend(sD) : '') + '</small>' + spark(sD, '#B45309') + '</button>');
      cards.push('<button type="button" class="ini-mini" data-ini="ir:fin"><span>Lucro · ' + nomeMes + '</span><b' + (ver && rec - desp < 0 ? ' class="ini-neg"' : '') + '>' + v(rec - desp) + '</b><small>receita − despesa</small>' + spark(sL, '#4E38B2') + '</button>');
      if (pes !== null) cards.push('<button type="button" class="ini-mini" data-ini="ir:caixa"><span>Saldo pessoal (só você)</span><b>' + v(pes) + '</b><small>Plano de Caixa</small></button>');
    } else {
      cards.push('<button type="button" class="ini-mini" data-ini="atrasados"><span>Boletos vencidos</span><b' + (fat.vencidos ? ' class="ini-neg"' : '') + '>' + fat.vencidos + '</b><small>de ' + nomeMes + '</small></button>');
      cards.push('<button type="button" class="ini-mini" data-ini="ir:contas"><span>Contas da semana</span><b>' + contas.length + '</b><small>' + (contasVenc.length ? contasVenc.length + ' vencida(s)' : 'em dia') + '</small></button>');
    }
    h += '<section class="ini-resumo" aria-label="Resumo">' + cards.join('') + '</section>';
    if (eder) {
      var est = [['Novo', funil.novo, '#8C7BD6'], ['Contatado', funil.contatado, '#6C55DB'], ['Negociando', funil.negociando, '#4E38B2'], ['Fechado', funil.fechado, '#15803D'], ['Perdido', funil.perdido, '#CFC7E6']];
      h += '<button type="button" class="ini-funil-faixa" data-ini="funil"><span class="ini-funil-t">Funil de vendas</span>' +
        est.map(function (e) { return '<span class="ini-funil-e"><i style="background:' + e[2] + '"></i>' + e[0] + ' <b>' + e[1] + '</b></span>'; }).join('') + '<span class="ini-funil-ir">Abrir ›</span></button>';
      // Rede no ar (18/12, Eder: "precisa ter esses dados à vista, no início do hub, para eu saber quantos de cada produto temos").
      // Mesma conta do relatório da Vaapty (mgbRedeNumeros): licenças de cada unidade + telas da Tela Vertical. Refaz a cada abertura do Início.
      try {
        var rn = global.mgbRedeNumeros(hoje.getFullYear(), hoje.getMonth());
        if (rn && rn.total) {
          var pr = [['Rádio Interna', rn.radio, '#D97706'], ['TV Interna', rn.tv - rn.vaapty, '#2563EB'], ['TV Vaapty', rn.vaapty, '#D6367F'], ['Tela Vertical', rn.telas, '#16294F']];
          h += '<div class="ini-funil-faixa ini-rede" style="cursor:default" aria-label="Rede no ar"><span class="ini-funil-t">Rede no ar</span>' +
            pr.map(function (e) { return '<span class="ini-funil-e"><i style="background:' + e[2] + '"></i>' + e[0] + ' <b>' + e[1] + '</b></span>'; }).join('') +
            '<span class="ini-funil-e" style="color:#5D5868">' + rn.condos + ' condomínios</span>' +
            '<span class="ini-funil-ir" style="color:#241A38;font-weight:700">Total ' + rn.total + ' pontos' + (rn.cresceu ? ' · +' + (rn.pontos - rn.pontosAntes) + ' desde ' + esc(rn.rotAntes) : '') + '</span></div>';
        }
      } catch (e) {}
      // Gráfico do ano (01/12, ECharts): receita × despesa × lucro, 12 meses
      h += '<section class="ini-card ini-grafico" aria-labelledby="ini-graf-t"><div class="ini-cab"><h2 id="ini-graf-t">Receita × despesa — últimos 12 meses</h2>' +
        '<span>' + (ver ? 'passa o mouse para os valores' : '') + '</span></div>' +
        (ver ? '<div id="ini-graf" role="img" aria-label="Gráfico de receita, despesa e lucro dos últimos 12 meses"></div>'
             : '<p class="ini-vazio">🔒 Clique em "Mostrar valores" para ver o gráfico.</p>') + '</section>';
    }

    // Roteiro do mês (só no Início da Karen — perfil financeiro; "Ver como Karen" também mostra)
    if (perfil === 'financeiro') {
      var nc = ler('notaConfig', {}) || {};
      var jan = (function () { var a = hoje.getFullYear(), m = hoje.getMonth(), d = hoje.getDate();
        if (d <= 10) { m--; if (m < 0) { m = 11; a--; } return { janela: true, ano: a, mes: m }; }
        if (d >= 25) return { janela: true, ano: a, mes: m };
        return { janela: false }; })();
      var kJan = jan.janela ? jan.ano + '-' + String(jan.mes + 1).padStart(2, '0') : '';
      var mercC = null, vaapC = null, vaapR = null;
      try { mercC = typeof global.mercCfg === 'function' ? global.mercCfg() : null; } catch (e) {}
      try { vaapC = typeof global.vaaptyCfg === 'function' ? global.vaaptyCfg() : null; } catch (e) {}
      try { vaapR = jan.janela && typeof global.vaaptyRepasseMes === 'function' ? global.vaaptyRepasseMes(jan.ano, jan.mes) : null; } catch (e) {}
      var tarM = (ler('MODULES', []) || []).filter(function (x) { return x.id === 'taroba'; })[0];
      var tarL = 0, tarU = tarM ? (tarM.items || []).length : 0;
      try { if (tarM && typeof global.recOfMes === 'function') tarM.items.forEach(function (i) { if (Number(global.recOfMes('taroba', i, hoje.getFullYear(), hoje.getMonth())) > 0) tarL++; }); } catch (e) {}
      var masM = (ler('MODULES', []) || []).filter(function (x) { return x.id === 'massa'; })[0];
      var masL = 0, masU = masM ? (masM.items || []).length : 0;
      try { if (masM && typeof global.recOfMes === 'function') masM.items.forEach(function (i) { if (Number(global.recOfMes('massa', i, hoje.getFullYear(), hoje.getMonth())) > 0) masL++; }); } catch (e) {}
      var abertos = abertosAnteriores(emissoes, comp);
      var rotTodos = roteiroMes({ dia: hoje.getDate(), mesNome: nomeMes, fat: fat, antesN: abertos.length,
        vencNomes: (fat.vencidosNomes || []).concat(abertos.map(function (v) { return v.cliente + ' (' + MESES[+v.comp.slice(5) - 1] + (v.comp.slice(0, 4) !== String(hoje.getFullYear()) ? '/' + v.comp.slice(2, 4) : '') + ')'; })),
        irVenc: !fat.vencidos && abertos.length ? 'fatmes:' + abertos[0].comp : 'atrasados',
        aliquotaDoMes: nc.aliquotaMes != null && nc.atualizadaEm === comp,
        merc: { janela: jan.janela && !!mercC, rotulo: jan.janela ? MESES[jan.mes] : '', enviado: !!(mercC && (mercC.enviado || {})[kJan]) },
        vaapty: { janela: jan.janela && !!vaapC, temBase: !!(vaapR && vaapR.base), rotulo: jan.janela ? MESES[jan.mes] : '', enviado: !!(vaapC && (vaapC.enviado || {})[kJan]) },
        taroba: { lancadas: tarL, unidades: tarU }, massa: { lancadas: masL, unidades: masU } });
      var K_ROT = 'mgb_roteiro_feitos', rotFeitos = {};
      try { rotFeitos = JSON.parse(global.localStorage.getItem(K_ROT) || '{}') || {}; } catch (e) { rotFeitos = {}; }
      var rotDia = roteiroDoDia(rotTodos, rotFeitos, hISO), rot = rotDia.passos;
      // Só grava as datas com os dados REAIS carregados: antes da carga tudo parece "a fazer" e as datas seriam apagadas
      // (a etapa feita voltaria a aparecer todo dia).
      if (ler('_cargaSheetsOk', false)) { try { global.localStorage.setItem(K_ROT, JSON.stringify(rotDia.feitos)); } catch (e) {} }
      var nFazer = rot.filter(function (x) { return x.status === 'fazer'; }).length;
      var IC = { feito: '✓', fazer: '●', aguarda: '○', info: '○' };
      h += '<section class="ini-card ini-roteiro" aria-labelledby="ini-rot"><div class="ini-cab"><h2 id="ini-rot">Roteiro do mês</h2><span>' +
        (nFazer ? plural(nFazer, 'coisa pra fazer agora', 'coisas pra fazer agora') : 'em dia — acompanhe o calendário') + '</span></div>' +
        rot.map(function (x) {
          return '<button type="button" class="ini-rot-l ini-rot-' + x.status + '" data-ini="' + x.ir + '">' +
            '<span class="ini-rot-s" aria-hidden="true">' + IC[x.status] + '</span>' +
            '<span class="ini-rot-q">' + esc(x.quando) + '</span>' +
            '<span class="ini-rot-t"><b>' + esc(x.titulo) + '</b><small>' + (x.status === 'feito' ? 'feito hoje · ' : '') + esc(x.desc) + '</small></span></button>';
        }).join('') + (rot.length ? '' : '<p class="ini-vazio">Tudo feito por aqui.</p>') +
        (rotDia.saiu ? '<p class="ini-nota">' + plural(rotDia.saiu, 'etapa já concluída saiu da lista', 'etapas já concluídas saíram da lista') + '.</p>' : '') + '</section>';
    }

    // Esperando por você — 08/12 (Eder): em CARDS (a lista em linhas "não estava bom"), abaixo da Carteira, com sino.
    var SINO = '<svg class="ini-sino" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';
    var hPend = '<section class="ini-avisos-sec" aria-labelledby="ini-pend"><div class="ini-cab"><h2 class="ini-h2" id="ini-pend">' + SINO + 'Esperando por você' +
      (itens.length ? '<span class="ini-sino-n">' + itens.length + '</span>' : '') + '</h2><span>' +
      (itens.length ? plural(itens.length, 'assunto', 'assuntos') : 'tudo em dia') + '</span></div>' +
      (itens.length ? '<div class="ini-avisos">' + itens.join('') + '</div>' : '<p class="ini-vazio">Nada pendente agora.</p>') +
      (eder && funil.semCadastro ? '<p class="ini-nota">' + (funil.semCadastro === funil.fechado ? (funil.fechado === 1 ? 'O cliente fechado ainda espera' : 'Os ' + funil.fechado + ' clientes fechados ainda esperam') : funil.semCadastro + ' dos ' + funil.fechado + ' clientes fechados ainda ' + (funil.semCadastro === 1 ? 'espera' : 'esperam')) + ' a Karen cadastrar.</p>' : '') +
      '<div id="ini-renov"></div><div id="ini-outros"></div></section>';

    // Acesso rápido (compacto: ícone e nome)
    var atalhos = ATALHOS.filter(function (a) { var n = doc.getElementById(a.nav); return n && !n.hasAttribute('data-mgb-bloq'); });
    if (atalhos.length) {
      h += '<section aria-labelledby="ini-rapido"><h2 class="ini-h2" id="ini-rapido">Acesso rápido</h2><div class="ini-rapido">' +
        atalhos.map(function (a) {
          var n = doc.getElementById(a.nav), ico = n && n.querySelector('svg') ? n.querySelector('svg').outerHTML : '';
          return '<button type="button" data-ini="ir:' + a.id + '" title="' + esc(a.desc) + '"><span class="ini-rapido-ico" aria-hidden="true">' + ico + '</span><b>' + a.nome + '</b></button>';
        }).join('') + '</div></section>';
    }

    // Carteira (linha de chips)
    var mods = ler('MODULES', []) || [];
    if (mods.length) {
      h += '<section aria-labelledby="ini-cart"><h2 class="ini-h2" id="ini-cart">Carteira</h2><div class="ini-carteira">' +
        mods.filter(function (md) { return (md.items || []).length; }).map(function (md) {
          return '<button type="button" data-ini="mod:' + esc(md.id) + '"><b>' + md.items.length + '</b><span>' + esc(md.label) + '</span></button>';
        }).join('') + '</div></section>';
    }
    h += hPend;

    raiz.innerHTML = h;
    trazerAvisos();
    try { desenharGrafico(); } catch (e) { console.error('inicio gráfico:', e); }
  }

  // Move os avisos que já existiam (e o da renovação, do acesso.js) para dentro do Início novo.
  function trazerAvisos() {
    var outros = doc.getElementById('ini-outros');
    if (!outros) return;
    var dup = false; try { dup = !!(global.MGBAcesso && global.MGBAcesso.perfil && global.MGBAcesso.perfil() === 'financeiro'); } catch (e) {}
    AVISOS_ANTIGOS.forEach(function (id) {
      var el = doc.getElementById(id);
      if (el && el.parentNode !== outros) outros.appendChild(el);
      if (el) { if (dup && AVISOS_NO_ROTEIRO.indexOf(id) > -1) el.setAttribute('data-ini-dup', ''); else el.removeAttribute('data-ini-dup'); }
    });
    var renov = doc.getElementById('mgb-renov');
    var slot = doc.getElementById('ini-renov');
    if (renov && slot && renov.parentNode !== slot) slot.appendChild(renov);
  }

  // ── ECharts (Apache-2.0) carregado só quando o gráfico vai aparecer ──────
  var _ecCarregando = null, _grafInst = null;
  function comEcharts(cb) {
    if (global.echarts) return cb();
    if (!_ecCarregando) {
      _ecCarregando = new Promise(function (res) {
        var s = doc.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.min.js';
        s.onload = res; s.onerror = res;
        doc.head.appendChild(s);
      });
    }
    _ecCarregando.then(function () { if (global.echarts) cb(); });
  }
  function desenharGrafico() {
    var el = doc.getElementById('ini-graf');
    if (!el) return;
    comEcharts(function () {
      var el2 = doc.getElementById('ini-graf'); if (!el2) return;   // trocou de tela enquanto carregava
      var hoje = new Date(), MM = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
      var cats = [], recS = [], despS = [], lucS = [];
      for (var i = 11; i >= 0; i--) {
        var d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
        var r2 = 0, d2 = 0;
        try { r2 = global.finGetRec(d.getFullYear(), d.getMonth()) || 0; } catch (e) {}
        try { d2 = global.finGetDesp(d.getFullYear(), d.getMonth()) || 0; } catch (e) {}
        cats.push(MM[d.getMonth()] + (d.getMonth() === 0 || (cats.length === 0) ? '/' + String(d.getFullYear()).slice(2) : ''));
        recS.push(Math.round(r2 * 100) / 100); despS.push(Math.round(d2 * 100) / 100); lucS.push(Math.round((r2 - d2) * 100) / 100);
      }
      try { if (_grafInst) { _grafInst.dispose(); _grafInst = null; } } catch (e) {}
      _grafInst = global.echarts.init(el2, null, { renderer: 'canvas' });
      var fmt = function (v2) { return 'R$ ' + Number(v2 || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 }); };
      _grafInst.setOption({
        aria: { enabled: true },
        textStyle: { fontFamily: '"DM Sans", system-ui, sans-serif' },
        grid: { left: 8, right: 8, top: 34, bottom: 4, containLabel: true },
        legend: { top: 0, left: 0, itemWidth: 14, itemHeight: 9, textStyle: { color: '#5D5868', fontSize: 12 } },
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' },
          valueFormatter: function (v2) { return 'R$ ' + Number(v2 || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 }); } },
        xAxis: { type: 'category', data: cats, axisTick: { show: false }, axisLine: { lineStyle: { color: '#E4DFF0' } }, axisLabel: { color: '#8A8499', fontSize: 11.5 } },
        yAxis: { type: 'value', splitLine: { lineStyle: { color: '#F0EDF8' } }, axisLabel: { color: '#8A8499', fontSize: 11, formatter: function (v2) { return v2 >= 1000 || v2 <= -1000 ? 'R$ ' + Math.round(v2 / 1000) + ' mil' : fmt(v2); } } },
        series: [
          { name: 'Receita', type: 'bar', data: recS, itemStyle: { color: '#15803D', borderRadius: [4, 4, 0, 0] }, barMaxWidth: 20 },
          { name: 'Despesa', type: 'bar', data: despS, itemStyle: { color: '#D97745', borderRadius: [4, 4, 0, 0] }, barMaxWidth: 20 },
          { name: 'Lucro', type: 'line', data: lucS, smooth: true, symbol: 'circle', symbolSize: 6,
            itemStyle: { color: '#4E38B2' }, lineStyle: { width: 2.5, color: '#4E38B2' },
            markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: '#CFC7E6', type: 'dashed' }, data: [{ yAxis: 0 }] } }
        ]
      });
    });
  }
  var _grafResize = null;
  global.addEventListener('resize', function () {
    clearTimeout(_grafResize);
    _grafResize = setTimeout(function () { try { if (_grafInst) _grafInst.resize(); } catch (e) {} }, 150);
  });

  var ATALHOS = [
    { id: 'fat', nav: 'nav-contabilidade', nome: 'Faturamento', desc: 'dia 5, notas e boletos', ir: function () { global.fatAbrirFaturamento(); } },
    { id: 'cobranca', nav: 'nav-relatorios', nome: 'Repasses e relatórios', desc: 'repasses, prestação de contas', ir: function () { global.goPage('relatorios'); } },
    { id: 'pix', nav: 'nav-contabilidade', nome: 'Caiu um Pix', desc: 'de quem é e dar baixa', ir: function () { if (global.MGBFluxos && global.MGBFluxos.abrirBaixaPix) global.MGBFluxos.abrirBaixaPix(); } },
    { id: 'atrasados', nav: 'nav-contabilidade', nome: 'Cobrar atrasados', desc: 'boletos vencidos', ir: function () { if (global.MGBFaturamento && global.MGBFaturamento.abrirFiltro) global.MGBFaturamento.abrirFiltro('vencido'); else global.fatAbrirFaturamento(); } },
    { id: 'fin', nav: 'nav-custos', nome: 'Financeiro', desc: 'resumo do mês e módulos', ir: function () { global.goPage('overview'); try { global.switchOvTab('visao'); } catch (e) {} } },
    { id: 'contas', nav: 'nav-custos', nome: 'Contas do mês', desc: 'o que pagar e o que já foi pago', ir: function () { global.goPage('overview'); global.switchOvTab('desp'); } },
    { id: 'caixa', nav: 'nav-pessoal', nome: 'Plano de Caixa', desc: 'caixa e pessoal', ir: function () { global.goPage('planocaixa'); } },
    { id: 'funil', nav: 'nav-leads', nome: 'Funil de vendas', desc: 'leads e retornos', ir: function () { global.goPage('leads'); } },
    { id: 'clientes', nav: 'nav-clientes', nome: 'Clientes', desc: 'ficha de cada cliente e contratos', ir: function () { global.goPage('clientes'); } },
    { id: 'tv', nav: 'nav-telavertical', nome: 'Tela Vertical', desc: 'condomínios, anunciantes, sócios', ir: function () { global.goOperacional('telavertical'); } },
    { id: 'moinho', nav: 'nav-radioops', nome: 'Rádio Moinho', desc: 'campanhas e resumo', ir: function () { global.goPage('radioops'); } },
    { id: 'ferr', nav: 'nav-ferramentas', nome: 'Ferramentas', desc: 'PDF, imagem, QR, etiquetas', ir: function () { global.goPage('ferramentas'); } },
  ];

  function clique(ev) {
    var b = ev.target.closest('[data-ini]');
    if (!b) return;
    var acao = b.getAttribute('data-ini');
    var hoje = new Date();
    try {
      if (acao === 'valores') global.togglePrivate();
      else if (acao === 'fat') global.fatAbrirFaturamento(competencia(hoje));
      else if (acao === 'fatprox') global.fatAbrirFaturamento(proximoFaturamento(hoje).comp);
      else if (acao.indexOf('tvrel:') === 0) { try { global.eval("tvpMes='" + acao.slice(6).replace(/[^0-9-]/g, '') + "'"); } catch (e) {} global.goOperacional('telavertical', 'tvpainel'); }
      else if (acao === 'atrasados') { if (global.MGBFaturamento && global.MGBFaturamento.abrirFiltro) global.MGBFaturamento.abrirFiltro('vencido', competencia(hoje)); else global.fatAbrirFaturamento(competencia(hoje)); }
      else if (acao.indexOf('fatv:') === 0) { if (global.MGBFaturamento && global.MGBFaturamento.abrirFiltro) global.MGBFaturamento.abrirFiltro('vencido', acao.slice(5)); else global.fatAbrirFaturamento(acao.slice(5)); }
      else if (acao.indexOf('fat:') === 0) global.fatAbrirFaturamento(acao.slice(4));
      else if (acao === 'novo') {                       // um só esperando cadastro: abre direto o cadastro dele
        var pend = global.MGBNovo.pendentesCadastro ? global.MGBNovo.pendentesCadastro() : [];
        if (pend.length === 1 && global.MGBNovo.abrirLead) global.MGBNovo.abrirLead(pend[0].id); else global.MGBNovo.abrir();
      }
      else if (acao === 'assinlista') { if (global.MGBFluxos && global.MGBFluxos.abrirListaAssinaturas) global.MGBFluxos.abrirListaAssinaturas(); }
      else if (acao === 'assin') {
        b.disabled = true; b.textContent = 'Conferindo…';
        var fim = function (n) { b.disabled = false; b.textContent = n ? (n === 1 ? '1 assinado' : n + ' assinados') : 'Nenhum novo'; setTimeout(function () { try { montar(); } catch (e) {} }, n ? 400 : 2500); };
        Promise.resolve(global.mgbConferirAssinaturas ? global.mgbConferirAssinaturas() : 0).then(fim, function () { fim(0); });
      }
      else if (acao === 'funil') global.goPage('leads');
      else if (acao === 'lead') { global.goPage('leads'); setTimeout(function () { try { global.openLeadModal(); } catch (e) {} }, 150); }
      else if (acao === 'despesa') global.MGBLancar.despesa();
      else if (acao === 'receita') global.MGBLancar.receita();
      else if (acao.indexOf('mod:') === 0) global.drillMod(acao.slice(4));
      else if (acao.indexOf('card:') === 0) { var cd = doc.getElementById(acao.slice(5)); if (cd && typeof cd.onclick === 'function') cd.onclick(); else global.goPage('relatorios'); }
      else if (acao.indexOf('fatmes:') === 0) global.fatAbrirFaturamento(acao.slice(7));
      else if (acao.indexOf('ir:') === 0) { var at = ATALHOS.filter(function (x) { return x.id === acao.slice(3); })[0]; if (at) at.ir(); }
    } catch (e) { console.error('inicio:', acao, e); }
  }

  function estilos() {
    if (doc.getElementById('inicio-css')) return;
    var s = doc.createElement('style');
    s.id = 'inicio-css';
    s.textContent =
      'body.inicio-novo #page-home .home-page{position:absolute!important;left:-99999px!important;top:0;width:1px;height:1px;overflow:hidden}' +
      '#inicio{box-sizing:border-box;max-width:960px;margin:0 auto;padding:36px 28px 64px;display:flex;flex-direction:column;gap:26px;font-family:"DM Sans",system-ui,sans-serif;color:#241A38}' +
      '#inicio h1{margin:2px 0 0;font-size:32px;font-weight:700;letter-spacing:-.01em}#inicio h2{margin:0;font-size:20px;font-weight:700}' +
      '#inicio .ini-h2{margin:0 0 12px;font-size:18px}' +
      '.ini-topo{display:flex;flex-wrap:wrap;gap:16px;align-items:flex-end;justify-content:space-between}.ini-data{font-size:14px;color:#5D5868}' +
      '.ini-card{background:#fff;border:1px solid #E4DFF0;border-radius:18px;padding:22px 24px;display:flex;flex-direction:column;gap:10px;box-sizing:border-box}' +
      '.ini-escuro{background:#2A1760;border-color:#2A1760;color:#fff}.ini-escuro .ini-sub{color:#D9D2F2}' +
      '.ini-cab{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:4px}.ini-cab>span{font-size:14px;color:#5D5868}' +
      '.ini-avisos{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}' +
      '.ini-item{display:flex;flex-direction:column;gap:12px;padding:16px 18px;background:#fff;border:1px solid #E4DFF0;border-left:5px solid #4E38B2;border-radius:14px;min-width:0}' +
      '.ini-item .ini-ponto{display:none}.ini-item .ini-acoes{margin-top:auto}' +
      '#inicio .ini-avisos-sec .ini-h2{display:flex;align-items:center;gap:8px;margin:0}.ini-avisos-sec .ini-cab{margin-bottom:12px;align-items:center}' +
      '.ini-sino{flex:none;color:#4E38B2}.ini-sino-n{background:#B42318;color:#fff;font:700 12px "DM Sans",system-ui,sans-serif;border-radius:999px;padding:2px 8px;letter-spacing:0}' +
      '.ini-avisos-sec .ini-nota{margin-top:12px}' +
      '.ini-ponto{width:10px;height:10px;border-radius:50%;flex:none}.ini-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}' +
      '.ini-txt b{font-size:16px}.ini-txt span{font-size:14px;color:#5D5868}' +
      '.ini-btn{min-height:44px;padding:0 16px;border:0;border-radius:10px;background:#4E38B2;color:#fff;font:700 14px "DM Sans",system-ui,sans-serif;cursor:pointer;flex:none}' +
      '.ini-btn:hover{background:#2A1760}.ini-btn2{background:#fff;color:#2A1760;border:1px solid #CFC7E6}.ini-btn2:hover{background:#ECE8FA}' +
      '.ini-btn-claro{align-self:flex-start;background:#fff;color:#2A1760;margin-top:6px}.ini-btn-claro:hover{background:#ECE8FA}' +
      '.ini-btn:focus-visible,.ini-atalho:focus-visible,.ini-carteira button:focus-visible,.ini-link:focus-visible{outline:3px solid #6C55DB;outline-offset:2px}' +
      '.ini-link{background:none;border:0;color:#4E38B2;font:600 14px "DM Sans",system-ui,sans-serif;cursor:pointer;text-decoration:underline}' +
      '.ini-vazio{margin:0;padding:12px 0 2px;font-size:15px;color:#5D5868}.ini-nota{margin:4px 0 0;font-size:14px;color:#5D5868;background:#F6F4FA;border-radius:10px;padding:12px 14px}' +
      // Roteiro do mês (Karen)
      '.ini-roteiro .ini-rot-l{display:flex;align-items:center;gap:12px;width:100%;border:0;background:none;text-align:left;padding:11px 6px;border-radius:12px;cursor:pointer;font-family:inherit}' +
      '.ini-roteiro .ini-rot-l:hover{background:#F6F4FA}.ini-roteiro .ini-rot-l+.ini-rot-l{border-top:1px solid #EFECF6}' +
      '.ini-rot-s{flex:none;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800}' +
      '.ini-rot-feito .ini-rot-s{background:#E7F4EC;color:#15803D}.ini-rot-fazer .ini-rot-s{background:#FDEDD3;color:#B45309}' +
      '.ini-rot-aguarda .ini-rot-s,.ini-rot-info .ini-rot-s{background:#F1EFF8;color:#8A8496}' +
      '.ini-rot-q{flex:none;width:86px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#8A8496}' +
      '.ini-rot-t{display:flex;flex-direction:column;gap:1px;min-width:0}.ini-rot-t b{font-size:15px;color:#2A1760}.ini-rot-t small{font-size:13px;color:#5D5868}' +
      '.ini-rot-fazer .ini-rot-t b{color:#8A3B0B}.ini-rot-aguarda .ini-rot-t b,.ini-rot-info .ini-rot-t b{font-weight:600;color:#5D5868}' +
      '@media(max-width:700px){.ini-rot-q{width:64px}}' +
      '.ini-duas{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}' +
      '.ini-valor{font-size:30px;font-weight:700;letter-spacing:.02em}.ini-sub{font-size:13px;color:#5D5868}' +
      '.ini-barra{display:flex;height:12px;border-radius:999px;overflow:hidden;gap:2px;margin-top:6px}' +
      '.ini-legenda{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 16px;font-size:14px}.ini-legenda span{display:flex;align-items:center;gap:8px}.ini-legenda i{width:10px;height:10px;border-radius:3px}' +
      '.ini-funil{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}.ini-funil div{display:flex;flex-direction:column;gap:6px}' +
      '.ini-funil span{font-size:13px;font-weight:600;color:#5D5868}.ini-funil b{font-size:28px}.ini-funil i{height:8px;border-radius:999px}' +
      '.ini-numeros{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.ini-numeros b{font-size:24px}' +
      '.ini-rapido{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:12px}' +
      '.ini-rapido button{all:unset;box-sizing:border-box;cursor:pointer;min-height:112px;padding:16px;border:1px solid #E4DFF0;border-radius:16px;background:#fff;display:flex;flex-direction:column;gap:4px;color:#241A38;font-family:"DM Sans",system-ui,sans-serif}' +
      '.ini-rapido button:hover{border-color:#CFC7E6;background:#FBFAFE}.ini-rapido button:focus-visible{outline:3px solid #6C55DB;outline-offset:2px}' +
      '.ini-rapido b{font-size:16px}.ini-rapido button>span:last-child{font-size:13.5px;color:#5D5868}' +
      '.ini-rapido-ico{width:40px;height:40px;border-radius:12px;background:#ECE8FA;color:#4E38B2;display:flex;align-items:center;justify-content:center;margin-bottom:6px}.ini-rapido-ico svg{width:22px;height:22px;opacity:1}' +
      '.ini-atalhos{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}' +
      '.ini-atalho{min-height:64px;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:2px;padding:10px 18px;border-radius:14px;border:1px solid #E4DFF0;background:#fff;color:#241A38;font-family:"DM Sans",system-ui,sans-serif;cursor:pointer;text-align:left}' +
      '.ini-atalho b{font-size:16px}.ini-atalho span{font-size:13px;color:#5D5868}.ini-atalho:hover{border-color:#4E38B2}' +
      '.ini-atalho1{background:#4E38B2;border-color:#4E38B2;color:#fff}.ini-atalho1 span{color:#D9D2F2}.ini-atalho1:hover{background:#2A1760}' +
      '.ini-carteira{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));padding:0;gap:0}' +
      '.ini-carteira button{all:unset;cursor:pointer;padding:18px 20px;display:flex;flex-direction:column;gap:4px;border-right:1px solid #EFEBF7}' +
      '.ini-carteira b{font-size:26px}.ini-carteira span{font-size:14px;color:#5D5868}.ini-carteira button:hover{background:#F6F4FA}' +
      '#ini-outros>[data-ini-dup]{display:none!important}' +
      '#ini-outros>div,#ini-renov>section{margin:10px 0 0!important;background:#fff!important;border:1px solid #E4DFF0!important;border-left:0!important;border-radius:12px!important;color:#241A38!important;box-shadow:none!important;font-family:"DM Sans",system-ui,sans-serif!important}' +
      // 27/11 (usabilidade): no celular, "Precisa de você hoje" e o faturamento vêm antes dos atalhos (antes ficavam abaixo da primeira tela)
      '@media (max-width:640px){#inicio{display:flex;flex-direction:column}#inicio>*{order:4}#inicio>.ini-topo{order:0}#inicio>[aria-labelledby="ini-pend"]{order:1}#inicio>.ini-duas{order:2}#inicio>[aria-labelledby="ini-rapido"]{order:3}}' +
      // 30/11 (Eder): compacto, resumo de tudo no topo e ações na própria linha
      '#inicio{max-width:1180px;padding:18px 24px 40px;gap:14px}#inicio h1{font-size:22px}#inicio h2{font-size:16px}#inicio .ini-h2{font-size:14px;margin:0 0 8px;color:#5D5868;text-transform:uppercase;letter-spacing:.05em}' +
      '.ini-data{font-size:13px}.ini-topo{align-items:center}.ini-topo-bt{display:flex;flex-wrap:wrap;gap:6px}.ini-topo-bt .ini-btn{min-height:36px;padding:0 12px;font-size:13px}' +
      '.ini-resumo{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px}' +
      '.ini-mini{all:unset;box-sizing:border-box;cursor:pointer;background:#fff;border:1px solid #E4DFF0;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:3px;font-family:"DM Sans",system-ui,sans-serif;color:#241A38;min-width:0}' +
      '.ini-mini:hover{border-color:#CFC7E6}.ini-mini:focus-visible,.ini-funil-faixa:focus-visible{outline:3px solid #6C55DB;outline-offset:2px}' +
      '.ini-mini>span{font-size:12.5px;color:#5D5868;font-weight:600}.ini-mini>b{font:600 19px "DM Mono",ui-monospace,monospace;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ini-mini>small{font-size:12px;color:#5D5868}' +
      '.ini-mini.ini-escuro{background:#2A1760;border-color:#2A1760;color:#fff}.ini-mini.ini-escuro>span,.ini-mini.ini-escuro>small{color:#D9D2F2}.ini-mini.ini-escuro>b{font-family:"DM Sans",system-ui,sans-serif;font-weight:700}' +
      '.ini-mini .ini-barra{height:6px;margin:2px 0 0}.ini-neg{color:#B42318}' +
      '.ini-mini{position:relative}.ini-spark{position:absolute;right:10px;bottom:9px;width:54px;height:18px;opacity:.9}.ini-mini:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(42,23,96,.12)}.ini-mini{transition:transform .2s cubic-bezier(.3,.8,.3,1),box-shadow .2s}' +
      '.ini-grafico #ini-graf{height:260px;width:100%}' +
      '@media (max-width:640px){.ini-grafico #ini-graf{height:210px}}' +
      '.ini-funil-faixa{all:unset;box-sizing:border-box;cursor:pointer;display:flex;flex-wrap:wrap;align-items:center;gap:6px 16px;background:#fff;border:1px solid #E4DFF0;border-radius:12px;padding:9px 14px;font:500 13.5px "DM Sans",system-ui,sans-serif;color:#3A3446}' +
      '.ini-funil-t{font-weight:700;color:#241A38}.ini-funil-e{display:inline-flex;align-items:center;gap:6px}.ini-funil-e i{width:8px;height:8px;border-radius:50%}.ini-funil-e b{font-family:"DM Mono",ui-monospace,monospace}.ini-funil-ir{margin-left:auto;color:#4E38B2;font-weight:700}' +
      '#inicio .ini-card{padding:12px 16px;border-radius:14px;gap:4px}' +
      '.ini-item{padding:14px 16px;gap:10px}.ini-txt b{font-size:14.5px}.ini-txt span{font-size:13px}' +
      '.ini-acoes{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-start;flex:none}.ini-acoes .ini-btn{min-height:34px;padding:0 12px;font-size:13px;border-radius:8px}' +
      '.ini-rapido{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}' +
      '.ini-rapido button{min-height:0;padding:8px 10px;border-radius:12px;flex-direction:row;align-items:center;gap:8px}.ini-rapido b{font-size:13.5px;line-height:1.2}' +
      '.ini-rapido-ico{width:30px;height:30px;border-radius:9px;margin:0;flex:none}.ini-rapido-ico svg{width:17px;height:17px}' +
      '.ini-carteira{display:flex;flex-wrap:wrap;gap:8px;background:none;border:0}.ini-carteira button{padding:6px 12px;border:1px solid #E4DFF0;border-radius:999px;background:#fff;flex-direction:row;align-items:baseline;gap:6px}' +
      '.ini-carteira b{font-size:15px}.ini-carteira span{font-size:13px}' +
      '.ini-nota{font-size:13px;padding:8px 12px}' +
      '@media (max-width:640px){#inicio>.ini-resumo{order:1}#inicio>.ini-funil-faixa{order:3}#inicio>[aria-labelledby="ini-pend"]{order:2}.ini-resumo{grid-template-columns:repeat(2,minmax(0,1fr))}.ini-acoes{width:100%;justify-content:stretch}.ini-acoes .ini-btn{flex:1}}' +
      '@media (max-width:640px){#inicio{padding:22px 16px 48px}#inicio h1{font-size:20px}.ini-avisos{grid-template-columns:1fr}.ini-item .ini-btn{width:100%}.ini-funil{grid-template-columns:repeat(3,minmax(0,1fr))}}';
    doc.head.appendChild(s);
  }

  function ligar() {
    estilos();
    var original = global.buildHome;
    if (typeof original === 'function' && !original.__inicio) {
      var nova = function () {
        var r = original.apply(this, arguments);
        try { montar(); } catch (e) { console.error('inicio:', e); }
        return r;
      };
      nova.__inicio = true;
      global.buildHome = nova;
    }
    // Perfil conhecido ou trocado (login confirmado, "Ver como", "Meu dia"/"Visão geral"): monta de novo.
    doc.addEventListener('mgb:perfil', function () { try { montar(); } catch (e) { console.error('inicio:', e); } });
    // O acesso.js recria o aviso de renovação depois de cada navegação: traz de volta para o Início.
    var pg = doc.getElementById('page-home');
    if (pg && global.MutationObserver) new global.MutationObserver(function () { trazerAvisos(); }).observe(pg, { childList: true, subtree: true });
    try { montar(); } catch (e) { console.error('inicio:', e); }
  }

  global.MGBInicio = Object.assign({ montar: montar }, regras);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', ligar); else ligar();
})(typeof window !== 'undefined' ? window : globalThis);
