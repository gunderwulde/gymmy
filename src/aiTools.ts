import type { ToolDefinition } from "./ai/groqClient";
import { targetText, type PlanTarget } from "./plan";
import type { Exercise } from "./types";
import {
  exerciseVariables,
  formatVariableValues,
  parseVariableValue,
} from "./variables";

/** Cambio que propone la IA; no se aplica hasta que el usuario lo acepta. */
export type Proposal = { exerciseId: string; reason: string } & (
  | { type: "change"; target: PlanTarget }
  | { type: "disable" }
  | { type: "enable" }
);

const NAMES: Record<string, Proposal["type"]> = {
  cambiar_objetivo: "change",
  desactivar_ejercicio: "disable",
  activar_ejercicio: "enable",
};

const id = { type: "string", description: "Id del ejercicio." };
const motivo = { type: "string", description: "Motivo en una frase corta." };

function tool(
  name: string,
  description: string,
  extra: Record<string, object> = {},
): ToolDefinition {
  return {
    type: "function",
    function: {
      name,
      description,
      parameters: {
        type: "object",
        properties: { id, motivo, ...extra },
        required: ["id", "motivo"],
      },
    },
  };
}

export const TOOLS: ToolDefinition[] = [
  tool(
    "cambiar_objetivo",
    "Propone el objetivo del próximo día para un ejercicio activo.",
    {
      valores: {
        type: "object",
        description: "Claves del ejercicio y su número, p. ej. peso.",
        additionalProperties: { type: "number" },
      },
      minutos: {
        type: "number",
        description: "Solo actividades temporizadas.",
      },
    },
  ),
  tool("desactivar_ejercicio", "Propone dejar de hacer un ejercicio."),
  tool("activar_ejercicio", "Propone volver a hacer un ejercicio desactivado."),
];

/**
 * Valida una llamada de la IA. Devuelve la propuesta o el error que se le
 * responde para que la corrija.
 */
export function readToolCall(
  name: string,
  json: string,
  catalog: Exercise[],
  disabled: ReadonlySet<string>,
): Proposal | { error: string } {
  const type = NAMES[name];
  if (!type) return { error: `Función desconocida: ${name}.` };
  let args: Record<string, unknown>;
  try {
    args = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return { error: "Los argumentos no son JSON válido." };
  }
  const exercise = catalog.find((item) => item.id === args?.id);
  if (!exercise) return { error: "No existe ese id de ejercicio." };
  const base = {
    exerciseId: exercise.id,
    reason: typeof args.motivo === "string" ? args.motivo.trim() : "",
  };
  if (type === "disable") {
    return disabled.has(exercise.id)
      ? { error: "Ese ejercicio ya está desactivado." }
      : { ...base, type };
  }
  if (type === "enable") {
    return disabled.has(exercise.id)
      ? { ...base, type }
      : { error: "Ese ejercicio ya está activo." };
  }

  const target: PlanTarget = { values: {} };
  const values = (args.valores ?? {}) as Record<string, unknown>;
  for (const [key, value] of Object.entries(values)) {
    const variable = exerciseVariables(exercise).find((v) => v.var === key);
    const parsed = variable
      ? parseVariableValue(String(value), variable)
      : null;
    if (parsed === null) return { error: `Valor o clave no válidos: ${key}.` };
    target.values[key] = parsed;
  }
  if (
    exercise.tracking === "time" &&
    typeof args.minutos === "number" &&
    args.minutos > 0
  ) {
    target.minutes = args.minutos;
  }
  if (!Object.keys(target.values).length && target.minutes === undefined) {
    return { error: "Falta el nuevo valor." };
  }
  return { ...base, type, target };
}

/** Texto de la propuesta para pedir consentimiento. */
export function describeProposal(
  proposal: Proposal,
  catalog: Exercise[],
  current: Record<string, Record<string, string>>,
): { title: string; detail: string } {
  const exercise = catalog.find((item) => item.id === proposal.exerciseId)!;
  if (proposal.type === "disable") {
    return { title: `Desactivar ${exercise.name}`, detail: "" };
  }
  if (proposal.type === "enable") {
    return { title: `Activar ${exercise.name}`, detail: "" };
  }
  const before: Record<string, number> = {};
  for (const variable of exerciseVariables(exercise)) {
    const value = parseVariableValue(
      current[exercise.id]?.[variable.var] ?? "",
      variable,
    );
    if (value !== null && variable.var in proposal.target.values) {
      before[variable.var] = value;
    }
  }
  const from = formatVariableValues(exerciseVariables(exercise), before);
  const to = targetText(exercise, proposal.target);
  return {
    title: `Cambiar ${exercise.name}`,
    detail: from ? `${from} → ${to}` : to,
  };
}
