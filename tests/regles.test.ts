import { describe, expect, it } from "vitest";
import { aujourdhui, dire, duree, estJour, jourSemaine } from "@/domain/dates";
import { estMesurable, estVague, suggererModele } from "@/domain/objectif/precision";
import { alleger } from "@/domain/planification/alleger";
import { decaler } from "@/domain/planification/decaler";
import { faisabilite } from "@/domain/planification/faisabilite";
import { genererMissions } from "@/domain/planification/generer";

const semaine = (minutes: number, jours = [1, 2, 3, 4, 5]) => jours.map((jour) => ({ jour, minutes }));
const LUNDI = "2027-01-04";

describe("dates", () => {
  it("donne une date différente selon le fuseau", () => {
    const t = new Date("2026-12-31T23:30:00Z");
    expect(aujourdhui("Africa/Abidjan", t)).toBe("2026-12-31");
    expect(aujourdhui("Europe/Paris", t)).toBe("2027-01-01");
    expect(aujourdhui("America/New_York", t)).toBe("2026-12-31");
  });
  it("écrit en français", () => {
    expect(dire("2027-04-01", true)).toBe("1er avril 2027");
    expect(dire(LUNDI)).toBe("lundi 4 janvier");
    expect(duree(70)).toBe("1\u00a0h\u00a010");
    expect(jourSemaine("2027-01-10")).toBe(7);
    expect(estJour("2027-02-30")).toBe(false);
  });
});

describe("génération des missions", () => {
  const etapes = [{ titre: "A", taches: ["a1", "a2"] }, { titre: "B", taches: [] }];
  it("respecte les jours de repos, la date de fin et l'ordre des étapes", () => {
    const m = genererMissions({ etapes, horaire: semaine(30), debut: LUNDI, fin: "2027-01-17", premiere: { titre: "Essai", minutes: 10 } });
    expect(m).toHaveLength(10);
    expect(m.every((x) => jourSemaine(x.date) <= 5 && x.date <= "2027-01-17")).toBe(true);
    expect(m[0]).toMatchObject({ titre: "Essai", minutes: 10, date: LUNDI });
    expect(m.map((x) => x.etape)).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, 1]);
    expect(m[5].titre).toBe("Avancer sur : B");
  });
  it("commence au premier jour prévu si aujourd'hui est un repos", () => {
    expect(genererMissions({ etapes, horaire: semaine(30), debut: "2027-01-09" })[0].date).toBe("2027-01-11");
  });
  it("prévoit 12 semaines sans date et rien si aucun jour ne convient", () => {
    expect(genererMissions({ etapes, horaire: semaine(30), debut: LUNDI })).toHaveLength(60);
    expect(genererMissions({ etapes, horaire: semaine(30), debut: "2027-01-09", fin: "2027-01-10" })).toHaveLength(0);
  });
});

describe("jour manqué et reprise", () => {
  const m = ["2027-01-04", "2027-01-05", "2027-01-08"].map((date, i) => ({ id: `${i}`, date, minutes: 30 }));
  it("décale la suite sans dépasser le temps quotidien ni toucher le week-end", () => {
    const r = decaler(m, semaine(30), "2027-01-08");
    expect(r).toEqual([{ id: "0", date: "2027-01-08" }, { id: "1", date: "2027-01-11" }, { id: "2", date: "2027-01-12" }]);
  });
  it("laisse en place ce qui n'a pas besoin de bouger", () => {
    expect(decaler(m, semaine(30), "2027-01-05")).toEqual([{ id: "0", date: "2027-01-05" }, { id: "1", date: "2027-01-06" }]);
  });
  it("tient compte du temps déjà pris et accepte une mission plus longue que la journée", () => {
    expect(decaler([{ id: "x", date: LUNDI, minutes: 90 }], semaine(30), LUNDI, { [LUNDI]: 30 })).toEqual([{ id: "x", date: "2027-01-05" }]);
  });
  it("reporte ce qui ne tient pas", () => {
    const r = alleger([{ minutes: 40 }, { minutes: 20 }, { minutes: 30 }], 60);
    expect([r.garder.length, r.reporter[0].minutes]).toEqual([2, 30]);
  });
});

describe("faisabilité", () => {
  it("chiffre le manque et les solutions, comme dans la maquette", () => {
    const r = faisabilite({ besoin: 48 * 60, horaire: semaine(45), debut: LUNDI, fin: "2027-03-14" });
    expect(r).toEqual({ ok: false, besoin: 2880, disponible: 2250, manque: 630, minutesParJour: 60, dateProposee: "2027-04-01" });
  });
  it("ne conseille jamais plus de 4 h par jour", () => {
    expect(faisabilite({ besoin: 6000, horaire: semaine(30), debut: LUNDI, fin: "2027-01-05" })).toMatchObject({ ok: false, minutesParJour: null });
  });
});

describe("aide à la précision", () => {
  it("repère les objectifs vagues", () => {
    for (const t of ["Être meilleur", "Réussir ma vie", "Devenir riche"]) expect(estVague(t)).toBe(true);
    for (const t of ["Courir 10 km", "Parler anglais", "Réussir mon examen"]) expect(estVague(t)).toBe(false);
  });
  it("repère les résultats vérifiables", () => {
    expect(estMesurable("Avoir 12/20")).toBe(true);
    expect(estMesurable("Obtenir mon diplôme")).toBe(true);
    expect(estMesurable("Me sentir mieux")).toBe(false);
  });
  it("suggère un modèle sans tenir compte des accents", () => {
    const l = [{ id: "a", mots_cles: ["diplôme"] }, { id: "b", mots_cles: ["courir"] }];
    expect(suggererModele("Avoir mon DIPLOME", l)?.id).toBe("a");
    expect(suggererModele("Autre chose", l)).toBeNull();
  });
});
