import { describe, expect, it } from "vitest";
import { ideesParEtape, nettoyerActions } from "@/domain/objectif/idees";
import { calculerSerie, serieDeTous } from "@/domain/progression/evolution";
import { calculerReussite, estDemain } from "@/domain/progression/reussite";

const m = (id: string, step_id: string, date: string, faite = false, minutes = 30) => ({ id, step_id, date, faite_date: faite ? date : null, minutes, statut: faite ? "faite" as const : "a_faire" as const });
const etapes = (validee: string | null = null) => [{ id: "a", titre: "A", validee_le: validee }, { id: "b", titre: "B", validee_le: null }];
const base = { manques: [], pauses: [], acquis: 0, jour: "2027-01-05" };

describe("ce qu'une mission a changé", () => {
  const missions = [m("1", "a", "2027-01-04", true), m("2", "a", "2027-01-05", true), m("3", "a", "2027-01-06"), m("4", "a", "2027-01-07"), m("5", "b", "2027-01-08")];
  it("la série et la barre avancent de cette mission seulement", () => {
    const r = calculerReussite({ ...base, etapes: etapes(), missions, mission: "2" });
    expect(r.serie).toEqual({ avant: 1, apres: 2 }); expect(r).toMatchObject({ niveau: 0, nouvelle: false, vers: { niveau: 3, manque: 12, barrette: false } });
    expect(r.vers!.avant).toBeCloseTo(30 / 72); expect(r.vers!.apres).toBeCloseTo(60 / 72);
  });
  it("une deuxième mission le même jour ne gonfle pas la série", () => {
    expect(calculerReussite({ ...base, etapes: etapes(), missions: [...missions, { ...m("6", "a", "2027-01-05", true) }], mission: "6" }).serie).toEqual({ avant: 2, apres: 2 });
  });
  it("annonce une ceinture seulement si cette mission la fait gagner", () => {
    const l = missions.map((x) => (x.id === "3" ? { ...x, statut: "faite" as const, faite_date: "2027-01-05" } : x));
    expect(calculerReussite({ ...base, etapes: etapes("2027-01-05"), missions: l, mission: "3", acquis: 3 })).toMatchObject({ nouvelle: true, niveau: 3, vers: { niveau: 6 } });
    expect(calculerReussite({ ...base, etapes: etapes(), missions: l, mission: "3" }).nouvelle).toBe(false);
  });
  it("dit « demain » seulement pour demain", () => { expect([estDemain("2027-01-06", "2027-01-05"), estDemain("2027-01-07", "2027-01-05")]).toEqual([true, false]); });
});

describe("série de la personne, tous objectifs réunis", () => {
  const jour = "2027-01-15", jours = (de: number, a: number) => Array.from({ length: a - de + 1 }, (_, i) => `2027-01-${String(de + i).padStart(2, "0")}`);
  const suivi = (l: ReturnType<typeof m>[], x = {}) => ({ missions: l, manques: [] as string[], pauses: [] as { debut: string; fin: string | null }[], ...x });
  const regulier = suivi(jours(4, 14).map((d, i) => m(`r${i}`, "a", d, true)));
  it("un nouvel objectif n'efface pas la régularité déjà gagnée", () => {
    const neuf = suivi([m("n", "a", jour)]); expect(calculerSerie(neuf.missions, [], [], jour).serie).toBe(0); expect(serieDeTous([neuf, regulier], jour).serie).toBe(11);
    const r = calculerReussite({ ...base, jour, etapes: etapes(), missions: [m("n", "a", jour, true)], mission: "n", autres: [regulier] }); expect(r.serie).toEqual({ avant: 11, apres: 12 });
  });
  it("avancer sur un seul objectif suffit, mais ne rien faire deux jours prévus casse la série", () => {
    const laisse = suivi(jours(4, 14).map((d, i) => m(`l${i}`, "a", d))); expect(serieDeTous([regulier, laisse], jour).serie).toBe(11);
    const trou = suivi(jours(4, 14).map((d, i) => m(`t${i}`, "a", d, i < 8))); expect(serieDeTous([trou, laisse], jour).serie).toBe(0);
  });
  it("la pause d'un objectif ne cache pas les jours manqués d'un autre", () => {
    const pause = suivi(jours(4, 14).map((d, i) => m(`p${i}`, "a", d, i < 2)), { pauses: [{ debut: "2027-01-06", fin: null }] }); expect(serieDeTous([pause], jour).serie).toBe(2);
    expect(serieDeTous([pause, suivi([m("x", "a", "2027-01-11"), m("y", "a", "2027-01-12")])], jour).serie).toBe(0);
  });
  it("un objectif fini ne cache pas la mission du jour", () => {
    const fini = suivi([m("f", "a", "2027-01-05", true)], { pauses: [{ debut: "2027-01-06", fin: null }] }), prevu = suivi([m("n", "a", jour)]);
    expect(serieDeTous([fini, prevu], jour).etat(jour)).toBe("prevu"); expect(serieDeTous([fini], jour).etat(jour)).toBe("pause");
    expect(serieDeTous([suivi([m("n", "a", jour)], { pauses: fini.pauses }), regulier], jour).etat(jour)).toBe("repos");
  });
  it("sans objectif, pas de série", () => { expect(serieDeTous([], jour)).toMatchObject({ serie: 0, record: 0 }); });
});

describe("idées d'actions", () => {
  const modeles = [{ id: "x", mots_cles: ["examen"], etapes: [{ taches: ["x1"] }, { taches: ["x2"] }, { taches: ["x3"] }] }, { id: "y", mots_cles: ["courir"], etapes: [{ taches: ["y1"] }] }];
  it("viennent du modèle choisi, puis de celui qui ressemble, sinon d'idées communes", () => {
    expect(ideesParEtape("Réussir mon examen", modeles, null, 3)).toEqual([["x1"], ["x2"], ["x3"]]);
    expect(ideesParEtape("Réussir mon examen", modeles, "y", 2)).toEqual([["y1"], ["y1"]]);
    expect(ideesParEtape("Autre chose", modeles, null, 3).every((l) => l.length === 3)).toBe(true);
  });
  it("suivent le nombre d'étapes : la dernière reste la dernière", () => {
    expect(ideesParEtape("examen", modeles, null, 2)).toEqual([["x1"], ["x3"]]); expect(ideesParEtape("examen", modeles, null, 5).at(-1)).toEqual(["x3"]);
  });
  it("ignore les lignes vides et les doublons", () => { expect(nettoyerActions([" lire ", "", "lire", "  "])).toEqual(["lire"]); });
});
