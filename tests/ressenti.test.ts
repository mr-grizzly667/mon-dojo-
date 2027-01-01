import { describe, expect, it } from "vitest";
import { proposerDuree } from "@/domain/motivation/ressenti";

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
