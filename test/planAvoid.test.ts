import { describe, expect, it } from "vitest";
import { loadCatalog } from "../src/catalog";
import { buildRoutineMarkdown } from "../src/exportMarkdown";
import { parsePlan } from "../src/plan";

const catalog = loadCatalog();

describe("lesiones y ejercicios a evitar", () => {
  it("el .md incluye las lesiones y el campo avoid del protocolo", () => {
    const markdown = buildRoutineMarkdown(catalog, []);
    expect(markdown).toContain("## Mis lesiones");
    expect(markdown).toContain("labrum");
    expect(markdown).toContain("luxación");
    expect(markdown).toContain("epicondilitis");
    expect(markdown).toContain("`avoid`");
  });

  it("quita de rutinas y objetivos los ejercicios a evitar", () => {
    const result = parsePlan(
      JSON.stringify({
        gymmy: 1,
        routines: [
          { name: "A", days: ["lun"], exercises: ["pec-deck", "curl-biceps"] },
        ],
        targets: {
          "pec-deck": { values: { peso: 40, repeticiones: 10 } },
          "curl-biceps": { values: { peso: 20, repeticiones: 10 } },
        },
        avoid: {
          "curl-biceps": "epicondilitis",
          "cinta-correr": "no se puede",
          "no-existe": "x",
        },
      }),
      catalog,
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.plan.avoid).toEqual({ "curl-biceps": "epicondilitis" });
    expect(result.plan.routines[0].exercises).toEqual(["pec-deck"]);
    expect(result.plan.targets["curl-biceps"]).toBeUndefined();
    expect(result.warnings.length).toBeGreaterThanOrEqual(2);
  });
});
