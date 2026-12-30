import { describe, expect, it } from "vitest";
import { aujourdhui, dire, duree, estJour, jourSemaine, momentDuJour } from "@/domain/dates";
import { estMesurable, estVague, suggererModele } from "@/domain/objectif/precision";
import { alleger } from "@/domain/planification/alleger";
import { decaler } from "@/domain/planification/decaler";
import { faisabilite } from "@/domain/planification/faisabilite";
import { genererMissions } from "@/domain/planification/generer";
import { calculerSemaine } from "@/domain/progression/semaine";
import { guider, tempsEnCours, titreVague } from "@/domain/motivation/guide";

const semaine = (minutes: number, jours = [1, 2, 3, 4, 5]) => jours.map((jour) => ({ jour, minutes }));
const LUNDI = "2027-01-04";

import { lienRecent } from "@/domain/session";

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

describe("semaine en un coup d'œil", () => {
  const m = (id: string, date: string, faite_date: string | null = null) => ({ id, titre: id, minutes: 30, date, faite_date, statut: faite_date ? "faite" as const : "a_faire" as const });
  // 2026-12-30 est un mercredi
  it("va du lundi au dimanche et range chaque mission à son vrai jour", () => {
    const s = calculerSemaine([m("a", "2026-12-28", "2026-12-29"), m("b", "2026-12-28"), m("c", "2026-12-30", "2026-12-30"), m("d", "2026-12-30"), m("e", "2027-01-02")], "2026-12-30");
    expect(s.map((x) => x.jour)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(s.map((x) => x.etat)).toEqual(["passe", "fait", "encours", "libre", "libre", "prevu", "libre"]);
    expect(s[2].faites).toBe(1);
  });
  it("compte comme réussi un jour passé où l'on a avancé, même en partie", () => {
    expect(calculerSemaine([m("a", "2026-12-28", "2026-12-28"), m("b", "2026-12-28")], "2026-12-30")[0].etat).toBe("fait");
  });
  it("suit l'heure de la personne, pas celle du serveur", () => {
    const t = new Date("2026-12-30T20:30:00Z");
    expect(momentDuJour("Africa/Abidjan", t)).toBe("soir");
    expect(momentDuJour("Europe/Paris", t)).toBe("nuit");
    expect(momentDuJour("America/New_York", t)).toBe("jour");
    expect(momentDuJour("Africa/Abidjan", new Date("2026-12-30T00:10:00Z"))).toBe("nuit");
  });
});

describe("guide de la mission", () => {
  it("fait toujours exactement la durée prévue, sans temps vide", () => {
    for (let m = 1; m <= 600; m++) { const t = guider("Lire le chapitre 2", m); expect(t.reduce((s, x) => s + x.minutes, 0)).toBe(m); expect(t.every((x) => x.minutes > 0)).toBe(true); }
  });
  it("suit le premier verbe du titre et reste neutre s'il ne le connaît pas", () => {
    const debut = (t: string, i = "") => guider(t, 30, i)[0].texte;
    expect(debut("Écrire un court texte et le corriger")).toContain("idées");
    expect(debut("Refaire les exercices ratés")).toContain("problème");
    expect(debut("Séance facile", "🏃")).toContain("Échauffe");
    expect(debut("Zorglub")).toContain("Prépare ce qu'il te faut");
  });
  it("repère les titres qui ne disent pas quoi faire", () => {
    expect(["Mission 1", "Séance 12", "Jour 3 :", "4"].every(titreVague)).toBe(true);
    expect(["Mission 1 : lire le cours", "Lire 10 pages", "Étape finale"].some(titreVague)).toBe(false);
  });
  it("sait quel temps est en cours", () => {
    const t = guider("Lire", 30);
    expect([0, 179, 180, 1799, 5000].map((s) => tempsEnCours(t, s))).toEqual([0, 0, 1, 2, 2]);
  });
});

describe("lien reçu par e-mail", () => {
  const t = 1_800_000_000, ms = t * 1000;
  it("dispense du mot de passe actuel pendant 30 minutes seulement", () => {
    expect(lienRecent([{ method: "otp", timestamp: t - 60 }], ms)).toBe(true);
    expect(lienRecent([{ method: "otp", timestamp: t - 1801 }], ms)).toBe(false);
    expect(lienRecent([{ method: "password", timestamp: t - 60 }], ms)).toBe(false);
    for (const x of [undefined, "otp", [null], ["otp"], [{ method: "otp" }]]) expect(lienRecent(x, ms)).toBe(false);
  });
});
