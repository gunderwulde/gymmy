import type { ChatMessage } from "./ai/groqClient";
import { INJURIES } from "./exportMarkdown";
import {
  PLAN_FENCE,
  PLAN_VERSION,
  localDayKey,
  parsePlan,
  type Plan,
} from "./plan";
import { formatElapsedTime } from "./timer";
import type { Exercise, HistoryEntry } from "./types";
import { exerciseVariables, formatVariableValues } from "./variables";

export interface SessionAnswers {
  /** 0 (nada) a 10 (máximo). */
  hipPain: number;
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
  /** Cambios propuestos (solo objetivos y ejercicios a evitar), o `null`. */
  adjustment: Plan | null;
  warnings: string[];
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
  avoid: Record<string, string> = {},
): ChatMessage[] {
  const system = [
    "Eres un entrenador personal prudente. Responde en español.",
    "Evalúa la sesión teniendo en cuenta las lesiones. Máximo 6 líneas cortas, sin introducciones.",
    "Si hay dolor fuerte o que empeora, recomienda consultar a un fisioterapeuta.",
    `Solo si conviene cambiar algo, añade al final un bloque \`\`\`${PLAN_FENCE} con JSON:`,
    `{"gymmy": ${PLAN_VERSION}, "targets": {"id": {"values": {"clave": número}, "minutes": número}}, "avoid": {"id": "motivo breve"}}`,
    "`targets` es el objetivo del próximo día: usa solo los ids y claves dados; `minutes` solo en actividades temporizadas. `avoid` solo si un ejercicio debe dejar de hacerse.",
  ].join("\n");

  const lines = [
    "Lesiones:",
    ...INJURIES.map((injury) => `- ${injury}`),
    "",
    `Sesión del ${session.day}:`,
    ...session.items.map(({ exercise, entry, previous }) => {
      const keys = exerciseVariables(exercise)
        .map((variable) => variable.var)
        .join(", ");
      const timed = exercise.tracking === "time" ? ", temporizado" : "";
      const before = previous
        ? ` (vez anterior: ${describe(exercise, previous)})`
        : "";
      return `- ${exercise.name} [id: ${exercise.id}; claves: ${keys || "ninguna"}${timed}]: ${describe(exercise, entry)}${before}`;
    }),
    "",
    "Cómo ha ido:",
    `- Dolor en el trocánter derecho: ${answers.hipPain}/10`,
    `- Esfuerzo: ${answers.effort}/10`,
    `- Ejercicios que han molestado: ${
      session.items
        .filter(({ exercise }) => answers.bothered.includes(exercise.id))
        .map(({ exercise }) => exercise.name)
        .join(", ") || "ninguno"
    }`,
    `- Comentario: ${answers.comment.trim() || "sin comentarios"}`,
  ];
  const avoided = Object.keys(avoid);
  if (avoided.length) {
    lines.push("", `Ya estoy evitando: ${avoided.join(", ")}.`);
  }
  return [
    { role: "system", content: system },
    { role: "user", content: lines.join("\n") },
  ];
}

/** Separa el texto de la respuesta y los cambios propuestos. */
export function parseEvaluation(
  reply: string,
  catalog: Exercise[],
  avoided: Record<string, string> = {},
): Evaluation {
  const fence = new RegExp(`\`\`\`(?:${PLAN_FENCE}|json)[\\s\\S]*?\`\`\``, "g");
  const text = reply.replace(fence, "").trim();
  const result = parsePlan(reply, catalog, { allowAvoidOnly: true });
  if (!result.ok) return { text, adjustment: null, warnings: [] };
  const targets = { ...result.plan.targets };
  for (const id of Object.keys(avoided)) delete targets[id];
  const adjustment: Plan = { ...result.plan, routines: [], targets };
  const changes =
    Object.keys(targets).length || Object.keys(adjustment.avoid ?? {}).length;
  return {
    text,
    adjustment: changes ? adjustment : null,
    warnings: result.warnings,
  };
}
