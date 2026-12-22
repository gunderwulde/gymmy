import { describe, expect, it } from "vitest";
import { loadCatalog } from "../src/catalog";
import { targetText, type PlanRecord } from "../src/plan";
import {
  applyPlanRecord,
  database,
  loadPlanRecord,
  reactivateLegPress,
} from "../src/storage/database";

const catalog = loadCatalog();
const record: PlanRecord = {
  id: "current",
  receivedAt: new Date().toISOString(),
  plan: {
    routines: [],
    targets: {},
    daily: [],
    avoid: { "prensa-piernas": "trocánter", "curl-biceps": "codo" },
    notes: "",
  },
};

describe("plan", () => {
  it("describe objetivos", () => {
    const find = (id: string) => catalog.find((item) => item.id === id)!;
    expect(
      targetText(find("pec-deck"), {
        values: { peso: 42.5, repeticiones: 10 },
      }),
    ).toBe("42,5 kg × 10");
    expect(
      targetText(find("cinta-correr"), {
        values: { inclinacion: 2 },
        minutes: 20,
      }),
    ).toBe("20 min · Inclinación (%): 2");
  });

  it("reactiva la prensa sin tocar el resto", () => {
    const copy = structuredClone(record);
    reactivateLegPress(copy);
    expect(copy.plan.avoid).toEqual({ "curl-biceps": "codo" });
    expect(() => reactivateLegPress({})).not.toThrow();
  });

  it("guarda plan y valores juntos y los recupera", async () => {
    await database.open();
    await database.plans.clear();
    await database.exerciseValues.clear();
    await applyPlanRecord(record, [
      { exerciseId: "pec-deck", values: { peso: 42.5, repeticiones: 10 } },
    ]);
    expect(await loadPlanRecord()).toEqual(record);
    expect(await database.exerciseValues.count()).toBe(1);
  });
});
