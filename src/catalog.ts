import catalogData from "../data/exercises.json";
import type { Exercise, ExerciseVariable, ExerciseZone } from "./types";

const ZONE_BY_GROUP: Record<string, Exclude<ExerciseZone, "all">> = {
  chest: "upper",
  back: "upper",
  shoulders: "upper",
  arms: "upper",
  core: "upper",
  legs: "lower",
  glutes: "lower",
  cardio: "cardio",
};

export function exerciseZone(muscleGroup: string): ExerciseZone {
  return ZONE_BY_GROUP[muscleGroup] ?? "all";
}

const REQUIRED_GROUPS = new Set([
  "chest",
  "back",
  "shoulders",
  "arms",
  "legs",
  "glutes",
  "core",
  "cardio",
]);

function isExerciseVariable(value: unknown): value is ExerciseVariable {
  if (!value || typeof value !== "object") return false;
  const variable = value as Record<string, unknown>;
  return (
    typeof variable.var === "string" &&
    /^[a-z][a-z0-9_-]*$/.test(variable.var) &&
    typeof variable.txt === "string" &&
    variable.txt.trim() !== "" &&
    typeof variable.default === "number" &&
    Number.isFinite(variable.default) &&
    variable.default >= 0 &&
    (variable.var !== "repeticiones" ||
      (Number.isInteger(variable.default) && variable.default >= 1))
  );
}

export function validateCatalog(value: unknown): Exercise[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(
      "El catálogo de ejercicios está vacío o no tiene un formato válido.",
    );
  }
  const ids = new Set<string>();
  for (const item of value) {
    if (
      !item ||
      typeof item !== "object" ||
      !("id" in item) ||
      typeof item.id !== "string" ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) ||
      !("name" in item) ||
      typeof item.name !== "string" ||
      item.name.trim() === "" ||
      !("type" in item) ||
      !["machine", "exercise"].includes(String(item.type)) ||
      ("tracking" in item &&
        !["sets", "time"].includes(String(item.tracking))) ||
      !("muscleGroup" in item) ||
      typeof item.muscleGroup !== "string" ||
      !REQUIRED_GROUPS.has(item.muscleGroup) ||
      !("image" in item) ||
      typeof item.image !== "string" ||
      !/^assets\/exercises\/[a-z0-9-]+\.(?:svg|webp)$/.test(item.image)
    ) {
      throw new Error(
        `Hay una entrada incompleta o inválida en el catálogo${item && "id" in item ? ` (${String(item.id)})` : ""}.`,
      );
    }
    const exercise = item as Exercise;
    const variables = [exercise.v1, exercise.v2, exercise.v3];
    const configuredVariables = variables.filter(
      (variable): variable is ExerciseVariable => variable !== undefined,
    );
    const variableNames = new Set<string>();
    const hasInvalidVariable = configuredVariables.some((variable) => {
      if (!isExerciseVariable(variable) || variableNames.has(variable.var)) {
        return true;
      }
      variableNames.add(variable.var);
      return false;
    });
    const hasGap = variables.some(
      (variable, index) =>
        variable === undefined &&
        variables.slice(index + 1).some((later) => later !== undefined),
    );
    if (
      hasInvalidVariable ||
      hasGap ||
      ("defaultWeight" in item && item.defaultWeight !== undefined) ||
      ("defaultReps" in item && item.defaultReps !== undefined)
    ) {
      throw new Error(
        `Las variables de «${exercise.id}» están incompletas o son inválidas.`,
      );
    }
    if (exercise.tracking === "time") {
      if (exercise.v2 || exercise.v3) {
        throw new Error(
          `La actividad por tiempo «${exercise.id}» solo puede definir v1.`,
        );
      }
    } else if (configuredVariables.length === 0) {
      throw new Error(
        `El ejercicio «${exercise.id}» debe definir al menos una variable.`,
      );
    }
    if (ids.has(exercise.id)) {
      throw new Error(
        `El catálogo contiene el identificador duplicado «${exercise.id}».`,
      );
    }
    ids.add(exercise.id);
  }
  return value as Exercise[];
}

export function loadCatalog(): Exercise[] {
  return validateCatalog(catalogData);
}

export function latestEntry<T extends { exerciseId: string; date: string }>(
  history: T[],
  exerciseId: string,
): T | null {
  let latest: T | null = null;
  for (const entry of history) {
    if (
      entry.exerciseId === exerciseId &&
      (!latest || Date.parse(entry.date) > Date.parse(latest.date))
    ) {
      latest = entry;
    }
  }
  return latest;
}

export function doneOnDay(
  history: Array<{ exerciseId: string; date: string }>,
  exerciseId: string,
  day: Date,
): boolean {
  return history.some((entry) => {
    if (entry.exerciseId !== exerciseId) return false;
    const date = new Date(entry.date);
    return (
      date.getFullYear() === day.getFullYear() &&
      date.getMonth() === day.getMonth() &&
      date.getDate() === day.getDate()
    );
  });
}

/** El cardio (calentamiento) cuenta como un solo ejercicio. */
function usageKey(item: { id: string; muscleGroup?: string }): string {
  // El asterisco no puede aparecer en un id, así que no choca con ninguno.
  return item.muscleGroup === "cardio" ? "*cardio" : item.id;
}

/** Como `doneOnDay`, pero hacer un cardio marca como hechos todos los cardio. */
export function doneOnDayAsOne(
  catalog: Array<{ id: string; muscleGroup?: string }>,
  history: Array<{ exerciseId: string; date: string }>,
  exercise: { id: string; muscleGroup?: string },
  day: Date,
): boolean {
  const key = usageKey(exercise);
  return catalog.some(
    (item) => usageKey(item) === key && doneOnDay(history, item.id, day),
  );
}

/**
 * Primero lo que lleva más tiempo sin usarse: los nunca usados, en el orden del
 * catálogo, y después por último uso, del más antiguo al más reciente. El cardio
 * comparte la fecha de su último uso, así que se mueve en bloque (dentro, primero
 * el que lleva más sin hacerse). Los ejercicios a evitar van siempre al final.
 */
export function sortByLeastRecentUse<
  T extends { id: string; muscleGroup?: string },
>(
  catalog: T[],
  history: Array<{ exerciseId: string; date: string }>,
  avoidIds: ReadonlySet<string> = new Set(),
): T[] {
  const ownDates = new Map<string, number>();
  for (const entry of history) {
    const date = Date.parse(entry.date);
    if (date > (ownDates.get(entry.exerciseId) ?? 0)) {
      ownDates.set(entry.exerciseId, date);
    }
  }
  const sharedDates = new Map<string, number>();
  for (const item of catalog) {
    const key = usageKey(item);
    sharedDates.set(
      key,
      Math.max(sharedDates.get(key) ?? 0, ownDates.get(item.id) ?? 0),
    );
  }
  const own = (item: T) => ownDates.get(item.id) ?? 0;
  const shared = (item: T) => sharedDates.get(usageKey(item)) ?? 0;
  return [...catalog].sort(
    (a, b) =>
      Number(avoidIds.has(a.id)) - Number(avoidIds.has(b.id)) ||
      shared(a) - shared(b) ||
      own(a) - own(b),
  );
}
