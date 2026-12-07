// Leitura tolerante do JSON da IA (pesquisa do Planejamento Tarobá).
import test from "node:test";
import assert from "node:assert/strict";
import { lerJsonDaIA } from "../lib/pesquisa-json.js";

test("JSON limpo passa direto", () => {
  assert.deepEqual(lerJsonDaIA('{"a":"x","b":[1,2]}'), { a: "x", b: [1, 2] });
});

test("vírgula sobrando antes de fechar (o erro de 07/12)", () => {
  const t = '{\n"segmento": "massas",\n"sobre": "Fábrica de massas",\n}';
  assert.deepEqual(lerJsonDaIA(t), { segmento: "massas", sobre: "Fábrica de massas" });
  assert.deepEqual(lerJsonDaIA('{"m":{"d":[{"n":"1"},],},}'), { m: { d: [{ n: "1" }] } });
});

test("cerca de código e frase antes e depois", () => {
  const t = 'Aqui está:\n```json\n{"a":"x"}\n```\nEspero que ajude {de verdade}.';
  assert.deepEqual(lerJsonDaIA(t), { a: "x" });
});

test("quebra de linha crua dentro do texto vira \\n", () => {
  assert.deepEqual(lerJsonDaIA('{"headline":"linha 1\nlinha 2"}'), { headline: "linha 1\nlinha 2" });
});

test("chaves e vírgulas dentro de texto não confundem", () => {
  assert.deepEqual(lerJsonDaIA('{"a":"tem } e , ] aqui","b":"aspas \\" ok"}'), { a: "tem } e , ] aqui", b: 'aspas " ok' });
});

test("resposta cortada no meio é fechada", () => {
  assert.deepEqual(lerJsonDaIA('{"a":"x","lista":[{"n":"1"},{"n":"2'), { a: "x", lista: [{ n: "1" }, { n: "2" }] });
});

test("sem JSON nenhum avisa", () => {
  assert.throws(() => lerJsonDaIA("Não consegui pesquisar."), /não devolveu JSON/);
});
