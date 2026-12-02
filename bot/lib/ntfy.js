// Push pro celular via ntfy.sh (app ntfy no iPhone/Android, assinando o tópico secreto).
//
// O tópico funciona como senha: quem souber o nome lê as mensagens. Por isso ele fica SÓ nas
// variáveis do Vercel (nunca no código nem no repositório, que é público) e as mensagens levam
// só contagens — nunca nome de cliente nem valor.
//
// Tópicos: NTFY_TOPIC (Eder, padrão) e NTFY_TOPIC_KAREN (Karen) — `topicEnv` escolhe qual.
// Sem a variável configurada, vira um aviso no log e nada é enviado (nunca derruba quem chamou).
// Publica em JSON (https://docs.ntfy.sh/publish/#publish-as-json) pra acentuação funcionar.

export async function pushNtfy({ titulo, mensagem, prioridade, tags, topicEnv }, env = process.env, fetchFn = fetch) {
  const variavel = topicEnv || "NTFY_TOPIC";
  const topico = String(env[variavel] || "").trim();
  if (!topico) {
    console.log(`ntfy: ${variavel} não configurado no Vercel — push não enviado`);
    return false;
  }
  const servidor = String(env.NTFY_URL || "https://ntfy.sh").replace(/\/+$/, "");
  try {
    const corpo = { topic: topico, message: String(mensagem || "") };
    if (titulo) corpo.title = String(titulo);
    if (prioridade) corpo.priority = prioridade; // 1 (mín) a 5 (urgente); 3 é o padrão do ntfy
    if (tags?.length) corpo.tags = tags;
    // Timeout curto: este push roda no caminho do salvamento do estado (api/estado.js) — se o
    // ntfy.sh pendurar sem responder, não pode estourar o maxDuration e devolver erro de um save
    // que já foi gravado.
    const r = await fetchFn(servidor, { method: "POST", body: JSON.stringify(corpo), signal: AbortSignal.timeout(8000) });
    if (!r.ok) {
      console.error(`ntfy: servidor respondeu ${r.status}`);
      return false;
    }
    return true;
  } catch (e) {
    console.error("ntfy:", e.message || e);
    return false;
  }
}
