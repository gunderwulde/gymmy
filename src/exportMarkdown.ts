import { buildProgressSeries } from "./progress";
import { PLAN_FENCE, PLAN_VERSION, type Plan } from "./plan";
import { exerciseVariables, formatVariableValues } from "./variables";
import { formatElapsedTime } from "./timer";
import type { Exercise, HistoryEntry } from "./types";

const GROUP_NAMES: Record<string, string> = {
  chest: "Pecho",
  back: "Espalda",
  shoulders: "Hombros",
  arms: "Brazos",
  legs: "Piernas",
  glutes: "Glúteos",
  core: "Core",
  cardio: "Cardio",
};

/** Sesiones recientes que se detallan por ejercicio. */
export const RECENT_SESSIONS = 8;

const number = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });

function localDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function describeEntry(exercise: Exercise, entry: HistoryEntry): string {
  const values = formatVariableValues(
    exerciseVariables(exercise),
    entry.values,
  );
  if (entry.mode !== "time") return values;
  return [formatElapsedTime(entry.durationSeconds * 1000), values]
    .filter(Boolean)
    .join(", ");
}

function section(
  exercise: Exercise,
  history: HistoryEntry[],
  formatter: (entry: HistoryEntry) => string,
): string[] {
  const own = history.filter((entry) => entry.exerciseId === exercise.id);
  const series = buildProgressSeries(exercise, own);
  const lines = [
    `### ${exercise.name}`,
    "",
    `- Id: \`${exercise.id}\` · Variables (clave = etiqueta): ${
      exerciseVariables(exercise)
        .map((variable) => `${variable.var} = ${variable.txt}`)
        .join(", ") || "ninguna"
    }${exercise.tracking === "time" ? " · Actividad temporizada (objetivo en minutos)" : ""}`,
    `- Tipo: ${exercise.type === "machine" ? "máquina" : "peso libre"} · Grupo: ${GROUP_NAMES[exercise.muscleGroup] ?? exercise.muscleGroup}`,
  ];
  if (!own.length) {
    lines.push("- Sin registros todavía.", "");
    return lines;
  }
  const points = series.points;
  const first = points[0];
  const last = points.at(-1);
  lines.push(`- Días con registro: ${points.length}`);
  if (first && last) {
    const unit = series.unit ? ` ${series.unit}` : "";
    const delta = last.value - first.value;
    lines.push(
      `- ${series.title}: ${number.format(first.value)}${unit} → ${number.format(last.value)}${unit} (${delta >= 0 ? "+" : "−"}${number.format(Math.abs(delta))}${unit}) entre ${localDay(new Date(first.date))} y ${localDay(new Date(last.date))}`,
    );
  }
  lines.push("", "| Fecha | Registro |", "| --- | --- |");
  for (const entry of [...own]
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, RECENT_SESSIONS)) {
    lines.push(
      `| ${localDay(new Date(entry.date))} | ${formatter(entry) || "—"} |`,
    );
  }
  lines.push("");
  return lines;
}

/**
 * Genera un informe en Markdown con el catálogo y el historial, listo para
 * pasárselo a una IA junto con la petición de sugerencias de mejora.
 */
export function buildRoutineMarkdown(
  catalog: Exercise[],
  history: HistoryEntry[],
  now = new Date(),
  plan: Plan | null = null,
): string {
  const lines: string[] = [
    "# Mis rutinas de gimnasio (Gymmy)",
    "",
    `Exportado el ${localDay(now)}.`,
    "",
    "## Cómo debes trabajar (importante)",
    "",
    "- Antes de darme el plan, hazme las preguntas que necesites para ajustarlo (objetivo, tiempo por sesión, molestias recientes, material, etc.).",
    "- Hazme **una sola pregunta cada vez** y espera mi respuesta antes de la siguiente. Máximo 6 preguntas, cortas.",
    "- Respuestas breves: sin introducciones ni explicaciones largas. No me expliques lo que no te pido.",
    `- Cuando tengas lo necesario, responde con un resumen de **5 líneas como máximo** y el bloque \`${PLAN_FENCE}\` del final. Nada más.`,
    "",
    "## Mis lesiones (condicionan todo el plan)",
    "",
    ...INJURIES.map((injury) => `- ${injury}`),
    "",
    "Ante la duda, elige la opción más conservadora y no me hagas entrenar con dolor.",
    "",
    ...currentRoutinesSection(plan, catalog),
    "## Disponibilidad",
    "",
    "- Voy al gimnasio **3 días por semana**. Reparte las rutinas en 3 días (con descanso entre ellos).",
    "",
    "## Petición",
    "",
    "Actúa como entrenador personal. Analiza mis ejercicios y su evolución y dime (muy breve):",
    "",
    "1. Qué grupos musculares tengo descuidados o desequilibrados.",
    "2. Qué ejercicios están estancados y cómo progresar (carga, repeticiones, frecuencia).",
    "3. Qué ejercicios añadirías o cambiarías, y cómo organizar una semana tipo.",
    "4. Señales de sobreentrenamiento o riesgos que veas.",
    "5. Qué ejercicios de la lista debo **evitar** o modificar por mis lesiones, con el motivo. No los incluyas en ninguna rutina.",
    "6. Alternativas más seguras (aunque no estén en la lista) para que yo decida si las añado.",
    "7. Un calentamiento para cada rutina (ver reglas del protocolo).",
    "",
    "Notas sobre los datos: los pesos están en kg; el «1RM estimado» es la media de las fórmulas de Epley y Brzycki (con un máximo de 12 repeticiones); si hay varios registros el mismo día se toma el mejor.",
    "",
    "## Resumen",
    "",
  ];

  const byGroup = new Map<string, number>();
  for (const entry of history) {
    const exercise = catalog.find((item) => item.id === entry.exerciseId);
    if (!exercise) continue;
    byGroup.set(
      exercise.muscleGroup,
      (byGroup.get(exercise.muscleGroup) ?? 0) + 1,
    );
  }
  lines.push(
    `- Ejercicios en el catálogo: ${catalog.length}`,
    `- Registros totales: ${history.length}`,
  );
  if (history.length) {
    const days = new Set(
      history.map((entry) => localDay(new Date(entry.date))),
    );
    const dates = history.map((entry) => Date.parse(entry.date));
    lines.push(
      `- Días con entrenamiento: ${days.size} (del ${localDay(new Date(Math.min(...dates)))} al ${localDay(new Date(Math.max(...dates)))})`,
    );
    lines.push(
      `- Registros por grupo muscular: ${[...byGroup.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([group, count]) => `${GROUP_NAMES[group] ?? group} ${count}`)
        .join(", ")}`,
    );
  }
  lines.push("", "## Ejercicios", "");
  for (const exercise of catalog) {
    lines.push(
      ...section(exercise, history, (entry) => describeEntry(exercise, entry)),
    );
  }
  lines.push(...protocolSection(catalog));
  return `${lines.join("\n").trimEnd()}\n`;
}

/** Lesiones del usuario, incluidas en el prompt para que la IA las respete. */
export const INJURIES = [
  "Cadera derecha: rotura del labrum (zona de las 12 a las 15 h). Lo que más me molesta es la carga sobre el trocánter (lateral de la cadera): evita lo que lo cargue o comprima.",
  "Hombro izquierdo: luxación antigua; ahora sin molestias (no lo limites salvo riesgo claro).",
  "Codo derecho: epicondilitis; ahora sin molestias (no lo limites salvo riesgo claro).",
];

function currentRoutinesSection(
  plan: Plan | null,
  catalog: Exercise[],
): string[] {
  if (!plan?.routines.length) return [];
  const names = new Map(
    catalog.map((exercise) => [exercise.id, exercise.name]),
  );
  return [
    "## Mis rutinas actuales",
    "",
    "**Mantén estas rutinas tal como están**: conserva su `id` y su `name` exactos y sus días. Cámbialos solo si es imprescindible y dímelo en una línea. Lo normal es ajustar ejercicios y objetivos dentro de cada rutina, sin renombrarla.",
    "",
    ...plan.routines.map(
      (routine) =>
        `- \`${routine.id}\` · ${routine.name} · días: ${routine.days.join(", ") || "sin días"} · ejercicios: ${routine.exercises.map((id) => names.get(id) ?? id).join(", ") || "ninguno"}`,
    ),
    "",
  ];
}

export const EXPORT_FILE_NAME = "gymmy-rutinas.md";

function protocolSection(catalog: Exercise[]): string[] {
  const warmups = catalog.filter((exercise) => exercise.tracking === "time");
  const warmup = warmups[0];
  const sample = catalog.find(
    (exercise) => exercise.tracking !== "time" && exercise.v1?.var === "peso",
  );
  const avoidSample = catalog.find(
    (exercise) => exercise.tracking !== "time" && exercise.id !== sample?.id,
  );
  const example = JSON.stringify(
    {
      gymmy: PLAN_VERSION,
      routines: [
        {
          id: "empuje",
          name: "Empuje",
          days: ["lun", "jue"],
          exercises: [
            ...(warmup ? [warmup.id] : []),
            ...(sample ? [sample.id] : []),
          ],
        },
      ],
      targets: {
        ...(sample
          ? { [sample.id]: { values: { peso: 42.5, repeticiones: 10 } } }
          : {}),
        ...(warmup ? { [warmup.id]: { minutes: 10 } } : {}),
      },
      avoid: avoidSample
        ? { [avoidSample.id]: "motivo breve (lesión afectada)" }
        : {},
      notes: "Texto breve opcional con el motivo de los cambios.",
    },
    null,
    2,
  );
  return [
    "",
    "## Protocolo de respuesta (importante)",
    "",
    `Responde con tus comentarios y, al final, **un único bloque de código** con la etiqueta \`${PLAN_FENCE}\` que contenga JSON válido. Gymmy lo leerá automáticamente. Reglas:`,
    "",
    `- \`"gymmy": ${PLAN_VERSION}\` es obligatorio.`,
    "- `routines`: lista de rutinas con `id`, `name`, `days` (`lun`, `mar`, `mie`, `jue`, `vie`, `sab`, `dom`) y `exercises` (ids de arriba). Cada día de la semana en como mucho una rutina. Uso 3 días por semana.",
    "- `targets`: objetivo del **próximo entrenamiento** por id de ejercicio. `values` usa las claves de cada ejercicio (números; `repeticiones` entero ≥ 1; pesos en kg). En actividades temporizadas usa `minutes`.",
    "- Usa solo ids y claves que aparezcan en este documento. No añadas ejercicios nuevos.",
    ...(warmups.length
      ? [
          `- Calentamiento: cada rutina empieza con **un** calentamiento a tu elección entre: ${warmups
            .map((exercise) => `\`${exercise.id}\` (${exercise.name})`)
            .join(
              ", ",
            )}. No tiene por qué ser siempre el mismo ni la cinta. Inclúyelo como **primer** elemento de \`exercises\` y pon su duración en \`targets\` con \`minutes\` (10-20).`,
        ]
      : []),
    "- `avoid`: ejercicios de la lista que debo evitar por mis lesiones (id → motivo breve). Gymmy los marcará en rojo y los quitará de rutinas y objetivos.",
    "- Si ya tengo rutinas (sección «Mis rutinas actuales»), reutiliza sus `id` y `name` sin cambiarlos.",
    "- `notes` es opcional.",
    "",
    "Ejemplo del formato:",
    "",
    `\`\`\`${PLAN_FENCE}`,
    example,
    "```",
  ];
}
