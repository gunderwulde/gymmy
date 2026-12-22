import { exerciseVariables, formatVariableValues } from "./variables";
import type { Exercise } from "./types";

export interface Routine {
  id: string;
  name: string;
  /** Días de la semana (`lun`…`dom`) en los que toca la rutina. */
  days: string[];
  exercises: string[];
}

export interface PlanTarget {
  values: Record<string, number>;
  /** Duración objetivo en minutos (actividades temporizadas). */
  minutes?: number;
}

export interface Plan {
  routines: Routine[];
  targets: Record<string, PlanTarget>;
  /** Ejercicios que se hacen todos los días (calentamiento). */
  daily: string[];
  /** Ejercicios a evitar por las lesiones, con el motivo. */
  avoid?: Record<string, string>;
  notes: string;
}

export interface PlanRecord {
  id: "current";
  plan: Plan;
  receivedAt: string;
}

const number = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });

export function localDayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Añade cambios parciales al plan actual sin perder el resto. */
export function mergePlan(current: Plan | null, changes: Plan): Plan {
  const avoid = { ...current?.avoid, ...changes.avoid };
  const targets: Record<string, PlanTarget> = { ...current?.targets };
  for (const [id, target] of Object.entries(changes.targets)) {
    targets[id] = {
      ...targets[id],
      ...target,
      values: { ...targets[id]?.values, ...target.values },
    };
  }
  for (const id of Object.keys(avoid)) delete targets[id];
  return {
    routines: (current?.routines ?? []).map((routine) => ({
      ...routine,
      exercises: routine.exercises.filter((id) => !(id in avoid)),
    })),
    targets,
    daily: (current?.daily ?? []).filter((id) => !(id in avoid)),
    avoid,
    notes: current?.notes ?? "",
  };
}

/** Texto compacto del objetivo, p. ej. «42,5 kg × 10» o «20 min · Inclinación: 1». */
export function targetText(exercise: Exercise, target: PlanTarget): string {
  const { peso, repeticiones, ...rest } = target.values;
  const parts: string[] = [];
  if (target.minutes !== undefined) {
    parts.push(`${number.format(target.minutes)} min`);
  }
  if (peso !== undefined && repeticiones !== undefined) {
    parts.push(`${number.format(peso)} kg × ${number.format(repeticiones)}`);
  } else {
    if (peso !== undefined) parts.push(`${number.format(peso)} kg`);
    if (repeticiones !== undefined) {
      parts.push(`${number.format(repeticiones)} rep.`);
    }
  }
  const others = formatVariableValues(exerciseVariables(exercise), rest);
  if (others) parts.push(others);
  return parts.join(" · ");
}
