import { describe, expect, it } from "vitest";
import { calculerCeinture, detaillerCeintures, niveauEtape, prevoir } from "@/domain/progression/ceintures";
import { calculerEvolution, calculerSerie, joursDuMois, moisVoisin } from "@/domain/progression/evolution";

// Lundi 4 janvier 2027. m(prévu, fait)
const m = (date: string, faite_date: string | null = null, minutes = 30) => ({ date: `2027-01-${date}`, faite_date: faite_date && `2027-01-${faite_date}`, minutes, statut: faite_date ? "faite" as const : "a_faire" as const });
const serie = (missions: ReturnType<typeof m>[], jour: string, notes: string[] = [], pauses: { debut: string; fin: string | null }[] = []) =>
  calculerSerie(missions, notes.map((d) => `2027-01-${d}`), pauses, `2027-01-${jour}`);

describe("série", () => {
  it("ignore les repos et ne casse pas tant que la journée n'est pas finie", () => {
    expect(serie([m("04", "04"), m("06", "06"), m("08")], "08")).toMatchObject({ serie: 2, record: 2, bonus: 5, jokerUtilise: false });
  });
  it("le joker protège un jour par semaine, pas deux", () => {
    const un = serie([m("04", "04"), m("05"), m("06", "06")], "07");
    expect(un).toMatchObject({ serie: 2, jokerUtilise: true });
    expect([un.etat("2027-01-04"), un.etat("2027-01-05"), un.etat("2027-01-07")]).toEqual(["fait", "joker", "repos"]);
    const deux = serie([m("04", "04"), m("05"), m("06"), m("07", "07")], "08");
    expect(deux).toMatchObject({ serie: 1, record: 1 });
    expect(deux.etat("2027-01-06")).toBe("manque");
  });
  it("un nouveau joker arrive le lundi", () => {
    expect(serie([m("04", "04"), m("05"), m("06", "06"), m("11"), m("12", "12")], "13").serie).toBe(3);
  });
  it("deux jours manqués à la suite remettent à zéro avant même la reprise", () => {
    expect(serie([m("04", "04"), m("05"), m("06")], "07")).toMatchObject({ serie: 0, record: 1 });
  });
  it("garde la trace d'un jour manqué après un décalage", () => {
    expect(serie([m("04", "04"), m("08", "08")], "09", ["05", "06"]).serie).toBe(1);
  });
  it("une mission faite plus tard laisse le jour manqué, une autre mission ce jour-là le sauve", () => {
    expect(serie([m("04", "06"), m("05", "06")], "06").etat("2027-01-04")).toBe("joker");
    expect(serie([m("04", "04"), m("04")], "06").etat("2027-01-04")).toBe("fait");
  });
  it("une pause ne crée aucun jour manqué", () => {
    const s = serie([m("04", "04"), m("05"), m("06"), m("07"), m("08", "08")], "09", [], [{ debut: "2027-01-05", fin: "2027-01-08" }]);
    expect(s.serie).toBe(2);
    expect(s.etat("2027-01-06")).toBe("pause");
  });
});

describe("évolution", () => {
  const calc = (missions: ReturnType<typeof m>[], seances: { date: string; minutes: number }[] = []) => calculerEvolution({ missions, seances, manques: [], pauses: [], jour: "2027-01-06" });
  it("XP selon les minutes prévues, pas selon le minuteur", () => {
    expect(calc([m("04", "04"), m("05", "05"), m("06")], [{ date: "2027-01-04", minutes: 600 }])).toMatchObject({ xp: 65, pct: 66, travail: 600 });
  });
  it("avance et retard", () => {
    expect(calc([m("04"), m("05", "05")]).ecart).toBe(-30);
    expect(calc([m("05", "05"), m("06"), m("08", "05"), m("09", "05")]).ecart).toBe(60);
  });
  it("range les heures par semaine et ne divise pas par zéro", () => {
    const e = calc([], [{ date: "2027-01-03", minutes: 20 }, { date: "2027-01-04", minutes: 40 }]);
    expect(e.semaines.slice(-2)).toEqual([{ debut: "2026-12-28", minutes: 20 }, { debut: "2027-01-04", minutes: 40 }]);
    expect(e).toMatchObject({ pct: 0, xp: 0, serie: 0, finPrevue: null });
  });
  it("calendrier du mois", () => {
    expect(joursDuMois("2027-01").slice(0, 5)).toEqual([null, null, null, null, "2027-01-01"]);
    expect(joursDuMois("2028-02").filter(Boolean)).toHaveLength(29);
    expect([moisVoisin("2027-01", -1), moisVoisin("2027-02", 1), moisVoisin("2026-12", 1)]).toEqual(["2026-12", "2027-03", "2027-01"]);
  });
});

describe("ceintures", () => {
  const etapes = (n: number, validees: number) => Array.from({ length: n }, (_, i) => ({ id: `e${i}`, titre: `E${i}`, validee_le: i < validees ? "2027-01-04" : null }));
  const mission = (e: number, minutes: number, faite = true) => ({ step_id: `e${e}`, minutes, statut: faite ? "faite" as const : "a_faire" as const });
  it("la dernière étape donne toujours la noire", () => {
    for (let n = 1; n <= 12; n++) expect(niveauEtape(n, n)).toBe(6);
    expect([1, 2, 3].map((i) => niveauEtape(i, 3))).toEqual([2, 4, 6]);
  });
  it("des XP sans critère validé ne donnent rien", () => {
    expect(calculerCeinture(etapes(3, 0), [mission(0, 500)])).toMatchObject({ niveau: 0, prochaine: { id: "e0", validee: false, manque: 0 } });
  });
  it("un critère validé sans 60 % ne donne rien, puis la ceinture arrive", () => {
    expect(calculerCeinture(etapes(3, 1), [mission(0, 50), mission(0, 50, false)])).toMatchObject({ niveau: 0, prochaine: { validee: true, manque: 10 } });
    expect(calculerCeinture(etapes(3, 1), [mission(0, 60), mission(0, 40, false)])).toMatchObject({ niveau: 2, prochaine: { id: "e1", niveau: 4 } });
  });
  it("une étape sans mission demande seulement son critère", () => {
    expect(calculerCeinture(etapes(1, 1), []).niveau).toBe(6);
  });
  it("dit ce qui reste, en minutes, en missions et en date", () => {
    const a = (date: string, minutes: number, e = 0) => ({ ...mission(e, minutes, false), date });
    const l = [{ ...mission(0, 30), date: "2027-01-01" }, a("2027-01-09", 30), a("2027-01-05", 20), a("2027-01-04", 90, 1), a("2027-01-07", 20)], p = calculerCeinture(etapes(3, 0), l).prochaine!;
    expect(p).toMatchObject({ faites: 30, requis: 60, manque: 30, part: .5 }); expect(prevoir(p, l)).toEqual({ nombre: 2, date: "2027-01-07" });
    // Plus assez de missions prévues : aucune date inventée. Rien à faire : rien à prévoir.
    expect(prevoir(p, l.slice(0, 3).slice(0, 1))).toEqual({ nombre: 0, date: null }); expect(prevoir({ id: "e0", manque: 0 }, l)).toEqual({ nombre: 0, date: null });
    expect(calculerCeinture(etapes(1, 0), []).prochaine).toMatchObject({ requis: 0, part: 1, manque: 0 });
  });
  it("chaque couleur dit quoi faire : critère, minutes, missions, et ce qui vient avant", () => {
    const l = [mission(0, 60), mission(1, 40, false), mission(1, 60, false), mission(2, 10, false)].map((m, i) => ({ ...m, id: `m${i}`, titre: `T${i}`, position: 9 - i, date: "2027-01-05" }));
    const e = etapes(3, 1).map((x) => ({ ...x, critere: `C-${x.id}` })), f = detaillerCeintures(calculerCeinture(e, l), e, l, [{ niveau: 2, obtenue_le: "2027-01-04" }]);
    expect(f.map((x) => [x.niveau, x.acquise, x.ici, x.obtenue, x.avant])).toEqual([[0, true, false, null, 0], [2, true, true, "2027-01-04", 0], [4, false, false, null, 0], [6, false, false, null, 1]]);
    expect(f[2].etapes[0]).toMatchObject({ critere: "C-e1", manque: 60, nombre: 1, missions: [{ id: "m2" }, { id: "m1" }] });
    expect(detaillerCeintures(calculerCeinture(etapes(12, 0), []), [], [], []).flatMap((x) => x.etapes)).toHaveLength(12);
  });
  it("plus de 6 étapes : barrettes ; ceinture acquise jamais perdue", () => {
    const c = calculerCeinture(etapes(12, 2), []);
    expect(c).toMatchObject({ niveau: 1, barrettes: 1 });
    expect(calculerCeinture(etapes(6, 1), [], 3)).toMatchObject({ niveau: 3, barrettes: 0, prochaine: { niveau: 3 } });
  });
});
