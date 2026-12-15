// Regras da tela Redes sociais (redes.js, na raiz do repositório).
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const R = createRequire(import.meta.url)("../../redes.js");

test("datas do mês: fixas, Londrina e móveis", () => {
  assert.deepEqual(R.datasDoMes(2026, 11).map((d) => d.dia + " " + d.nome), ["10 Aniversário de Londrina", "25 Natal", "31 Fim de ano"]);
  assert.deepEqual(R.datasDoMes(2027, 4).map((d) => d.dia + " " + d.nome), ["1 Dia do Trabalho", "9 Dia das Mães"]);
  assert.equal(R.datasDoMes(2026, 10).find((d) => d.nome === "Black Friday").dia, 27);
  assert.equal(R.datasDoMes(2026, 7).find((d) => d.nome === "Dia dos Pais").dia, 9);
});

test("grade do calendário começa na segunda e fecha semanas", () => {
  const g = R.gradeDoMes(2026, 11); // 01/12/2026 é terça
  assert.equal(g[0], null); assert.equal(g[1], 1); assert.equal(g.length % 7, 0); assert.equal(g.filter(Boolean).length, 31);
  assert.deepEqual(R.diaDoPost({ data: "2026-12-16T18:00:00" }), { ano: 2026, mes: 11, dia: 16, hora: "18:00" });
});
