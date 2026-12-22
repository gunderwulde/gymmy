/** Única salida de red de la app: la evaluación de la sesión con Groq. */
export const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
export const GROQ_MODEL = "openai/gpt-oss-120b";
const TIMEOUT_MS = 45_000;

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

function statusMessage(status: number): string {
  if (status === 401 || status === 403) {
    return "Groq no acepta la clave. Revísala o crea otra.";
  }
  if (status === 429) {
    return "Has llegado al límite gratuito de Groq. Prueba más tarde.";
  }
  return `Groq respondió con un error (${status}).`;
}

export async function askGroq(
  apiKey: string,
  messages: ChatMessage[],
  request: typeof fetch = fetch,
): Promise<string> {
  let response: Response;
  try {
    response = await request(GROQ_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages,
        max_completion_tokens: 2000,
        reasoning_effort: "low",
        include_reasoning: false,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error("No se pudo conectar con Groq. Comprueba la conexión.");
  }
  if (!response.ok) throw new Error(statusMessage(response.status));
  const data = (await response.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: unknown } }>;
  } | null;
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("Groq no devolvió ninguna respuesta.");
  }
  return content.trim();
}
