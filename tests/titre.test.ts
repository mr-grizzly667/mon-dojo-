import { expect, it } from "vitest";
import { presenter } from "@/domain/motivation/titre";

it("garde un titre court et ne perd jamais le texte d'un titre long", () => {
  expect(presenter("Lire le chapitre 2")).toEqual({ titre: "Lire le chapitre 2", detail: null });
  const texte = "En 12 semaines, à raison d'1h par jour et 6 jours sur 7, l'objectif est d'acquérir les bases et de publier un premier rapport.";
  expect(presenter(`Objectif et rythme · ${texte}`)).toEqual({ titre: "Objectif et rythme", detail: texte });
  expect(presenter(`Révise tes fiches. ${texte}`).titre).toBe("Révise tes fiches");
  const { titre, detail } = presenter(texte);
  expect(titre).toBe("En 12 semaines, à raison d'1h par jour et 6 jours sur 7, l'objectif est…");
  expect(detail).toBe(texte);
  expect(presenter("a".repeat(300)).titre.length).toBeLessThanOrEqual(90);
});
