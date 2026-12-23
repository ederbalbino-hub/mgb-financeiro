/**
 * MGB Assinafy API — Apps Script standalone, SEM planilha.
 * Assinatura eletrônica pros contratos do hub (mgb-financeiro/index.html):
 * Contrato Tela Vertical (Elevadores) e Contrato Vaapty.
 *
 * Reaproveita a MESMA conta Assinafy já usada no Rádio Ops (Moinho Globo) —
 * mesma empresa, mesma conta, só um uso novo. Faz a conversão HTML→PDF aqui
 * dentro (Utilities.newBlob(...).getAs('application/pdf')) porque o Vercel
 * (onde mora o resto do hub) não tem esse recurso nativo — é exatamente o
 * motivo de isso ser um Apps Script e não um endpoint em bot/api/.
 *
 * Metadados de cada documento (nome + signatários) ficam em PropertiesService
 * (chave doc_<docId>) só o tempo necessário pro webhook saber pra quem
 * reenviar o PDF assinado — sem precisar de planilha nenhuma.
 *
 * GET  ?action=status&docId=...   -> { status, assinado:boolean }
 * GET  ?action=baixar&docId=...   -> { pdfBase64, nomeArquivo } (só quando assinado)
 * POST ?action=enviar             body: { nomeDoc, html, signatarios:[{nome,email}], mensagem? }
 *      -> { docId }
 * (webhook da Assinafy não é usado: a conta só aceita 1 URL, e é a do Rádio Ops — usa verificarPendentes + instalarGatilho)
 * POST (sem action, webhook da Assinafy) -> document_ready: baixa o PDF certificado
 *      e reenvia por e-mail a TODOS os signatários automaticamente.
 *
 * 11/10/2026: o PDF assinado também é guardado no Google Drive, em
 *   MGB contratos / Assinados / <ano>   (pasta "MGB contratos" já existente)
 * e o link do arquivo vai no e-mail para o Eder.
 *
 * 12/10/2026: pasta por produto e cliente. O hub manda `pasta` (ex.: "Vaapty/Vaapty Minas"):
 *   - ao ENVIAR, a cópia "(enviado para assinatura)" já fica em MGB contratos/<pasta>/
 *   - quando todos ASSINAM, o PDF certificado vai para a mesma pasta.
 *   Sem `pasta`, continua em MGB contratos/Assinados/<ano>.
 *   Nome institucional nos e-mails: MGB Comunicação e Marketing Ltda.
 *
 * 12/12/2026: aviso no Slack quando todos assinam (ver "Aviso no Slack" mais abaixo).
 *   O endereço do webhook do Slack fica em Script Properties → SLACK_WEBHOOK_URL,
 *   nunca no código (o repositório é público). Sem ele, nada é enviado.
 */
const MGB_RAZAO = 'MGB Comunicação e Marketing Ltda.';

// Chave/conta da Assinafy NÃO ficam no código — configurar em Project Settings
// → Script Properties: ASSINAFY_API_KEY e ASSINAFY_ACCOUNT_ID (mesmos valores
// já usados no Code.gs do Rádio Ops, mesma conta "MGB Comunicação e Marketing").
function props_() { return PropertiesService.getScriptProperties(); }
function ASSINAFY_API_KEY_() {
  const v = props_().getProperty('ASSINAFY_API_KEY');
  if (!v) throw new Error('Falta a Script Property ASSINAFY_API_KEY (Project Settings → Script Properties).');
  return v;
}
function ASSINAFY_ACCOUNT_ID_() {
  const v = props_().getProperty('ASSINAFY_ACCOUNT_ID');
  if (!v) throw new Error('Falta a Script Property ASSINAFY_ACCOUNT_ID (Project Settings → Script Properties).');
  return v;
}
const EDER_EMAIL = 'ederbalbino@gmail.com';
const FINANCEIRO_EMAIL = 'financeiro@agenciamgb.com.br'; // respostas dos clientes ao contrato assinado vão para o financeiro (Karen), não para o Gmail do Eder
const FINANCEIRO_TV_EMAIL = 'financeiro@telaverticalmidia.com.br'; // recebe cópia do contrato assinado (só contratos Tela Vertical)
const MGB_TELEFONE = '(43) 99696-0078';
// Pasta "MGB contratos" no Drive do Eder (MGB Mídia / MGB contratos)
const PASTA_CONTRATOS_ID = '1CrMJzTHlssDm0yK-lP9vUeGIZ80pirsx';

/** Subpasta (cria se não existir) */
function subpasta_(pai, nome) {
  const it = pai.getFoldersByName(nome);
  return it.hasNext() ? it.next() : pai.createFolder(nome);
}

/** Guarda o PDF assinado em MGB contratos/Assinados/<ano>. Devolve a URL do arquivo (ou '' se falhar). */
/** Pasta "MGB contratos/<a>/<b>" (cria o caminho se não existir) */
function pastaDoCaminho_(caminho) {
  let p = DriveApp.getFolderById(PASTA_CONTRATOS_ID);
  String(caminho || '').split('/').map(x => x.trim().replace(/[\\:*?"<>|]/g, '-')).filter(Boolean).forEach(nome => { p = subpasta_(p, nome); });
  return p;
}
function salvarNaPasta_(blob, caminho) {
  try {
    const pasta = pastaDoCaminho_(caminho);
    const repetidos = pasta.getFilesByName(blob.getName());
    while (repetidos.hasNext()) repetidos.next().setTrashed(true);
    return pasta.createFile(blob).getUrl();
  } catch (e) { Logger.log('Drive (pasta): ' + e); return ''; }
}

function salvarNoDrive_(pdfBlob) {
  try {
    const raiz = DriveApp.getFolderById(PASTA_CONTRATOS_ID);
    const ano = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy');
    const pasta = subpasta_(subpasta_(raiz, 'Assinados'), ano);
    const nome = pdfBlob.getName();
    const repetidos = pasta.getFilesByName(nome);
    if (repetidos.hasNext()) return repetidos.next().getUrl();   // o gatilho pode rodar 2x: não duplica
    return pasta.createFile(pdfBlob).getUrl();
  } catch (e) {
    Logger.log('Drive: ' + e);
    return '';
  }
}

/**
 * Rode UMA VEZ pelo botão ▶ Executar depois de atualizar o código: autoriza o acesso ao Drive
 * e cria as pastas MGB contratos/Assinados/<ano>.
 */
function autorizarDrive() {
  const raiz = DriveApp.getFolderById(PASTA_CONTRATOS_ID);
  const ano = Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'yyyy');
  Logger.log('Pasta pronta: ' + subpasta_(subpasta_(raiz, 'Assinados'), ano).getUrl());
}

/**
 * Rode esta função UMA VEZ pelo botão ▶ Executar do editor (não pela URL) —
 * é o jeito de fazer o Google mostrar a tela de permissão completa, incluindo
 * "Conectar a um serviço externo" (sem isso, UrlFetchApp falha mesmo com as
 * Script Properties configuradas certas). Selecione "autorizar_" no menu ao
 * lado do botão ▶ antes de clicar.
 */
function autorizarAssinafy() {
  const r = UrlFetchApp.fetch('https://api.assinafy.com.br/v1/accounts/' + ASSINAFY_ACCOUNT_ID_() + '/documents?per-page=1', {
    headers: { 'X-Api-Key': ASSINAFY_API_KEY_() }, muteHttpExceptions: true
  });
  Logger.log('Status: ' + r.getResponseCode() + ' — ' + r.getContentText().slice(0, 200));
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function cors_(out) {
  // Apps Script Web Apps não suportam headers CORS customizados de verdade,
  // mas o fetch do hub usa mode:'cors' sem credenciais — funciona via GET/POST simples.
  return out;
}

// ── Segurança (11/2026) ──────────────────────────────────────────────────────────
// Só responde com ?s=<GS_SECRET> (Script Properties). Quem chama é o Vercel (bot/api/assinafy.js),
// que exige login no hub — o navegador não conhece o segredo. Sem GS_SECRET, recusa tudo.
// (O webhook da Assinafy não é usado — ver cabeçalho —, então também fica atrás do segredo.)
function segredoOk_(e) {
  const k = String(props_().getProperty('GS_SECRET') || '');
  const c = String((e && e.parameter && e.parameter.s) || '');
  if (!k || !c || k.length !== c.length) return false;
  let diff = 0;
  for (let i = 0; i < k.length; i++) diff |= k.charCodeAt(i) ^ c.charCodeAt(i);
  return diff === 0;
}

function doGet(e) {
  if (!segredoOk_(e)) return json_({ erro: 'forbidden' });
  try {
    const action = (e.parameter.action || '').toString();
    if (action === 'status') return cors_(json_(consultarStatus_(e.parameter.docId)));
    if (action === 'baixar') return cors_(json_(baixarAssinado_(e.parameter.docId)));
    return cors_(json_({ erro: "Ação desconhecida: '" + action + "'. Use status | baixar." }));
  } catch (err) {
    return cors_(json_({ erro: String(err) }));
  }
}

function doPost(e) {
  if (!segredoOk_(e)) return json_({ erro: 'forbidden' });
  try {
    const action = (e.parameter.action || '').toString();
    if (action === 'enviar') {
      const body = JSON.parse(e.postData.contents || '{}');
      return cors_(json_(enviarParaAssinatura_(body.nomeDoc, body.html, body.signatarios, body.mensagem, body.pasta)));
    }
    // sem "action" conhecida = webhook da Assinafy (document_ready)
    return cors_(json_(processarWebhook_(e)));
  } catch (err) {
    try { MailApp.sendEmail(EDER_EMAIL, 'MGB Assinafy API — erro', String(err)); } catch (e2) {}
    return cors_(json_({ erro: String(err) }));
  }
}

/** Chamada à API da Assinafy (mesmo padrão do Rádio Ops) */
function assinafyReq_(metodo, caminho, payload, contentTypeJson) {
  const opts = {
    method: metodo,
    headers: { 'X-Api-Key': ASSINAFY_API_KEY_() },
    muteHttpExceptions: true
  };
  if (payload !== undefined && payload !== null) {
    if (contentTypeJson) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(payload); }
    else opts.payload = payload; // objeto com Blob → UrlFetchApp monta multipart sozinho
  }
  const resp = UrlFetchApp.fetch('https://api.assinafy.com.br/v1' + caminho, opts);
  const code = resp.getResponseCode();
  const corpo = resp.getContentText();
  if (code < 200 || code >= 300) throw new Error('Assinafy recusou (' + code + '): ' + corpo.slice(0, 300));
  try { return JSON.parse(corpo).data || JSON.parse(corpo); } catch (e) { return corpo; }
}

/** Envia um HTML (contrato gerado no hub) como PDF pra assinatura eletrônica */
function enviarParaAssinatura_(nomeDoc, html, signatarios, mensagem, pasta) {
  if (!nomeDoc || !html || !signatarios || !signatarios.length) {
    throw new Error('Faltam dados: nomeDoc, html e signatarios[].');
  }
  const pdf = Utilities.newBlob(html, 'text/html', nomeDoc + '.html').getAs('application/pdf').setName(nomeDoc + '.pdf');
  // cópia do que foi enviado, já na pasta do produto/cliente (o assinado chega depois na mesma pasta)
  let urlEnviado = '';
  if (pasta) urlEnviado = salvarNaPasta_(pdf.copyBlob().setName(nomeDoc + ' (enviado para assinatura ' + Utilities.formatDate(new Date(), 'America/Sao_Paulo', 'dd-MM-yyyy') + ').pdf'), pasta);
  const doc = assinafyReq_('post', '/accounts/' + ASSINAFY_ACCOUNT_ID_() + '/documents', { file: pdf }, false);
  let st = doc.status, tent = 0;
  while (st !== 'metadata_ready' && tent < 10) {
    Utilities.sleep(1500); tent++;
    try { st = assinafyReq_('get', '/documents/' + doc.id).status; } catch (e) {}
  }
  const cachePorEmail = {};
  (assinafyReq_('get', '/accounts/' + ASSINAFY_ACCOUNT_ID_() + '/signers?per-page=100') || []).forEach(x => {
    if (x.email) cachePorEmail[x.email.toLowerCase()] = x.id;
  });
  const ids = [];
  signatarios.forEach(sg => {
    const chave = (sg.email || '').toLowerCase();
    if (chave && cachePorEmail[chave]) {
      if (ids.indexOf(cachePorEmail[chave]) === -1) ids.push(cachePorEmail[chave]);
      return;
    }
    const novo = assinafyReq_('post', '/accounts/' + ASSINAFY_ACCOUNT_ID_() + '/signers', { full_name: sg.nome, email: sg.email || '' }, true);
    if (chave) cachePorEmail[chave] = novo.id;
    ids.push(novo.id);
  });
  assinafyReq_('post', '/documents/' + doc.id + '/assignments', {
    method: 'virtual',
    signers: ids.map(id => ({ id: id })),
    message: mensagem || ('Documento enviado pela ' + MGB_RAZAO + '. Dúvidas: ' + MGB_TELEFONE)
  }, true);

  // guarda metadados pro webhook saber pra quem reenviar quando todos assinarem
  PropertiesService.getScriptProperties().setProperty('doc_' + doc.id, JSON.stringify({ nomeDoc: nomeDoc, signatarios: signatarios, pasta: pasta || '' }));

  return { docId: doc.id, urlEnviado: urlEnviado };
}

function consultarStatus_(docId) {
  if (!docId) throw new Error('Falta docId.');
  const doc = assinafyReq_('get', '/documents/' + docId);
  const out = { status: doc.status || '?', assinado: !!(doc.artifacts && doc.artifacts.certificated) };
  // 20/12/2026: quem já assinou e quem falta (o hub mostra "falta Fulano assinar" na lista de assinaturas).
  // A Assinafy devolve isso em assignment.summary.signers[].completed (ou assignment.signers[].completed).
  // Só responde quando o campo "completed" veio de fato, para nunca acusar de "falta" quem já assinou.
  try {
    const a = doc.assignment || {};
    const lista = (a.summary && a.summary.signers && a.summary.signers.length) ? a.summary.signers : (a.signers || []);
    if (lista.length && lista.some(function (s) { return typeof s.completed === 'boolean'; })) {
      const nome = function (s) { return String(s.full_name || s.email || '').trim(); };
      out.faltam = lista.filter(function (s) { return s.completed !== true; }).map(nome).filter(String);
      out.assinaram = lista.filter(function (s) { return s.completed === true; }).map(nome).filter(String);
    }
  } catch (e) {}
  return out;
}

function baixarAssinado_(docId) {
  if (!docId) throw new Error('Falta docId.');
  const doc = assinafyReq_('get', '/documents/' + docId);
  if (!doc.artifacts || !doc.artifacts.certificated) {
    throw new Error('Documento ainda não foi assinado por todos (status: ' + (doc.status || '?') + ').');
  }
  const resp = UrlFetchApp.fetch('https://api.assinafy.com.br/v1/documents/' + docId + '/download/certificated', {
    headers: { 'X-Api-Key': ASSINAFY_API_KEY_() }, muteHttpExceptions: true
  });
  if (resp.getResponseCode() !== 200) throw new Error('Não consegui baixar o PDF assinado (' + resp.getResponseCode() + ').');
  const meta = metaDoDoc_(docId);
  return {
    pdfBase64: Utilities.base64Encode(resp.getBlob().getBytes()),
    nomeArquivo: (meta && meta.nomeDoc ? meta.nomeDoc : 'contrato-assinado') + '.pdf'
  };
}

function metaDoDoc_(docId) {
  const raw = PropertiesService.getScriptProperties().getProperty('doc_' + docId);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}

/** Webhook da Assinafy — evento document_ready = todos assinaram */
function processarWebhook_(e) {
  const corpo = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  const evento = corpo.event || corpo.event_type || (corpo.data && corpo.data.event) || '';
  const docId = (corpo.document && corpo.document.id) || (corpo.data && corpo.data.document && corpo.data.document.id) || corpo.document_id || '';
  if (String(evento).indexOf('document_ready') === -1 || !docId) return { ok: true, ignorado: true };

  const meta = metaDoDoc_(docId);
  if (!meta) {
    try { MailApp.sendEmail(EDER_EMAIL, 'MGB Assinafy — documento assinado (sem metadados)', 'Documento ' + docId + ' foi assinado por todos, mas não achei os metadados pra reenviar automaticamente. Baixe manual em app.assinafy.com.br.'); } catch (er) {}
    return { ok: true, semMeta: true };
  }


  // espera o certificado ficar pronto (chega alguns segundos depois do document_ready)
  let doc = assinafyReq_('get', '/documents/' + docId);
  for (let i = 0; i < 8 && !(doc.artifacts && doc.artifacts.certificated); i++) {
    Utilities.sleep(15000);
    doc = assinafyReq_('get', '/documents/' + docId);
  }
  if (!doc.artifacts || !doc.artifacts.certificated) {
    try { MailApp.sendEmail(EDER_EMAIL, 'MGB Assinafy — ⚠️ certificado demorou', 'O documento ' + meta.nomeDoc + ' (' + docId + ') foi assinado mas o PDF certificado não ficou pronto a tempo. Baixe manual em app.assinafy.com.br.'); } catch (er) {}
    return { ok: false };
  }
  return reenviarAssinado_(docId, meta);
}

/** Baixa o PDF certificado e reenvia por e-mail a todos os signatários */
function reenviarAssinado_(docId, meta) {
  const resp = UrlFetchApp.fetch('https://api.assinafy.com.br/v1/documents/' + docId + '/download/certificated', {
    headers: { 'X-Api-Key': ASSINAFY_API_KEY_() }, muteHttpExceptions: true
  });
  if (resp.getResponseCode() !== 200) return { ok: false };
  const pdfBlob = resp.getBlob().setName(meta.nomeDoc + '.pdf');
  const urlDrive = meta.pasta ? salvarNaPasta_(pdfBlob.copyBlob().setName(meta.nomeDoc + ' (assinado).pdf'), meta.pasta) : salvarNoDrive_(pdfBlob);

  const emails = (meta.signatarios || []).map(s => s.email).filter(Boolean);
  if (emails.length) {
    const ehTelaVertical = /tela vertical/i.test((meta.nomeDoc || '') + ' ' + (meta.pasta || ''));
    const cc = (ehTelaVertical && emails.map(function (x) { return x.toLowerCase(); }).indexOf(FINANCEIRO_TV_EMAIL) === -1) ? FINANCEIRO_TV_EMAIL : '';
    MailApp.sendEmail({
      to: emails.join(','),
      cc: cc,
      name: MGB_RAZAO,
      replyTo: FINANCEIRO_EMAIL,
      subject: meta.nomeDoc + ' — assinado por todos ✅',
      body: 'Olá!\n\nSegue em anexo o contrato "' + meta.nomeDoc + '", assinado eletronicamente por todas as partes.\n\nQualquer dúvida, é só responder este e-mail.\n\nEder Balbino\n' + MGB_RAZAO + ' · ' + MGB_TELEFONE,
      attachments: [pdfBlob]
    });
  }
  try { MailApp.sendEmail(EDER_EMAIL, 'MGB Assinafy — ' + meta.nomeDoc + ' assinado por todos ✅', 'O contrato foi assinado por todos e enviado automaticamente para: ' + emails.join(', ') +
    (urlDrive ? '\n\nGuardado no Drive: ' + urlDrive : '\n\n⚠️ Não consegui guardar no Drive (rode autorizarDrive no editor do Apps Script).')); } catch (er) {}

  // Aviso no Slack (ex.: #operacao, para o Cleiton seguir com a programação). Nunca derruba o reenvio.
  try { avisarSlack_(textoContratoAssinado_(meta)); } catch (er) { Logger.log('Slack: ' + er); }

  PropertiesService.getScriptProperties().deleteProperty('doc_' + docId);
  return { ok: true };
}

// ── Aviso no Slack (12/2026) ─────────────────────────────────────────────────────
// Configurar em Project Settings → Script Properties:
//   SLACK_WEBHOOK_URL  endereço do webhook de entrada do app "MGB Hub" no Slack
//                      (https://hooks.slack.com/services/...). Funciona como senha:
//                      só aqui, nunca no código nem no index.html.
//   SLACK_MENCIONAR    (opcional) ID de membro do Slack de quem deve ser marcado,
//                      ex.: U012AB3CD (perfil da pessoa → ⋮ → Copiar ID do membro).
//                      Vários IDs separados por vírgula.
// O canal é o do próprio webhook (cada webhook do Slack posta num canal só).
// A mensagem leva só o nome do contrato e o link do hub: nada de CNPJ, valores ou dados bancários.
const HUB_URL = 'https://ederbalbino-hub.github.io/mgb-financeiro/';

/** Texto do aviso de contrato assinado (formato mrkdwn do Slack). */
function textoContratoAssinado_(meta) {
  const nome = escSlack_((meta && meta.nomeDoc) || 'contrato');
  const marcar = String(props_().getProperty('SLACK_MENCIONAR') || '')
    .split(',').map(function (x) { return x.trim(); })
    .filter(function (x) { return /^[UW][A-Z0-9]+$/.test(x); })
    .map(function (x) { return '<@' + x + '>'; }).join(' ');
  return ':white_check_mark: *Contrato assinado por todos:* ' + nome + '\n' +
    (marcar ? marcar + ' já pode seguir com a programação. ' : 'Já pode seguir com a programação. ') +
    '<' + HUB_URL + '|Abrir o hub>';
}

/** Escapa &, < e > (o Slack trata < > como link/menção). */
function escSlack_(t) {
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Posta um texto no canal do webhook. Devolve true se o Slack aceitou. */
function avisarSlack_(texto) {
  const url = String(props_().getProperty('SLACK_WEBHOOK_URL') || '').trim();
  if (!url) { Logger.log('Slack: SLACK_WEBHOOK_URL não configurado — aviso não enviado'); return false; }
  if (url.indexOf('https://hooks.slack.com/') !== 0) { Logger.log('Slack: SLACK_WEBHOOK_URL não parece um webhook do Slack — aviso não enviado'); return false; }
  const r = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json; charset=utf-8',
    payload: JSON.stringify({ text: texto }),
    muteHttpExceptions: true
  });
  const ok = r.getResponseCode() === 200;
  if (!ok) Logger.log('Slack respondeu ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  return ok;
}

/**
 * Rode UMA VEZ pelo botão ▶ Executar depois de configurar SLACK_WEBHOOK_URL:
 * manda uma mensagem de teste para o canal e autoriza o acesso externo, se faltar.
 */
function testarSlack() {
  const ok = avisarSlack_(':wave: Teste do aviso de contratos assinados do Hub MGB. Se você está vendo isto, está tudo certo.');
  Logger.log(ok ? 'Slack: mensagem de teste enviada.' : 'Slack: não enviou (veja a linha acima).');
}

/**
 * Alternativa ao webhook: a Assinafy só aceita UMA URL de webhook por conta e
 * ela já é do Rádio Ops. Então este script confere sozinho, de tempos em
 * tempos (gatilho a cada 5 min), os contratos pendentes (doc_<id>) e reenvia
 * o PDF assinado quando todos assinarem. Rode instalarGatilho() uma vez.
 */
function verificarPendentes() {
  const todas = props_().getProperties();
  Object.keys(todas).filter(k => k.indexOf('doc_') === 0).forEach(k => {
    const docId = k.slice(4);
    let meta; try { meta = JSON.parse(todas[k]); } catch (e) { return; }
    try {
      const doc = assinafyReq_('get', '/documents/' + docId);
      if (doc.artifacts && doc.artifacts.certificated) reenviarAssinado_(docId, meta);
    } catch (err) { Logger.log(docId + ': ' + err); }
  });
}

function instalarGatilho() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'verificarPendentes').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('verificarPendentes').timeBased().everyMinutes(5).create();
}
