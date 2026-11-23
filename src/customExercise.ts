import { parseVariableValue } from "./variables";
import type { Exercise, ExerciseType, ExerciseVariable } from "./types";

export const PLACEHOLDER_IMAGE = "assets/icons/image-placeholder.svg";
export const MAX_NAME_LENGTH = 40;

export const GROUP_OPTIONS: Array<{ id: string; label: string }> = [
  { id: "chest", label: "Pecho" },
  { id: "back", label: "Espalda" },
  { id: "shoulders", label: "Hombros" },
  { id: "arms", label: "Brazos" },
  { id: "legs", label: "Piernas" },
  { id: "glutes", label: "Glúteos" },
  { id: "core", label: "Core" },
  { id: "cardio", label: "Cardio" },
];

export type TimedVariable = "none" | "inclinacion" | "resistencia";

const TIMED_VARIABLES: Record<
  Exclude<TimedVariable, "none">,
  ExerciseVariable
> = {
  inclinacion: { var: "inclinacion", txt: "Inclinación (%)", default: 0 },
  resistencia: { var: "resistencia", txt: "Resistencia", default: 1 },
};

export interface NewExerciseInput {
  name: string;
  type: ExerciseType;
  muscleGroup: string;
  tracking: "sets" | "time";
  /** Peso inicial en kg (solo series). */
  weight: string;
  /** Repeticiones iniciales (solo series). */
  reps: string;
  /** Variable opcional (solo actividades temporizadas). */
  timedVariable: TimedVariable;
}

export type BuiltExercise =
  { ok: true; exercise: Exercise } | { ok: false; error: string };

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function slugify(text: string): string {
  return normalize(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Valida el formulario y construye el ejercicio. El id se genera a partir del
 * nombre y se hace único frente al catálogo actual; nunca se renombra.
 */
export function buildCustomExercise(
  input: NewExerciseInput,
  catalog: Exercise[],
): BuiltExercise {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Escribe un nombre." };
  if (name.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      error: `El nombre no puede superar ${MAX_NAME_LENGTH} caracteres.`,
    };
  }
  const slug = slugify(name);
  if (!slug) return { ok: false, error: "El nombre debe incluir letras." };
  if (catalog.some((item) => normalize(item.name) === normalize(name))) {
    return { ok: false, error: "Ya existe un ejercicio con ese nombre." };
  }
  if (!GROUP_OPTIONS.some((group) => group.id === input.muscleGroup)) {
    return { ok: false, error: "Elige un grupo muscular." };
  }

  const ids = new Set(catalog.map((item) => item.id));
  let id = slug;
  for (let n = 2; ids.has(id); n += 1) id = `${slug}-${n}`;

  const exercise: Exercise = {
    id,
    name,
    type: input.type === "exercise" ? "exercise" : "machine",
    muscleGroup: input.muscleGroup,
    image: PLACEHOLDER_IMAGE,
  };

  if (input.tracking === "time") {
    exercise.tracking = "time";
    if (input.timedVariable !== "none") {
      exercise.v1 = { ...TIMED_VARIABLES[input.timedVariable] };
    }
    return { ok: true, exercise };
  }

  const weightVariable: ExerciseVariable = {
    var: "peso",
    txt: "Peso (kg)",
    default: 0,
  };
  const repsVariable: ExerciseVariable = {
    var: "repeticiones",
    txt: "Repeticiones",
    default: 1,
  };
  const weight = parseVariableValue(input.weight, weightVariable);
  if (weight === null) {
    return { ok: false, error: "Indica un peso válido (0 o más)." };
  }
  const reps = parseVariableValue(input.reps, repsVariable);
  if (reps === null) {
    return {
      ok: false,
      error: "Indica un número entero de repeticiones (mínimo 1).",
    };
  }
  exercise.v1 = { ...weightVariable, default: weight };
  exercise.v2 = { ...repsVariable, default: reps };
  return { ok: true, exercise };
}
