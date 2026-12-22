import { createPinia, setActivePinia } from "pinia";
import { describe, expect, it } from "vitest";
import { askGroq, GROQ_URL } from "../src/ai/groqClient";
import { loadCatalog } from "../src/catalog";
import {
  buildEvaluationMessages,
  lastSession,
  parseEvaluation,
} from "../src/evaluation";
import { parsePlan } from "../src/plan";
import { database } from "../src/storage/database";
import { useWorkoutStore } from "../src/stores/workout";
import type { HistoryEntry } from "../src/types";

const catalog = loadCatalog();
const set = (exerciseId: string, day: number, peso: number): HistoryEntry => ({
  exerciseId,
  mode: "sets",
  values: { peso, repeticiones: 10 },
  date: new Date(2026, 0, day, 10).toISOString(),
});
const reply = `Bien. Baja la prensa.

\`\`\`gymmy-plan
{"gymmy": 1, "targets": {"pec-deck": {"values": {"peso": 30}}}, "avoid": {"prensa-piernas": "trocánter"}}
\`\`\``;

describe("evaluación con Groq", () => {
  it("toma el último día entrenado y lo anterior como referencia", () => {
    const session = lastSession(catalog, [
      set("pec-deck", 1, 20),
      set("remo-sentado", 1, 25),
      set("pec-deck", 3, 25),
    ])!;
    expect(session.day).toBe("2026-01-03");
    expect(session.items.map((item) => item.exercise.id)).toEqual(["pec-deck"]);
    expect(session.items[0].previous?.values?.peso).toBe(20);
    const [, user] = buildEvaluationMessages(session, {
      hipPain: 4,
      effort: 7,
      bothered: ["pec-deck"],
      comment: "",
    });
    expect(user.content).toContain("labrum");
    expect(user.content).toContain("4/10");
    expect(user.content).toContain("id: pec-deck");
    expect(lastSession(catalog, [])).toBeNull();
  });

  it("separa el texto de los cambios, también si solo hay que evitar", () => {
    const evaluation = parseEvaluation(reply, catalog);
    expect(evaluation.text).toBe("Bien. Baja la prensa.");
    expect(evaluation.adjustment?.avoid).toEqual({
      "prensa-piernas": "trocánter",
    });
    expect(parseEvaluation("Todo bien.", catalog).adjustment).toBeNull();
    const avoidOnly = '{"gymmy": 1, "avoid": {"pec-deck": "x"}}';
    expect(parseEvaluation(avoidOnly, catalog).adjustment).not.toBeNull();
    expect(parsePlan(avoidOnly, catalog).ok).toBe(false);
  });

  it("fusiona los cambios sin perder el plan anterior ni tus valores", async () => {
    setActivePinia(createPinia());
    await database.open();
    await Promise.all([
      database.plans.clear(),
      database.exerciseValues.clear(),
      database.history.clear(),
    ]);
    const store = useWorkoutStore();
    const plan = parsePlan(
      JSON.stringify({
        gymmy: 1,
        routines: [{ name: "A", days: ["lun"], exercises: ["prensa-piernas"] }],
        targets: {
          "remo-sentado": { values: { peso: 30, repeticiones: 10 } },
        },
        avoid: { "curl-biceps": "codo" },
      }),
      catalog,
    );
    if (!plan.ok) throw new Error(plan.error);
    await database.plans.put({
      id: "current",
      plan: plan.plan,
      receivedAt: new Date().toISOString(),
    });
    await store.load();
    store.updateDraft("remo-sentado", "peso", "35");
    await store.applyAdjustment(parseEvaluation(reply, catalog).adjustment!);
    const saved = store.planRecord!.plan;
    expect(saved.routines).toHaveLength(1);
    expect(saved.routines[0].exercises).toEqual([]);
    expect(Object.keys(saved.avoid!).sort()).toEqual([
      "curl-biceps",
      "prensa-piernas",
    ]);
    expect(saved.targets["remo-sentado"]).toBeDefined();
    expect(store.values["remo-sentado"].peso).toBe("35");
    expect(store.values["pec-deck"].peso).toBe("30");
  });

  it("envía la clave solo en la cabecera y traduce los errores", async () => {
    let sent: { url: string; init: RequestInit } | null = null;
    const ok = (async (url: string, init: RequestInit) => {
      sent = { url, init };
      return new Response(
        JSON.stringify({ choices: [{ message: { content: " Vale " } }] }),
      );
    }) as unknown as typeof fetch;
    await expect(askGroq("clave", [], ok)).resolves.toBe("Vale");
    expect(sent!.url).toBe(GROQ_URL);
    expect(String(sent!.init.body)).not.toContain("clave");
    const limited = (async () =>
      new Response("", { status: 429 })) as unknown as typeof fetch;
    await expect(askGroq("clave", [], limited)).rejects.toThrow(/límite/);
  });
});
