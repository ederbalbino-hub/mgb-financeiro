// Ponte das redes sociais (lib/pontes/redes.js): Metricool + IA, só para o admin.
import test from "node:test";
import assert from "node:assert/strict";
import redes, { periodoDoMes, somaSerie, ultimoSerie, normalizarPost, melhores, montarAgendamento, normalizarAgendado, pedidoIdeias } from "../lib/pontes/redes.js";

test("período do mês e séries do Metricool em formatos diferentes", () => {
  assert.deepEqual(periodoDoMes("2026-02"), { from: "2026-02-01T00:00:00", to: "2026-02-28T23:59:59" });
  assert.equal(periodoDoMes("2026-2"), null);
  assert.equal(somaSerie({ data: [{ metric: "reach", values: [{ dateTime: "x", value: 10 }, { dateTime: "y", value: 5 }] }] }), 15);
  assert.equal(somaSerie({ data: [3, 4] }), 7);
  assert.equal(ultimoSerie({ data: [{ value: 100 }, { value: 120 }] }), 120);
  assert.equal(ultimoSerie({ data: [] }), null);
});

test("post normalizado e melhores do mês", () => {
  const a = normalizarPost({ postId: 1, content: "Oi", reach: 900, likes: 30, comments: 2, saved: 5, imageUrl: "https://x/a.jpg", url: "https://ig/p/1" }, "instagram", "post");
  const b = normalizarPost({ id: 2, message: "Fb", impressionsunique: 300, reactions: 10 }, "facebook", "post");
  assert.equal(a.alcance, 900); assert.equal(a.salvos, 5); assert.equal(b.curtidas, 10); assert.equal(b.alcance, 300);
  assert.deepEqual(melhores([b, a], 1).map((p) => p.id), ["1"]);
});

test("agendamento: corpo do Metricool e validações", () => {
  const c = montarAgendamento({ texto: "Legenda", data: "2026-12-16", hora: "18:00", redes: ["instagram", "facebook"], imagens: ["https://s/x.jpg"], formato: "reels" });
  assert.deepEqual(c.publicationDate, { dateTime: "2026-12-16T18:00:00", timezone: "America/Sao_Paulo" });
  assert.deepEqual(c.providers, [{ network: "instagram" }, { network: "facebook" }]);
  assert.equal(c.instagramData.type, "REEL"); assert.equal(c.autoPublish, true); assert.equal(c.draft, false);
  assert.throws(() => montarAgendamento({ texto: "x", data: "2026-12-16", hora: "18:00", redes: ["instagram"] }), /imagem/);
  assert.throws(() => montarAgendamento({ texto: "", data: "2026-12-16", hora: "18:00", redes: ["facebook"] }), /legenda/);
  const r = montarAgendamento({ texto: "x", data: "2026-12-16", hora: "09:30", redes: ["facebook"], rascunho: true });
  assert.equal(r.draft, true); assert.equal(r.instagramData, undefined);
});

test("situação do post agendado", () => {
  assert.equal(normalizarAgendado({ id: 1, providers: [{ network: "instagram", status: "PUBLISHED", publicUrl: "https://ig" }] }).situacao, "publicado");
  assert.equal(normalizarAgendado({ id: 2, draft: true, providers: [{ network: "facebook" }] }).situacao, "rascunho");
  assert.equal(normalizarAgendado({ id: 3, providers: [{ network: "facebook", status: "PENDING" }] }).situacao, "agendado");
  assert.equal(normalizarAgendado({ id: 4, providers: [{ network: "instagram", status: "ERROR" }] }).situacao, "erro");
});

test("pedido de ideias marca o detalhe do usuário como dado", () => {
  const t = pedidoIdeias({ produto: "Tela Vertical", detalhe: "3 prédios novos" });
  assert.match(t, /Tela Vertical/); assert.match(t, /<detalhe>3 prédios novos<\/detalhe>/);
});

function res() { return { c: 200, b: null, h: {}, status(x) { this.c = x; return this; }, json(o) { this.b = o; return this; }, setHeader(k, v) { this.h[k] = v; }, end() { return this; } }; }
test("só admin entra; sem Metricool configurado avisa para conectar", async () => {
  const env = { HUB_AUTH_SECRET: "s", HUB_USERS: JSON.stringify({}), HUB_ORIGINS: "https://x" };
  const r = res();
  await redes({ method: "GET", headers: {}, query: { acao: "numeros", mes: "2026-12" } }, r, { env, fetchFn: async () => ({}) });
  assert.equal(r.c, 401);
});

test("números do mês e agendar pelo Metricool simulado (admin logado)", async () => {
  const { assinarToken, hashSenha } = await import("../lib/auth.js");
  const env = { HUB_AUTH_SECRET: "seg", HUB_USERS: JSON.stringify({ eder: { nome: "Eder", papel: "admin", senha: hashSenha("x".repeat(12)) } }), HUB_ORIGINS: "https://x",
    METRICOOL_TOKEN: "tok", METRICOOL_USER_ID: "1", METRICOOL_BLOG_ID: "2" };
  const tk = assinarToken({ login: "eder", papel: "admin" }, "seg");
  const chamadas = [];
  const fetchFn = async (url, o = {}) => {
    chamadas.push({ url, o });
    const u = new URL(url); const p = u.pathname.replace("/api", "");
    const J = (x) => ({ ok: true, status: 200, text: async () => JSON.stringify(x) });
    if (p === "/v2/analytics/timelines") return J({ data: [{ values: [{ value: u.searchParams.get("metric") === "pageFollows" ? 500 : 10 }, { value: 20 }] }] });
    if (p === "/v2/analytics/posts/instagram") return J({ data: [{ postId: "a", reach: 800, likes: 40 }] });
    if (p === "/v2/scheduler/posts" && o.method === "POST") return J({ data: { id: 99, text: JSON.parse(o.body).text, providers: [{ network: "facebook", status: "PENDING" }] } });
    return J({ data: [] });
  };
  const r = res();
  await redes({ method: "GET", headers: { authorization: "Bearer " + tk }, query: { acao: "numeros", mes: "2026-12" } }, r, { env, fetchFn });
  assert.equal(r.c, 200);
  assert.equal(r.b.instagram.novosSeguidores, 30);
  assert.equal(r.b.facebook.seguidores, 20);
  assert.equal(r.b.melhores[0].id, "a");
  const ch = chamadas.find((c) => c.url.includes("/v2/analytics/posts/instagram"));
  assert.equal(ch.o.headers["X-Mc-Auth"], "tok");
  assert.match(ch.url, /userId=1/); assert.match(ch.url, /blogId=2/);
  const r2 = res();
  await redes({ method: "POST", headers: { authorization: "Bearer " + tk }, query: { acao: "agendar" }, body: { texto: "Oi", data: "2026-12-20", hora: "10:00", redes: ["facebook"] } }, r2, { env, fetchFn });
  assert.equal(r2.c, 200); assert.equal(r2.b.post.id, 99); assert.equal(r2.b.post.situacao, "agendado");
});
