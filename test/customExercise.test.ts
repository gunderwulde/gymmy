import { describe, expect, it } from "vitest";
import { loadCatalog } from "../src/catalog";
import {
  buildCustomExercise,
  slugify,
  type NewExerciseInput,
} from "../src/customExercise";

const catalog = loadCatalog();

const base: NewExerciseInput = {
  name: "Remo en polea baja",
  type: "machine",
  muscleGroup: "back",
  tracking: "sets",
  weight: "30,5",
  reps: "12",
  timedVariable: "none",
};

describe("ejercicios propios", () => {
  it("genera un id en kebab-case sin tildes", () => {
    expect(slugify("  Elevación Lateral ñ! ")).toBe("elevacion-lateral-n");
  });

  it("construye un ejercicio de series con peso y repeticiones", () => {
    const result = buildCustomExercise(base, catalog);
    if (!result.ok) throw new Error(result.error);
    expect(result.exercise).toMatchObject({
      id: "remo-en-polea-baja",
      name: "Remo en polea baja",
      muscleGroup: "back",
      image: "assets/icons/image-placeholder.svg",
    });
    expect(result.exercise.v1?.default).toBe(30.5);
    expect(result.exercise.v2).toMatchObject({
      var: "repeticiones",
      default: 12,
    });
  });

  it("construye una actividad temporizada con o sin variable", () => {
    const none = buildCustomExercise(
      { ...base, name: "Elíptica", tracking: "time" },
      catalog,
    );
    if (!none.ok) throw new Error(none.error);
    expect(none.exercise.tracking).toBe("time");
    expect(none.exercise.v1).toBeUndefined();

    const withVar = buildCustomExercise(
      {
        ...base,
        name: "Cinta suave",
        tracking: "time",
        timedVariable: "inclinacion",
      },
      catalog,
    );
    if (!withVar.ok) throw new Error(withVar.error);
    expect(withVar.exercise.v1?.var).toBe("inclinacion");
  });

  it("rechaza nombres vacíos, repetidos y valores inválidos", () => {
    expect(buildCustomExercise({ ...base, name: "  " }, catalog).ok).toBe(
      false,
    );
    expect(
      buildCustomExercise(
        { ...base, name: catalog[0].name.toUpperCase() },
        catalog,
      ).ok,
    ).toBe(false);
    expect(buildCustomExercise({ ...base, weight: "abc" }, catalog).ok).toBe(
      false,
    );
    expect(buildCustomExercise({ ...base, reps: "0" }, catalog).ok).toBe(false);
    expect(buildCustomExercise({ ...base, reps: "2,5" }, catalog).ok).toBe(
      false,
    );
    expect(buildCustomExercise({ ...base, muscleGroup: "x" }, catalog).ok).toBe(
      false,
    );
  });

  it("hace único el id si choca con uno existente", () => {
    const first = buildCustomExercise(base, catalog);
    if (!first.ok) throw new Error(first.error);
    const second = buildCustomExercise(
      { ...base, name: "Remo en polea baja!" },
      [...catalog, first.exercise],
    );
    if (!second.ok) throw new Error(second.error);
    expect(second.exercise.id).toBe("remo-en-polea-baja-2");
  });
});
