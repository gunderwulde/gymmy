import { createPinia, setActivePinia } from "pinia";
import { describe, expect, it } from "vitest";
import { askGroq, GROQ_URL, type GroqReply } from "../src/ai/groqClient";
import { readToolCall } from "../src/aiTools";
import { loadCatalog } from "../src/catalog";
import {
  adviceLines,
  buildEvaluationMessages,
  lastSession,
  runEvaluation,
} from "../src/evaluation";
import { DEFAULT_INJURIES } from "../src/injuries";
import { database, loadInjuries, saveInjuries } from "../src/storage/database";
import { useWorkoutStore } from "../src/stores/workout";
import type { HistoryEntry } from "../src/types";

const catalog = loadCatalog();
const set = (exerciseId: string, day: number, peso: number): HistoryEntry => ({
  exerciseId,
  mode: "sets",
  values: { peso, repeticiones: 10 },
  date: new Date(2026, 0, day, 10).toISOString(),
});
const call = (name: string, args: object) => ({
  id: name,
  type: "function" as const,
  function: { name, arguments: JSON.stringify(args) },
});

describe("evaluación con Groq", () => {
  it("envía la sesión, las dolencias y el estado de cada ejercicio", () => {
    const session = lastSession(catalog, [
      set("pec-deck", 1, 20),
      set("pec-deck", 3, 25),
    ])!;
    expect(session.items[0].previous?.values?.peso).toBe(20);
    const [, user] = buildEvaluationMessages(
      session,
      { pain: 4, effort: 7, bothered: [], comment: "activa la prensa" },
      catalog,
      { "prensa-piernas": "antes dolía" },
      ["rodilla izquierda"],
    );
    expect(user.content).toContain("- rodilla izquierda");
    expect(user.content).toContain("4/10");
    expect(user.content).toContain("desactivado (antes dolía)");
    expect(user.content).toContain("activa la prensa");
    expect(lastSession(catalog, [])).toBeNull();
  });

  it("guarda las dolencias y respeta una lista vacía", async () => {
    await database.open();
    await database.settings.clear();
    expect(await loadInjuries()).toEqual(DEFAULT_INJURIES);
    await saveInjuries([]);
    expect(await loadInjuries()).toEqual([]);
  });

  it("separa las indicaciones, una por aviso", () => {
    expect(adviceLines("- **Baja** el peso\n\n2. Estira.\n2,5 kg más")).toEqual(
      ["Baja el peso", "Estira.", "2,5 kg más"],
    );
    expect(adviceLines("")).toEqual([]);
  });

  it("rechaza llamadas no válidas", () => {
    const off = new Set(["prensa-piernas"]);
    const read = (name: string, args: object) =>
      readToolCall(name, JSON.stringify(args), catalog, off);
    expect(read("borrar_todo", { id: "pec-deck" })).toHaveProperty("error");
    expect(read("activar_ejercicio", { id: "pec-deck" })).toHaveProperty(
      "error",
    );
    expect(read("desactivar_ejercicio", { id: "nada" })).toHaveProperty(
      "error",
    );
    expect(
      read("cambiar_objetivo", { id: "pec-deck", valores: { peso: -1 } }),
    ).toHaveProperty("error");
  });

  it("recoge propuestas en varias vueltas sin aplicarlas", async () => {
    const replies: GroqReply[] = [
      {
        content: "",
        toolCalls: [call("activar_ejercicio", { id: "prensa-piernas" })],
      },
      {
        content: "",
        toolCalls: [
          call("cambiar_objetivo", {
            id: "prensa-piernas",
            valores: { peso: 40 },
          }),
        ],
      },
      { content: "Listo.", toolCalls: [] },
    ];
    const result = await runEvaluation(
      [],
      catalog,
      { "prensa-piernas": "x" },
      async () => replies.shift()!,
    );
    expect(result.text).toBe("Listo.");
    expect(result.proposals.map((item) => item.type)).toEqual([
      "enable",
      "change",
    ]);
  });

  it("aplica cada propuesta aceptada por separado", async () => {
    setActivePinia(createPinia());
    await database.open();
    await Promise.all([
      database.plans.clear(),
      database.exerciseValues.clear(),
      database.history.clear(),
    ]);
    const store = useWorkoutStore();
    await store.load();
    await store.applyProposal({
      type: "disable",
      exerciseId: "curl-biceps",
      reason: "codo",
    });
    await store.applyProposal({
      type: "change",
      exerciseId: "pec-deck",
      reason: "",
      target: { values: { peso: 30 } },
    });
    expect(store.planRecord?.plan.avoid).toEqual({ "curl-biceps": "codo" });
    expect(store.values["pec-deck"].peso).toBe("30");
    await store.applyProposal({
      type: "enable",
      exerciseId: "curl-biceps",
      reason: "",
    });
    expect(store.planRecord?.plan.avoid).toEqual({});
    expect(store.planRecord?.plan.targets["pec-deck"]).toBeDefined();
  });

  it("manda la clave solo en la cabecera y traduce errores", async () => {
    let sent: { url: string; init: RequestInit } | null = null;
    const ok = (async (url: string, init: RequestInit) => {
      sent = { url, init };
      return new Response(
        JSON.stringify({ choices: [{ message: { content: " Vale " } }] }),
      );
    }) as unknown as typeof fetch;
    await expect(askGroq("clave", [], [], "auto", ok)).resolves.toEqual({
      content: "Vale",
      toolCalls: [],
    });
    expect(sent!.url).toBe(GROQ_URL);
    expect(String(sent!.init.body)).not.toContain("clave");
    const limited = (async () =>
      new Response("", { status: 429 })) as unknown as typeof fetch;
    await expect(askGroq("clave", [], [], "auto", limited)).rejects.toThrow(
      /límite/,
    );
  });
});
