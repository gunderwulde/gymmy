import { readFile, readdir } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  doneOnDay,
  doneOnDayAsOne,
  exerciseZone,
  latestEntry,
  loadCatalog,
  sortByLeastRecentUse,
  validateCatalog,
} from "../src/catalog";
import type { Exercise } from "../src/types";

const catalog = loadCatalog();

describe("catálogo", () => {
  it("agrupa las zonas del catálogo en los filtros de la lista", () => {
    expect(exerciseZone("chest")).toBe("upper");
    expect(exerciseZone("core")).toBe("upper");
    expect(exerciseZone("legs")).toBe("lower");
    expect(exerciseZone("glutes")).toBe("lower");
    expect(exerciseZone("cardio")).toBe("cardio");
    expect(exerciseZone("unknown")).toBe("all");
  });

  it("valida entradas e ilustraciones locales existentes sin archivos sobrantes", async () => {
    expect(validateCatalog(catalog)).toEqual(catalog);
    const usedImages = new Set(
      catalog.map((exercise) => exercise.image.split("/").at(-1)),
    );
    const imageFiles = await readdir(
      new URL("../assets/exercises/", import.meta.url),
    );
    expect(new Set(imageFiles)).toEqual(usedImages);
    for (const exercise of catalog) {
      await expect(
        readFile(new URL(`../${exercise.image}`, import.meta.url)),
      ).resolves.toBeDefined();
    }
  });

  it("valida las variables y rechaza imágenes remotas o esquemas incompatibles", () => {
    expect(() => validateCatalog([catalog[0], catalog[0]])).toThrow(
      /duplicado/,
    );
    expect(() =>
      validateCatalog([
        { ...catalog[0], image: "https://example.com/image.webp" },
      ]),
    ).toThrow(/inválida/);
    const treadmill = catalog.find(
      (exercise) => exercise.id === "cinta-correr",
    )!;
    expect(() =>
      validateCatalog([{ ...treadmill, v2: catalog[0].v1 }]),
    ).toThrow(/solo puede definir v1/);
    expect(() =>
      validateCatalog([
        { ...catalog[0], v2: { var: "peso", txt: "Duplicado", default: 2 } },
      ]),
    ).toThrow(/variables.*inválidas/);
    expect(() => validateCatalog([{ ...catalog[0], v1: undefined }])).toThrow(
      /variables/,
    );
    expect(
      validateCatalog([
        { ...treadmill, image: "assets/exercises/cinta-correr.webp" },
      ]),
    ).toHaveLength(1);
  });

  it("incluye andar por la calle como actividad de cardio temporizada", () => {
    expect(catalog.find((exercise) => exercise.id === "andar-calle")).toEqual({
      id: "andar-calle",
      name: "Andar por la calle",
      type: "exercise",
      muscleGroup: "cardio",
      tracking: "time",
      image: "assets/exercises/andar-calle.webp",
    });
  });

  it("selecciona la última entrada y ordena primero lo que lleva más tiempo sin usarse", () => {
    const entries = [
      { exerciseId: "remo-sentado", date: "2026-01-01T10:00:00.000Z" },
      { exerciseId: "prensa-piernas", date: "2026-01-03T10:00:00.000Z" },
      { exerciseId: "remo-sentado", date: "2026-01-02T10:00:00.000Z" },
    ];
    expect(latestEntry(entries, "remo-sentado")).toBe(entries[2]);
    expect(latestEntry(entries, "jalon-polea")).toBeNull();
    const activities = [
      "remo-sentado",
      "bicicleta-estatica",
      "cinta-correr",
      "prensa-piernas",
      "pec-deck",
    ].map((id) => catalog.find((exercise) => exercise.id === id) as Exercise);
    expect(
      sortByLeastRecentUse(activities, entries).map((exercise) => exercise.id),
    ).toEqual([
      "bicicleta-estatica",
      "cinta-correr",
      "pec-deck",
      "remo-sentado",
      "prensa-piernas",
    ]);
  });

  it("detecta si un ejercicio se hizo en el día indicado", () => {
    const entries = [
      { exerciseId: "pec-deck", date: new Date(2026, 0, 2, 10).toISOString() },
      {
        exerciseId: "remo-sentado",
        date: new Date(2026, 0, 3, 9).toISOString(),
      },
    ];
    const day = new Date(2026, 0, 2, 22);
    expect(doneOnDay(entries, "pec-deck", day)).toBe(true);
    expect(doneOnDay(entries, "remo-sentado", day)).toBe(false);
    expect(doneOnDay(entries, "jalon-polea", day)).toBe(false);
  });

  it("trata el cardio como un solo ejercicio", () => {
    const items = [
      "bicicleta-estatica",
      "cinta-correr",
      "andar-calle",
      "pec-deck",
      "remo-sentado",
    ].map((id) => catalog.find((exercise) => exercise.id === id) as Exercise);
    const on = (day: number) => new Date(2026, 0, day, 10).toISOString();
    const entries = [
      { exerciseId: "bicicleta-estatica", date: on(1) },
      { exerciseId: "pec-deck", date: on(2) },
      { exerciseId: "remo-sentado", date: on(3) },
      { exerciseId: "cinta-correr", date: on(4) },
    ];
    expect(
      sortByLeastRecentUse(items, entries).map((exercise) => exercise.id),
    ).toEqual([
      "pec-deck",
      "remo-sentado",
      "andar-calle",
      "bicicleta-estatica",
      "cinta-correr",
    ]);
    const day = new Date(2026, 0, 4, 20);
    const [, , walking, pecDeck] = items;
    expect(doneOnDayAsOne(items, entries, walking, day)).toBe(true);
    expect(doneOnDayAsOne(items, entries, pecDeck, day)).toBe(false);
  });

  it("manda al final los ejercicios a evitar, aunque nunca se hayan hecho", () => {
    const entries = [
      { exerciseId: "a", date: new Date(2026, 0, 2, 9).toISOString() },
      { exerciseId: "c", date: new Date(2026, 0, 1, 9).toISOString() },
    ];
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    expect(
      sortByLeastRecentUse(items, entries, new Set(["b"])).map(
        (item) => item.id,
      ),
    ).toEqual(["d", "c", "a", "b"]);
  });
});
