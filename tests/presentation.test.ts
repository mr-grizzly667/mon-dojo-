import { describe, expect, it } from "vitest";
import { analyserTexte } from "@/domain/analyse/texte";
import { lireFichier } from "@/server/fichiers";
import { t, word } from "./aides/fabriquer";

const AUJ = "2026-12-31";
const BUT = "En 12 semaines, à raison d’1h par jour et 6 jours sur 7, l’objectif est d’acquérir les bases et de publier un premier rapport ; la spécialité visée est la sécurité web.";
const tri = (p: ReturnType<typeof analyserTexte>) => ({ taches: p.taches.filter((x) => !x.presentation).map((x) => x.titre), textes: p.taches.filter((x) => x.presentation).map((x) => x.titre) });

describe("textes de présentation", () => {
  it("un document Word : le paragraphe d'objectif est mis de côté, entier, et les vraies tâches restent", async () => {
    const { programme: p } = await lireFichier("a.docx", await word([t.titre("Programme cybersécurité"), t.h(1, "Présentation"), t.p("Ce document explique comment devenir analyste."), t.h(1, "Objectif et rythme"), t.p(BUT),
      t.table([["Jours", "Séance d’1h"], ["Lundi au samedi", "40 min de pratique, 20 min de notes"], ["Dimanche", "Repos"]]), t.h(1, "Phase 1 : Réseaux"), t.puce("Lire le modèle OSI"), t.puce("Faire le labo (1h)"), t.h(1, "Phase 2 : Web"), t.puce("XSS")]), AUJ);
    expect(tri(p).taches).toEqual(["Phase 1 · Lire le modèle OSI", "Phase 1 · Faire le labo", "Phase 2 · XSS"]);
    expect(tri(p).textes).toEqual(["Ce document explique comment devenir analyste.", BUT, "Jours : Séance d’1h", "Lundi au samedi : 40 min de pratique, 20 min de notes"]);
    expect(p.organisation).toBe("chapitre");
  });
  it("un chapitre décrit par un paragraphe reste une tâche, sous son titre", () => {
    const d = "Cette partie est la plus longue du parcours : elle présente les grands comptes, leur rôle et la façon de les lire dans un vrai document.";
    expect(tri(analyserTexte(`Chapitre 1 : Le bilan\n${d}\nChapitre 2 : Le résultat\n- Lire`, AUJ))).toEqual({ taches: ["Chapitre 1 : Le bilan", "Chapitre 2 · Lire"], textes: [d] });
  });
  it("dans le doute, la ligne reste une tâche", () => {
    const longue = "Lire les pages 10 à 40 du manuel, noter les mots nouveaux dans le cahier, puis vérifier que chaque définition est claire avant de passer à la suite.";
    expect(tri(analyserTexte(`Chapitre 1\n${longue}\nChapitre 2\n- ${BUT.replace(" ;", ",")}`, AUJ)).textes).toEqual([]);
    expect(tri(analyserTexte(`Objectifs\nCourir 20 min\nApprendre 10 mots\nChapitre 2\nExercices`, AUJ)).textes).toEqual([]);
    expect(tri(analyserTexte(`Objectifs de la semaine\nVélo\nNatation 30 min\nLundi : Yoga\nChapitre 2\n- Lire`, AUJ)).textes).toEqual([]);
    // Une journée ou une semaine ne perd jamais son seul contenu.
    expect(tri(analyserTexte(`Lundi\n${BUT}\nMardi : Vélo`, AUJ)).textes).toEqual([]);
    expect(tri(analyserTexte(`Semaine 1\n${BUT.replace(" ;", ",")}\nSemaine 2\n- Lire`, AUJ)).textes).toEqual([]);
    expect(tri(analyserTexte(BUT.replace(" ;", ","), AUJ))).toMatchObject({ textes: [], taches: [expect.any(String)] });
  });
});
