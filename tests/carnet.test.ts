import { describe, expect, it } from "vitest";
import { assemblerCarnet, filtrerNotes } from "@/domain/motivation/carnet";

const m = (id: string, faite_date: string | null, position = 0, goal_id = "g") => ({ id, goal_id, titre: `Mission ${id}`, faite_date, position });
describe("carnet", () => {
  const notes = assemblerCarnet([m("a", "2027-01-02"), m("b", "2027-01-05", 1), m("c", "2027-01-05", 2, "h"), m("sans note", "2027-01-06"), m("annulée", null)],
    [{ mission_id: "a", note: "Les élèves répètent à voix haute" }, { mission_id: "b", note: "Réviser le chapitre 3" }, { mission_id: "c", note: "Courir lentement" }, { mission_id: "annulée", note: "x" }, { mission_id: "inconnue", note: "y" }]);
  it("range les notes des missions faites, la plus récente d'abord", () => { expect(notes.map((n) => n.id)).toEqual(["c", "b", "a"]); expect(notes[0]).toEqual({ id: "c", note: "Courir lentement", titre: "Mission c", objectif: "h", date: "2027-01-05" }); });
  it("cherche sans tenir compte des accents, des majuscules ni de l'ordre des mots", () => {
    const ids = (t: string, o = "") => filtrerNotes(notes, t, o).map((n) => n.id);
    expect(ids("ELEVES")).toEqual(["a"]); expect(ids("haute voix")).toEqual(["a"]); expect(ids("mission b")).toEqual(["b"]); expect(ids("  ")).toHaveLength(3); expect(ids("", "h")).toEqual(["c"]); expect(ids("chapitre", "h")).toEqual([]); expect(ids("(.*")).toEqual([]);
  });
});
