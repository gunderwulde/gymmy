/** Única salida de red de la app: la evaluación de la sesión con Groq. */
export const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
export const GROQ_MODEL = "openai/gpt-oss-120b";
const TIMEOUT_MS = 45_000;

export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export interface ToolDefinition {
  type: "function";
  function: { name: string; description: string; parameters: object };
}

export interface GroqReply {
  content: string;
  toolCalls: ToolCall[];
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
  tools: ToolDefinition[] = [],
  toolChoice: "auto" | "none" = "auto",
  request: typeof fetch = fetch,
): Promise<GroqReply> {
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
        ...(tools.length ? { tools, tool_choice: toolChoice } : {}),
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
    choices?: Array<{
      message?: { content?: unknown; tool_calls?: ToolCall[] };
    }>;
  } | null;
  const message = data?.choices?.[0]?.message;
  const content =
    typeof message?.content === "string" ? message.content.trim() : "";
  const toolCalls = Array.isArray(message?.tool_calls)
    ? message.tool_calls
    : [];
  if (!content && !toolCalls.length) {
    throw new Error("Groq no devolvió ninguna respuesta.");
  }
  return { content, toolCalls };
}
