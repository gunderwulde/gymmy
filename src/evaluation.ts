import type { ChatMessage, GroqReply } from "./ai/groqClient";
import { readToolCall, type Proposal } from "./aiTools";
import { localDayKey } from "./plan";
import { formatElapsedTime } from "./timer";
import type { Exercise, HistoryEntry } from "./types";
import { exerciseVariables, formatVariableValues } from "./variables";

/** Vueltas máximas de function calling (cuenta el límite gratuito). */
const MAX_ROUNDS = 5;

export interface SessionAnswers {
  /** 0 (nada) a 10 (máximo). */
  pain: number;
  effort: number;
  /** Ids de los ejercicios que molestaron. */
  bothered: string[];
  comment: string;
}

export interface SessionItem {
  exercise: Exercise;
  entry: HistoryEntry;
  previous: HistoryEntry | null;
}

export interface Session {
  /** Día local `YYYY-MM-DD`. */
  day: string;
  items: SessionItem[];
}

export interface Evaluation {
  text: string;
  proposals: Proposal[];
}

/** El último día entrenado (hoy, si ya hay algo registrado). */
export function lastSession(
  catalog: Exercise[],
  history: HistoryEntry[],
): Session | null {
  const known = new Map(catalog.map((exercise) => [exercise.id, exercise]));
  const sorted = history
    .filter((entry) => known.has(entry.exerciseId))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const last = sorted.at(-1);
  if (!last) return null;
  const day = localDayKey(new Date(last.date));
  const items = new Map<string, SessionItem>();
  const before = new Map<string, HistoryEntry>();
  for (const entry of sorted) {
    if (localDayKey(new Date(entry.date)) !== day) {
      before.set(entry.exerciseId, entry);
      continue;
    }
    items.set(entry.exerciseId, {
      exercise: known.get(entry.exerciseId)!,
      entry,
      previous: before.get(entry.exerciseId) ?? null,
    });
  }
  return { day, items: [...items.values()] };
}

/** Una indicación por línea, sin viñetas ni marcas de markdown. */
export function adviceLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) =>
      line
        .replace(/^\s*(?:[-*•]|#+|\d+[.)])\s+/, "")
        .replace(/\*\*|__|`/g, "")
        .trim(),
    )
    .filter(Boolean);
}

function describe(exercise: Exercise, entry: HistoryEntry): string {
  const values = formatVariableValues(
    exerciseVariables(exercise),
    entry.values,
  );
  if (entry.mode !== "time") return values;
  return [formatElapsedTime(entry.durationSeconds * 1000), values]
    .filter(Boolean)
    .join(", ");
}

export function buildEvaluationMessages(
  session: Session,
  answers: SessionAnswers,
  catalog: Exercise[],
  disabled: Record<string, string> = {},
  injuries: string[] = [],
): ChatMessage[] {
  const system = [
    "Eres un entrenador personal prudente. Responde en español.",
    "Evalúa la sesión teniendo en cuenta las dolencias y di qué hacer: una indicación corta por línea, máximo 4, sin introducciones ni markdown.",
    "Si hay dolor fuerte o que empeora, recomienda consultar a un fisioterapeuta.",
    "Todo cambio de objetivo, desactivación o activación que recomiendes hazlo llamando a su función, no solo con texto: una llamada por ejercicio. El usuario aprueba o rechaza cada una; no des por hecho ningún cambio.",
    "Atiende las peticiones del comentario. Si no conviene cambiar nada, no llames a ninguna función.",
  ].join("\n");

  const lines = [
    "Dolencias actuales:",
    ...(injuries.length
      ? injuries.map((injury) => `- ${injury}`)
      : ["- ninguna"]),
    "",
    "Ejercicios disponibles (id: nombre; claves; estado):",
    ...catalog.map((exercise) => {
      const keys = exerciseVariables(exercise)
        .map((variable) => variable.var)
        .join(",");
      const timed = exercise.tracking === "time" ? ",minutos" : "";
      const state =
        exercise.id in disabled
          ? `desactivado (${disabled[exercise.id] || "sin motivo"})`
          : "activo";
      return `- ${exercise.id}: ${exercise.name}; ${keys}${timed}; ${state}`;
    }),
    "",
    `Sesión del ${session.day}:`,
    ...session.items.map(({ exercise, entry, previous }) => {
      const before = previous
        ? ` (vez anterior: ${describe(exercise, previous)})`
        : "";
      return `- ${exercise.id}: ${describe(exercise, entry)}${before}`;
    }),
    "",
    "Cómo ha ido:",
    `- Dolor o molestias: ${answers.pain}/10`,
    `- Esfuerzo: ${answers.effort}/10`,
    `- Ejercicios que han molestado: ${answers.bothered.join(", ") || "ninguno"}`,
    `- Comentario: ${answers.comment.trim() || "sin comentarios"}`,
  ];
  return [
    { role: "system", content: system },
    { role: "user", content: lines.join("\n") },
  ];
}

/**
 * Bucle de function calling: recoge las propuestas de la IA (sin aplicarlas)
 * hasta que contesta con texto.
 */
export async function runEvaluation(
  messages: ChatMessage[],
  catalog: Exercise[],
  disabled: Record<string, string>,
  ask: (
    messages: ChatMessage[],
    toolChoice: "auto" | "none",
  ) => Promise<GroqReply>,
): Promise<Evaluation> {
  const proposals = new Map<string, Proposal>();
  const off = new Set(Object.keys(disabled));
  const chat = [...messages];
  let text = "";
  for (let round = 1; round <= MAX_ROUNDS; round += 1) {
    let reply: GroqReply;
    try {
      reply = await ask(chat, round === MAX_ROUNDS ? "none" : "auto");
    } catch (error) {
      // Si ya hay propuestas, no se pierden por un límite en la última vuelta.
      if (proposals.size) break;
      throw error;
    }
    text = reply.content || text;
    if (!reply.toolCalls.length) break;
    chat.push({
      role: "assistant",
      content: reply.content || null,
      tool_calls: reply.toolCalls,
    });
    for (const call of reply.toolCalls) {
      // Un objetivo para algo que se propone activar también es válido.
      const enabling = [...proposals.values()]
        .filter((item) => item.type === "enable")
        .map((item) => item.exerciseId);
      const proposal = readToolCall(
        call.function.name,
        call.function.arguments,
        catalog,
        off,
      );
      let result = "Anotado. Pendiente de que el usuario lo apruebe.";
      if ("error" in proposal) {
        result = proposal.error;
      } else if (
        proposal.type === "change" &&
        off.has(proposal.exerciseId) &&
        !enabling.includes(proposal.exerciseId)
      ) {
        result = "Está desactivado: actívalo antes.";
      } else {
        proposals.set(`${proposal.type}:${proposal.exerciseId}`, proposal);
      }
      chat.push({ role: "tool", tool_call_id: call.id, content: result });
    }
  }
  return {
    text,
    proposals: [...proposals.values()],
  };
}
