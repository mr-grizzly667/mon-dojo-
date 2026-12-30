import { describe, expect, it } from "vitest";
import { direAvis, regrouper, type Avis } from "@/domain/equipe/avis";
import { lireCodeEquipe, peutGerer, rolesADonner } from "@/domain/equipe/schema";
import { schemaEvenement } from "@/domain/productivite/schema";
import { schemaTache, schemaTacheRapide } from "@/domain/projet/schema";

const avis = (o: Partial<Avis>): Avis => ({ type: "tache_confiee", titre: "Logo", acteur: "Awa", equipe: "Boutique", workspace_id: "e", project_id: "p", task_id: "t", event_id: null, donnees: {}, ...o });

describe("textes des notifications", () => {
  it("dit qui, quoi et où aller", () => {
    expect(direAvis(avis({}))).toEqual({ titre: "Awa t'a confié une tâche", texte: "Logo", url: "/projets/p/taches/t" });
    expect(direAvis(avis({ type: "commentaire", acteur: null, donnees: { extrait: "Bravo" } }))).toMatchObject({ titre: "Quelqu'un a commenté « Logo »", texte: "Bravo" });
    expect(direAvis(avis({ type: "membre_arrive", donnees: { role: "lecteur" } }))).toEqual({ titre: "Awa a rejoint l'équipe Boutique", texte: "Rôle : Lecteur", url: "/equipes/e" });
    expect(direAvis(avis({ type: "resume", donnees: { missions: 1, taches: 0, minutes: 90 } })).texte).toMatch(/^1 mission faite, 1\sh\s30.* de travail\.$/);
    expect(direAvis(avis({ type: "evenement", titre: "Réunion", event_id: "v", donnees: { date: "2027-01-12", debut: "09:30:00" } }))).toMatchObject({ titre: "Réunion", url: "/calendrier/v" });
  });
  it("regroupe tout, sauf les événements", () => {
    const n = regrouper([avis({}), avis({ type: "retard", donnees: { date: "2027-01-12" } }), avis({ type: "evenement", event_id: "v", donnees: { date: "2027-01-12" } })]);
    expect(n.map((x) => [x.titre, x.sujet])).toEqual([["Logo", "evenement-v"], ["2 nouvelles notifications", "avis"]]); expect(regrouper([avis({})])).toHaveLength(1); expect(regrouper([])).toEqual([]);
  });
});

it("lit un lien d'invitation collé, et rien d'autre", () => {
  const c = "0123456789ABCDEF0123";
  for (const s of [c, c.toLowerCase(), ` https://x.test/invitation/${c}?a=1 `]) expect(lireCodeEquipe(s)).toBe(c);
  for (const s of ["", "ABCDE-12345", `${c}0`, `https://x.test/${c}/autre`]) expect(lireCodeEquipe(s)).toBeNull();
});

it("rôles : un administrateur ne touche ni aux administrateurs ni aux propriétaires", () => {
  expect(rolesADonner("membre")).toEqual([]); expect(rolesADonner("administrateur")).toEqual(["membre", "lecteur"]);
  expect([peutGerer("administrateur", "administrateur"), peutGerer("administrateur", "membre"), peutGerer("proprietaire", "proprietaire")]).toEqual([false, true, true]);
});

it("responsable et rappel : absent, vide ou choisi", () => {
  const id = "3f2b8c1e-5a4d-4e6f-8a7b-9c0d1e2f3a4b";
  expect(schemaTacheRapide.parse({ titre: "T" }).responsable_id).toBeUndefined(); expect(schemaTacheRapide.parse({ titre: "T", responsable_id: "" }).responsable_id).toBeNull();
  expect(schemaTache.parse({ titre: "T", statut: "a_faire", responsable_id: id }).responsable_id).toBe(id); expect(schemaTache.safeParse({ titre: "T", statut: "a_faire", responsable_id: "x" }).success).toBe(false);
  const e = { titre: "E", date: "2027-01-12" };
  expect(schemaEvenement.parse({ ...e, rappel: "0" }).rappel).toBe(0); expect(schemaEvenement.parse({ ...e, rappel: "" }).rappel).toBeNull(); expect(schemaEvenement.safeParse({ ...e, rappel: "7" }).success).toBe(false);
});
