// Lê o JSON que a IA devolve na pesquisa do Planejamento Tarobá.
// A resposta é texto livre: às vezes vem com cerca de código, frase antes/depois, vírgula sobrando
// antes de } ou ], ou quebra de linha crua dentro de um texto. JSON.parse puro recusava tudo isso
// e a tela mostrava "Expected double-quoted property name in JSON…" (07/12/2026).

// Recorta o primeiro objeto { … } balanceado, respeitando aspas.
function recortar(s) {
  const ini = s.indexOf("{");
  if (ini < 0) return "";
  let nivel = 0, emTexto = false, escape = false;
  for (let i = ini; i < s.length; i++) {
    const c = s[i];
    if (emTexto) {
      if (escape) escape = false;
      else if (c === "\\") escape = true;
      else if (c === '"') emTexto = false;
      continue;
    }
    if (c === '"') emTexto = true;
    else if (c === "{") nivel++;
    else if (c === "}") { nivel--; if (nivel === 0) return s.slice(ini, i + 1); }
  }
  return s.slice(ini); // truncado: devolve o que tem (o conserto abaixo tenta fechar)
}

// Conserta os defeitos comuns sem mexer no conteúdo dos textos.
function consertar(s) {
  let out = "", emTexto = false, escape = false;
  const pilha = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (emTexto) {
      if (escape) { escape = false; out += c; continue; }
      if (c === "\\") { escape = true; out += c; continue; }
      if (c === '"') { emTexto = false; out += c; continue; }
      if (c === "\n") { out += "\\n"; continue; }
      if (c === "\r") continue;
      if (c === "\t") { out += "\\t"; continue; }
      out += c;
      continue;
    }
    if (c === '"') { emTexto = true; out += c; continue; }
    if (c === "{" || c === "[") pilha.push(c);
    if (c === "}" || c === "]") {
      pilha.pop();
      out = out.replace(/,\s*$/, ""); // vírgula sobrando antes de fechar
    }
    out += c;
  }
  if (emTexto) out += '"';
  out = out.replace(/,\s*$/, "");
  while (pilha.length) out += pilha.pop() === "{" ? "}" : "]";
  return out;
}

export function lerJsonDaIA(texto) {
  const bruto = String(texto || "").replace(/```(?:json)?/gi, "");
  const trecho = recortar(bruto);
  if (!trecho) throw new Error("A IA não devolveu JSON: " + bruto.trim().slice(0, 200));
  try { return JSON.parse(trecho); } catch (e) { /* tenta consertar */ }
  try { return JSON.parse(consertar(trecho)); } catch (e) {
    throw new Error("A IA devolveu uma resposta que não deu pra ler. Clique em 🔎 de novo.");
  }
}
