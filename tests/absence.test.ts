import { describe, expect, it } from "vitest";
import { absent, aReprendre } from "@/domain/motivation/absence";

const jour = "2027-01-20";
const faite = (d: string) => ({ date: d, statut: "faite" as const, faite_date: d }), prevue = (d: string) => ({ date: d, statut: "a_faire" as const, faite_date: null });
const ids = (l: { id: string }[]) => l.map((x) => x.id);

describe("retour après une pause", () => {
  it("compte trois jours depuis la dernière séance, ou depuis le premier jour prévu", () => {
    expect(absent([faite("2027-01-17"), prevue("2027-01-18")], jour)).toBe(true); expect(absent([faite("2027-01-18"), prevue("2027-01-19")], jour)).toBe(false);
    expect(absent([prevue("2027-01-17")], jour)).toBe(true); expect(absent([prevue("2027-01-19")], jour)).toBe(false);
  });
  it("sans mission en attente, un long repos n'est pas une absence", () => {
    expect(absent([faite("2027-01-02"), prevue(jour), prevue("2027-01-25")], jour)).toBe(false); expect(absent([], jour)).toBe(false); expect(aReprendre([], jour)).toEqual([]);
  });
  it("propose d'abord l'objectif travaillé le plus récemment", () => {
    const vieux = { id: "vieux", missions: [faite("2026-12-20"), prevue("2026-12-22")] }, recent = { id: "recent", missions: [faite("2027-01-10"), prevue("2027-01-12")] };
    expect(ids(aReprendre([vieux, recent], jour))).toEqual(["recent", "vieux"]);
  });
  it("une personne active sur un autre objectif n'est pas absente", () => {
    const laisse = { id: "laisse", missions: [faite("2026-12-20"), prevue("2026-12-22")] }, actif = { id: "actif", missions: [faite("2027-01-19")] };
    expect(aReprendre([laisse, actif], jour)).toEqual([]);
  });
});
