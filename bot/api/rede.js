// Rede Tela Vertical ao vivo — lista pública dos condomínios cadastrados pelo CRM do hub (lead "Condomínio" fechado).
// Só dados públicos (nome, bairro, zona, tipo, torres, telas, moradores, foto). Nada financeiro, nada de contato.
// Usado pelos materiais (mídia kits, proposta, apresentações, site) pra mostrar condomínio novo sem ninguém mexer no HTML.
//
//   GET /api/rede            -> { ok, condos:[{id,hub,nome,bairro,zona,tipo,torres,telas,pessoas,foto}] }
//   GET /api/rede?foto=<id>  -> imagem JPEG do condomínio (guardada no hub, em clientesInfo.elev[item].foto)

import { lerEstado } from "../lib/estado.js";

// Lê pelo servidor, com o segredo (a URL do Apps Script não fica mais no código).
async function loadState() {
  return (await lerEstado()).estado;
}

let cache = { ts: 0, state: null };
async function estado() {
  if (cache.state && Date.now() - cache.ts < 60 * 1000) return cache.state;
  const state = await loadState();
  cache = { ts: Date.now(), state };
  return state;
}

const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

function telasDoItem(state, item) {
  const rows = ((state.db || {}).elev || {})[item] || [];
  const rs = rows.filter((x) => x.t === "Recorrente" && (/sistema tv|4 ?you ?see/i.test(x.d || "") || /4 ?you ?see/i.test(x.f || "")));
  if (!rs.length) return 0;
  rs.sort((a, b) => String(b.dataInicio || "").localeCompare(String(a.dataInicio || "")));
  return rs[0].q || 0;
}

export function montarRede(state) {
  const itens = ((state.moduleItems || {}).elev) || [];
  const infos = ((state.clientesInfo || {}).elev) || {};
  const out = [];
  itens.forEach((item) => {
    const info = infos[item];
    if (!info) return;
    const pessoas = Number(info.moradores || info.pessoas) || 0;
    const telas = telasDoItem(state, item) || Number(info.telas) || 0;
    if (!pessoas || !telas) return; // só entra quem veio do fluxo do CRM (com moradores) e tem telas
    out.push({
      id: norm(item), hub: item, nome: info.fantasia || item, bairro: info.bairro || "", zona: info.zona || "",
      tipo: info.tipo === "comercial" ? "comercial" : "residencial", torres: Number(info.torres) || 0, telas, pessoas,
      foto: info.foto ? "/api/rede?foto=" + encodeURIComponent(norm(item)) : null,
    });
  });
  return out;
}

// GET /api/rede?telas=1 -> { ok, atualizado, total, online, offline, outros, porStatus:{nome do status: quantas} }
// Só CONTAGENS das telas no 4YouSee: online = status Online; outros = nunca conectou; o resto conta como offline.
// porStatus traz quantas telas há em cada nome de status, pra conferir a regra.
// Nenhum nome de tela, cliente ou grupo sai daqui; o token fica na variável FOURYOUSEE_TOKEN. Cache de 5 min.
let cacheTelas = { ts: 0, dados: null };
async function contarTelas() {
  if (cacheTelas.dados && Date.now() - cacheTelas.ts < 5 * 60 * 1000) return cacheTelas.dados;
  const token = process.env.FOURYOUSEE_TOKEN;
  if (!token) throw new Error("monitoramento não configurado");
  let total = 0, online = 0, offline = 0, pagina = 1, totalPaginas = 1;
  const porStatus = {};
  do {
    const r = await fetch(`https://api.4yousee.com.br/v1/players?limit=100&page=${pagina}`, { headers: { "Secret-Token": token } });
    if (!r.ok) throw new Error(`4YouSee respondeu ${r.status}`);
    const j = await r.json();
    totalPaginas = j.totalPages || 1;
    (j.results || []).forEach((p) => {
      // Online = o 4YouSee diz Online. Nunca conectou (sem último contato) = outros. O resto está fora do ar = offline,
      // seja qual for o nome que o 4YouSee dá ao status (em 21/12 ele não vinha como "Offline" e 30 telas caíam em outros).
      const s = String((p.playerStatus && p.playerStatus.name) || "").trim();
      total++;
      porStatus[s || "sem status"] = (porStatus[s || "sem status"] || 0) + 1;
      if (/^on-?line$/i.test(s)) online++;
      else if (p.lastContactInMinutes != null) offline++;
    });
    pagina++;
  } while (pagina <= totalPaginas && pagina <= 10);
  const dados = { total, online, offline, outros: total - online - offline, porStatus, atualizado: new Date().toISOString() };
  cacheTelas = { ts: Date.now(), dados };
  return dados;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.query.telas) {
    try {
      const dados = await contarTelas();
      res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
      return res.status(200).json({ ok: true, ...dados });
    } catch (e) {
      return res.status(200).json({ ok: false, erro: String((e && e.message) || e) });
    }
  }
  try {
    const state = await estado();
    if (req.query.foto) {
      const id = String(req.query.foto);
      const item = (((state.moduleItems || {}).elev) || []).find((i) => norm(i) === id);
      const data = item && (((state.clientesInfo || {}).elev || {})[item] || {}).foto;
      const m = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(data || "");
      if (!m) return res.status(404).end();
      res.setHeader("Content-Type", m[1]);
      res.setHeader("Cache-Control", "public, max-age=300, s-maxage=300");
      return res.status(200).send(Buffer.from(m[2], "base64"));
    }
    const condos = montarRede(state);
    res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json({ ok: true, atualizado: new Date().toISOString(), condos });
  } catch (e) {
    return res.status(200).json({ ok: false, condos: [], erro: String((e && e.message) || e) });
  }
}
