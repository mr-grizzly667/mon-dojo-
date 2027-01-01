import { describe, expect, it } from "vitest";
import { proposerDuree, proposerSemaine } from "@/domain/motivation/ressenti";

const jour = "2027-01-10", m = (id: string, date: string, minutes = 30, x = {}) => ({ id, titre: "Lire le chapitre", date, minutes, statut: "a_faire" as const, position: 0, ...x });
describe("la réponse « C'était comment ? » règle la suite", () => {
  it("allège après « difficile », allonge après « facile », ne change rien sinon", () => {
    const l = [m("b", "2027-01-14"), m("a", "2027-01-12"), m("fait", "2027-01-11", 30, { statut: "faite" }), m("ce jour", jour)];
    expect(proposerDuree(4, l, jour)).toMatchObject({ id: "a", avant: 30, minutes: 20, sens: "moins" }); expect(proposerDuree(2, l, jour)).toMatchObject({ id: "a", avant: 30, minutes: 40, sens: "plus" });
    for (const n of [null, 3]) expect(proposerDuree(n, l, jour)).toBeNull();
  });
  it("reste entre 5 minutes et 2 heures, et ne propose jamais un changement nul ou à l'envers", () => {
    for (const minutes of [1, 3, 5, 7, 10, 45, 90, 115, 120, 300]) for (const n of [1, 2, 4, 5]) {
      const r = proposerDuree(n, [m("a", "2027-01-12", minutes)], jour); if (!r) continue;
      expect(r.minutes).toBeGreaterThanOrEqual(5); expect(r.minutes).toBeLessThanOrEqual(n > 3 ? minutes : 120); expect(Math.sign(r.minutes - minutes), `${minutes} ${n}`).toBe(n > 3 ? -1 : 1);
    }
    expect(proposerDuree(4, [m("a", "2027-01-12", 5)], jour)).toBeNull(); expect(proposerDuree(2, [m("a", "2027-01-12", 120)], jour)).toBeNull();
  });
  it("ne touche pas à une mission dont le titre donne déjà une durée, ni sans mission à venir", () => {
    for (const titre of ["Courir 30 minutes", "Marcher 1h", "Lire 20 min"]) expect(proposerDuree(4, [m("a", "2027-01-12", 30, { titre })], jour)).toBeNull();
    expect(proposerDuree(4, [m("a", jour)], jour)).toBeNull(); expect(proposerDuree(4, [m("a", "2027-01-12", 30, { titre: "Lire 3 histoires" })], jour)).not.toBeNull();
  });
});

describe("le bilan règle les 7 prochains jours", () => {
  const tous = (minutes: number) => [1, 2, 3, 4, 5, 6, 7].map((j) => ({ jour: j, minutes })), l = [m("a", jour), m("b", "2027-01-12"), m("c", "2027-01-16"), m("loin", "2027-01-17"), m("fait", "2027-01-13", 30, { statut: "faite" })];
  const appliquer = (liste: ReturnType<typeof m>[], p: ReturnType<typeof proposerSemaine>) => liste.map((x) => ({ ...x, minutes: p?.changements.find((c) => c.id === x.id)?.minutes ?? x.minutes }));
  it("touche seulement les missions à faire des 7 jours, aujourd'hui compris", () => {
    const p = proposerSemaine("dur", l, tous(30), jour)!; expect(p.changements.map((c) => c.id)).toEqual(["a", "b", "c"]); expect([p.avant, p.apres]).toEqual([90, 60]);
    expect(proposerSemaine("facile", l, tous(30), jour)).toMatchObject({ avant: 90, apres: 120 }); expect(proposerSemaine("juste", l, tous(30), jour)).toBeNull();
  });
  it("ne se propose pas deux fois pour la même semaine, quelle que soit la durée", () => {
    for (const r of ["dur", "facile"] as const) for (const minutes of [5, 7, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 60, 80, 90, 120, 150]) {
      const depart = [m("a", "2027-01-12", minutes)], p = proposerSemaine(r, depart, tous(minutes), jour); if (!p) continue;
      expect(Math.sign(p.apres - p.avant), `${r} ${minutes}`).toBe(r === "dur" ? -1 : 1); expect(proposerSemaine(r, appliquer(depart, p), tous(minutes), jour), `${r} ${minutes}`).toBeNull();
    }
  });
  it("garde les missions dont le titre donne la durée, et ne propose rien s'il n'y a rien à changer", () => {
    const p = proposerSemaine("dur", [m("a", "2027-01-12", 30, { titre: "Courir 30 minutes" }), m("b", "2027-01-12")], tous(60), jour)!; expect(p.changements).toEqual([{ id: "b", avant: 30, minutes: 20 }]); expect([p.avant, p.apres]).toEqual([60, 50]);
    expect(proposerSemaine("dur", [], tous(30), jour)).toBeNull(); expect(proposerSemaine("dur", l, [], jour)).toBeNull(); expect(proposerSemaine("dur", [m("a", "2027-01-12", 5)], tous(5), jour)).toBeNull();
  });
});
