import { describe, expect, it } from "vitest";
import { analyser } from "@/domain/analyse";
import { decoderTexte } from "@/domain/analyse/fichier";
import { lireDuree } from "@/domain/analyse/lecture";
import { analyserTexte } from "@/domain/analyse/texte";
import { jourSemaine } from "@/domain/dates";
import { diviser, fusionner, modifier } from "@/domain/planification/editer";
import { debutConseille, etapesDuProgramme, joursDuProgramme, planifier, verifierProgramme, type Options } from "@/domain/planification/programme";
import { repartir } from "@/domain/planification/repartir";
import { decaler } from "@/domain/planification/decaler";
import type { Programme } from "@/domain/analyse/types";

const AUJ = "2026-12-30", LUNDI = "2027-01-04";
const sem = (minutes: number, jours = [1, 2, 3, 4, 5]) => jours.map((jour) => ({ jour, minutes }));
const vue = (p: Programme) => p.taches.map((t) => [t.titre, t.minutes]);
const plan = (p: Programme, o: Partial<Options> = {}) => planifier({
  taches: p.taches.map((t) => ({ ...t, minutes: t.minutes ?? 30, estimee: t.minutes === null || t.deduite })), organisation: p.organisation,
  horaire: sem(45), debut: LUNDI, revision: false, garderJournees: true, ...o });

describe("durées", () => {
  it.each([
    ["Lire le cours (1h30)", 90, "Lire le cours"], ["Maths : 45 min", 45, "Maths"], ["2 heures de lecture", 120, "de lecture"],
    ["Exercices - 1 h 15", 75, "Exercices"], ["Réviser 1,5 h", 90, "Réviser"], ["8h-10h : Physique", 120, "Physique"], ["Courir 30-45 min", 45, "Courir"],
    ["2h 10 exercices", 120, "10 exercices"], ["Appeler Awa à 18h30", null, "Appeler Awa à 18h30"], ["Projet (48 h)", 2880, "Projet"], ["A 2h", 120, "A"], ["Prendre 3 habitudes", null, "Prendre 3 habitudes"],
    ["Faire 20 minutes de vélo", 20, "Faire 20 minutes de vélo"],
  ])("%s", (t, minutes, titre) => expect(lireDuree(t)).toEqual({ minutes, titre }));
});

describe("analyse d'un texte", () => {
  it("semaines, chapitres et listes", () => {
    const p = analyserTexte("Programme de comptabilité\n\nSemaine 1 : Les bases\nChapitre 1 : Le bilan\n- Lire le cours (1h)\n- Exercices 1 à 5\nSemaine 2\nChapitre 2 : Le résultat (3 h)\n", AUJ);
    expect(p).toMatchObject({ titre: "Programme de comptabilité", organisation: "semaine" });
    expect(vue(p)).toEqual([["Chapitre 1 · Lire le cours", 60], ["Chapitre 1 · Exercices 1 à 5", null], ["Chapitre 2 : Le résultat", 180]]);
    expect(p.taches.map((t) => t.semaine)).toEqual([1, 1, 2]);
  });
  it("jours, repos, tâches sur une ligne et durée partagée", () => {
    const p = analyserTexte("Jour 1 : Courir 20 min\nJour 2 : Repos\nJour 3 (1 h)\n- Pompes\n- Abdos\nJour 4 : Maths 1h ; Français 30 min", AUJ);
    expect(p.organisation).toBe("jour");
    expect(vue(p)).toEqual([["Courir", 20], ["Pompes", 30], ["Abdos", 30], ["Maths", 60], ["Français", 30]]);
    expect(p.taches.map((t) => t.groupe)).toEqual([0, 2, 2, 3, 3]);
  });
  it("plusieurs jours sur une ligne, remis dans l'ordre", () => {
    const p = analyserTexte("Lundi et jeudi : Course 30 min\nMardi : Vélo 40 min", AUJ);
    expect(p.taches.map((t) => [t.jourSemaine, t.titre])).toEqual([[1, "Course"], [2, "Vélo"], [4, "Course"]]);
  });
  it("chapitres seuls, liste imbriquée, liste simple", () => {
    expect(vue(analyserTexte("Chapitre 1 : A\nChapitre 2 : B (2h)\nChapitre 3 : C", AUJ))).toEqual([["Chapitre 1 : A", null], ["Chapitre 2 : B", 120], ["Chapitre 3 : C", null]]);
    expect(vue(analyserTexte("1. Grammaire\n  - Verbes\n  - Noms\n2. Oral\n  - Dialogue", AUJ))).toEqual([["Grammaire · Verbes", null], ["Grammaire · Noms", null], ["Oral · Dialogue", null]]);
    const l = analyserTexte("- Chapitre 1\n- Faire une fiche\n- Lire pages 10 à 25", AUJ);
    expect(l.organisation).toBe("liste");
    expect(l.taches.map((t) => [t.titre, t.minutes, t.deduite])).toEqual([["Chapitre 1", null, false], ["Faire une fiche", null, false], ["Lire pages 10 à 25", 35, true]]);
  });
  it("chapitres contenant des semaines", () => {
    const p = analyserTexte("Chapitre 1\nSemaine 1\nLire\nSemaine 2\nExercices\nChapitre 2\nSemaine 3\nLire", AUJ);
    expect(p.taches.map((t) => [t.titre, t.semaine])).toEqual([["Chapitre 1 · Lire", 1], ["Chapitre 1 · Exercices", 2], ["Chapitre 2 · Lire", 3]]);
  });
  it("dates, avec ou sans année", () => {
    const p = analyserTexte("Lundi 4 janvier : A\n05/01/2027 : B\n6/01 : C\n2027-01-07 D", AUJ);
    expect(p.taches.map((t) => [t.date, t.titre])).toEqual([["2027-01-04", "A"], ["2027-01-05", "B"], ["2027-01-06", "C"], ["2027-01-07", "D"]]);
  });
  it("ne perd et n'invente aucune ligne", () => {
    const mots = Array.from({ length: 200 }, (_, i) => `mot${i}x`);
    const source = mots.map((m, i) => (i % 23 === 0 ? `Semaine ${i / 23 + 1} : ${m}` : i % 7 === 0 ? `Chapitre ${i} : ${m}` : i % 5 === 0 ? `Lundi : ${m}` : `- ${m}`)).join("\n");
    const p = analyserTexte(source, AUJ), sortie = p.taches.map((t) => `${t.titre} ${t.section}`).join(" ");
    const taches = mots.filter((_, i) => i % 23 && i % 7 && i % 5);
    expect(taches.filter((m) => !sortie.includes(m))).toEqual([]);
    for (const m of sortie.match(/mot\d+x/g)!) expect(mots).toContain(m);
  });
  it("texte vide ou sans contenu", () => expect(analyserTexte(" \n---\n***", AUJ).taches).toEqual([]));
  it("reste rapide sur un texte énorme ou piégé", () => {
    const t = Date.now();
    analyserTexte("- Lire le chapitre 3 (1h30)\n".repeat(18000), AUJ);
    analyserTexte(`${"1 ".repeat(100000)}\n${"lundi, ".repeat(20000)}\n${"(".repeat(100000)}`, AUJ);
    expect(Date.now() - t).toBeLessThan(8000);
  });
});

describe("tableaux", () => {
  it("CSV français : cellules vides héritées, durées variées", async () => {
    const p = await analyser({ type: "csv", contenu: "Semaine;Jour;Chapitre;Tâche;Durée\n1;Lundi;Chapitre 1 : Bases;Lire;30\n;Mardi;;\"Exercices; série A\";1h15\n2;Lundi;Chapitre 2;Repos;\n;;;Lire;" }, AUJ);
    expect(p.organisation).toBe("jour");
    expect(vue(p)).toEqual([["Chapitre 1 · Lire", 30], ["Chapitre 1 · Exercices; série A", 75], ["Chapitre 2 · Lire", null]]);
    expect(p.taches.map((t) => [t.semaine, t.jourSemaine])).toEqual([[1, 1], [1, 2], [2, 1]]);
  });
  it("virgules, dates, durée en heures", async () => {
    const p = await analyser({ type: "csv", contenu: "Date,Activité,Durée (heures)\n04/01/2027,Lire,\"1,5\"\n05/01/2027,Écrire,2" }, AUJ);
    expect(p.taches.map((t) => [t.date, t.titre, t.minutes])).toEqual([["2027-01-04", "Lire", 90], ["2027-01-05", "Écrire", 120]]);
  });
  it("tableau collé depuis Excel, et CSV sans titres de colonnes", async () => {
    expect(vue(await analyser({ type: "texte", contenu: "Jour\tTâche\tDurée\n1\tA\t20\n2\tB\t25" }, AUJ))).toEqual([["A", 20], ["B", 25]]);
    expect(vue(await analyser({ type: "csv", contenu: "Lire;30 min\nÉcrire;1h" }, AUJ))).toEqual([["Lire", 30], ["Écrire", 60]]);
  });
});

describe("fichiers", () => {
  const o = (s: string) => new TextEncoder().encode(s);
  it("accepte UTF-8 et l'ancien format d'Excel", () => {
    expect(decoderTexte("a.csv", o("Tâche"))).toEqual({ ok: true, texte: "Tâche" });
    expect(decoderTexte("a.TXT", new Uint8Array([0x54, 0xe2, 0x63, 0x68, 0x65]))).toEqual({ ok: true, texte: "Tâche" });
  });
  it("refuse vide, faux CSV, binaire, autre type, trop long", () => {
    for (const [n, c] of [["a.csv", o("")], ["a.csv", o("%PDF-1.7 x")], ["a.txt", new Uint8Array([65, 0, 66])], ["a.exe", o("x")], ["a.txt", o("x".repeat(500_001))]] as const)
      expect(decoderTexte(n, c).ok).toBe(false);
  });
});

describe("découpage", () => {
  it("divise, garde l'ordre, respecte le temps et les repos", () => {
    const p = plan(analyserTexte("Chapitre 1 (30 min)\nChapitre 2 (100 min)\nChapitre 3 (15 min)", AUJ));
    expect(p.missions.map((m) => [m.date, m.titre, m.minutes])).toEqual([
      ["2027-01-04", "Chapitre 1", 30], ["2027-01-05", "Chapitre 2, partie 1/3", 35], ["2027-01-06", "Chapitre 2, partie 2/3", 35],
      ["2027-01-07", "Chapitre 2, partie 3/3", 30], ["2027-01-07", "Chapitre 3", 15]]);
    expect(p.joursTropLongs).toBe(0);
  });
  it("regroupe les tâches très courtes sans mélanger les chapitres", () => {
    expect(plan(analyserTexte("- A 5 min\n- B 5 min\n- C 5 min\n- D 30 min", AUJ)).missions.map((m) => m.titre)).toEqual(["A + B + C", "D"]);
    expect(plan(analyserTexte("Chapitre 1\n- A 5 min\nChapitre 2\n- B 5 min", AUJ)).missions).toHaveLength(2);
  });
  it("étale une semaine et commence la suivante à sa place", () => {
    const p = plan(analyserTexte("Semaine 1\n- A 20 min\n- B 20 min\n- C 20 min\nSemaine 3\n- D 20 min", AUJ));
    expect(p.missions.map((m) => m.date)).toEqual(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-18"]);
  });
  it("garde les jours et les dates du programme, même trop longs", () => {
    const s = analyserTexte("Lundi : A 2h\nMercredi : B 20 min\nLundi : C 20 min", AUJ);
    expect(joursDuProgramme(s.taches)).toEqual([1, 3]);
    const p = plan(s);
    expect(p.missions.map((m) => m.date)).toEqual(["2027-01-04", "2027-01-06", "2027-01-11"]);
    expect(p.joursTropLongs).toBe(1);
    const c = plan(s, { garderJournees: false });
    expect(c.joursTropLongs).toBe(0);
    expect(c.missions.filter((m) => m.titre.startsWith("A"))).toHaveLength(3);
    const d = analyserTexte("06/01/2027 : A 20 min\n09/01/2027 : B 20 min", AUJ);
    expect(debutConseille(d.taches, AUJ)).toBe("2027-01-06");
    expect(plan(d, { debut: "2027-01-06", horaire: sem(45, [1, 2, 3, 4, 5, 6]) }).missions.map((m) => m.date)).toEqual(["2027-01-06", "2027-01-09"]);
    expect(plan(d, { debut: "2027-01-06" })).toMatchObject({ deplaces: 1 });
    expect(debutConseille(s.taches, AUJ)).toBe(LUNDI);
  });
  it("réserve le dernier jour de la semaine à la révision, désactivable", () => {
    const s = analyserTexte(Array.from({ length: 6 }, (_, i) => `- T${i} 45 min`).join("\n"), AUJ);
    const p = plan(s, { revision: true });
    expect(p.missions.filter((m) => m.type === "revision").map((m) => m.date)).toEqual(["2027-01-08", "2027-01-15"]);
    expect(p.missions.filter((m) => m.date === "2027-01-08")).toHaveLength(1);
    expect(plan(s).missions.every((m) => m.type === "normale")).toBe(true);
  });
  it("respecte toujours ordre, repos, temps et contenu (400 cas au hasard)", () => {
    let g = 7; const h = (n: number) => (g = (g * 48271) % 2147483647) % n;
    for (let k = 0; k < 400; k++) {
      const jours = [1, 2, 3, 4, 5, 6, 7].filter(() => h(2)); if (!jours.length) jours.push(3);
      const min = 10 + h(12) * 5, src = Array.from({ length: 1 + h(25) }, (_, i) => `${h(6) === 0 ? `Semaine ${i + 1}\n` : ""}- T${i} ${1 + h(150)} min`).join("\n");
      const a = analyserTexte(src, AUJ), p = plan(a, { horaire: sem(min, jours), revision: !!h(2) });
      const n = p.missions.filter((m) => m.type === "normale");
      expect(p.joursTropLongs).toBe(0);
      expect(p.missions.every((m) => jours.includes(jourSemaine(m.date)) && m.date >= LUNDI && m.minutes >= 1)).toBe(true);
      expect(n.reduce((s, m) => s + m.minutes, 0)).toBe(a.taches.reduce((s, t) => s + t.minutes!, 0));
      expect(n.map((m) => m.tache)).toEqual(n.map((m) => m.tache).sort((x, y) => x - y));
    }
  });
});

describe("programme trop long", () => {
  const p = analyserTexte("Chapitre 1 (48 h)", AUJ);
  const o = (x: Partial<Options & { fin: string }> = {}) => ({ taches: p.taches.map((t) => ({ ...t, minutes: t.minutes!, estimee: false })), organisation: p.organisation, horaire: sem(45), debut: LUNDI, revision: false, garderJournees: true, fin: "2027-03-14", ...x });
  it("donne les chiffres de la maquette et des solutions qui marchent", () => {
    const r = verifierProgramme(o());
    expect(r).toMatchObject({ ok: false, disponible: 2250, minutesParJour: 60, dateProposee: "2027-04-01", enTrop: 630 });
    expect(verifierProgramme(o({ horaire: sem(60) })).ok).toBe(true);
    expect(verifierProgramme({ ...o(), fin: "2027-04-01" }).ok).toBe(true);
  });
});

describe("étapes et aperçu", () => {
  it("fait une étape par chapitre, 6 quand il y en a plus de 12", () => {
    const e = (n: number) => { const p = analyserTexte(Array.from({ length: n }, (_, i) => `Chapitre ${i + 1}`).join("\n"), AUJ); return { p, ...etapesDuProgramme(p.taches, "12/20") }; };
    expect(e(3).etapes.map((x) => x.titre)).toEqual(["Chapitre 1", "Chapitre 2", "Chapitre 3"]);
    expect(e(3).etapes[2].critere).toBe("12/20");
    const g = e(20);
    expect(g.etapes).toHaveLength(6);
    expect(g.p.taches.map((t) => g.etapeDe(t.id)).at(-1)).toBe(5);
  });
  it("modifie, divise puis fusionne", () => {
    const l = plan(analyserTexte("- A 40 min\n- B 45 min", AUJ)).missions;
    expect(modifier(l, "m0", { date: "2027-01-09" }).map((m) => m.titre)).toEqual(["B", "A"]);
    const d = diviser(l, "m0");
    expect(d.map((m) => [m.titre, m.minutes])).toEqual([["A, partie 1/2", 20], ["A, partie 2/2", 20], ["B", 45]]);
    expect(fusionner(d, d[0].cle).map((m) => [m.titre, m.minutes])).toEqual([["A", 40], ["B", 45]]);
    const dd = diviser(d, d[0].cle);
    expect(dd.slice(0, 2).map((m) => m.titre)).toEqual(["A, partie 1/2 A", "A, partie 1/2 B"]);
    expect(fusionner(dd, dd[0].cle)[0]).toMatchObject({ titre: "A, partie 1/2", minutes: 20 });
    expect(fusionner(l, "m0")[0]).toMatchObject({ titre: "A + B", minutes: 85 });
  });
});

describe("rattrapage", () => {
  const m = (id: string, date: string, minutes = 30) => ({ id, date, minutes });
  it("répartit dans les places libres, ou dit que c'est impossible", () => {
    const suite = [m("b", "2027-01-05"), m("c", "2027-01-06")];
    expect(repartir([m("a", LUNDI)], suite, sem(60), "2027-01-05", "2027-01-06")).toEqual([{ id: "a", date: "2027-01-05" }]);
    expect(repartir([m("a", LUNDI)], suite, sem(45), "2027-01-05", "2027-01-06")).toBeNull();
  });
  it("après un changement de rythme, quitte les jours devenus libres", () => {
    expect(decaler([m("a", "2027-01-05"), m("b", "2027-01-06")], sem(30, [1, 3]), LUNDI, {}, "prevus")).toEqual([{ id: "a", date: "2027-01-06" }, { id: "b", date: "2027-01-11" }]);
  });
});
