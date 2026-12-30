import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { lireFichier } from "@/server/fichiers";
import { decompresser, lireExtension } from "@/server/fichiers/verifier";
import { excel, pdf, pdfScanne, t, word, type LignePdf } from "./aides/fabriquer";

const AUJ = "2026-12-30";
const lire = async (nom: string, o: Buffer) => (await lireFichier(nom, o, AUJ)).programme;
const vue = (p: Awaited<ReturnType<typeof lire>>) => p.taches.map((x) => [x.titre, x.minutes]);

describe("Word", () => {
  it("titres, listes à niveaux et numéros", async () => {
    const p = await lire("a.docx", await word([
      t.titre("Mon année d'anglais"), t.h(1, "Chapitre 1 : Se présenter"), t.h(2, "Vocabulaire"), t.puce("Apprendre 20 mots (30 min)"), t.puce("Réviser"),
      t.h(2, "Oral"), t.num("Dialogue"), t.h(1, "Chapitre 2 : Voyager (2 h)"), t.h(1, "Bilan"), t.puce("Sujets"), t.puce("Sujet A", 1), t.puce("Sujet B", 1)]));
    expect(p).toMatchObject({ titre: "Mon année d'anglais", organisation: "chapitre", avertissements: [] });
    expect(vue(p)).toEqual([["Chapitre 1 · Vocabulaire · Apprendre 20 mots", 30], ["Chapitre 1 · Vocabulaire · Réviser", null], ["Chapitre 1 · Oral · Dialogue", null],
      ["Chapitre 2 : Voyager", 120], ["Bilan · Sujets · Sujet A", null], ["Bilan · Sujets · Sujet B", null]]);
  });
  it("un tableau par semaine, plusieurs tâches dans une case", async () => {
    const e = ["Jour", "Tâche", "Durée"];
    const p = await lire("a.docx", await word([t.titre("Planning"), t.p("Semaine 1"), t.table([e, ["Lundi", "Lire\nRésumer", "1h"], ["Mardi", "Exercices", "45 min"]]), t.p("Semaine 2"), t.table([e, ["Lundi", "Sujet", "2h"]]), t.p("Bon courage !")]));
    expect(p.taches.map((x) => [x.semaine, x.jourSemaine, x.titre, x.minutes])).toEqual([[1, 1, "Lire", 30], [1, 1, "Résumer", 30], [1, 2, "Exercices", 45], [2, 1, "Sujet", 120]]);
    expect(p.organisation).toBe("jour");
    expect(new Set(p.taches.map((x) => x.groupe)).size).toBe(3);
    expect(p.avertissements.join()).toContain("non reprises : 1");
  });
  it("emploi du temps avec les jours en colonnes", async () => {
    const p = await lire("a.docx", await word([t.table([["", "Lundi", "Mardi", "Jeudi"], ["8h-9h", "Maths", "-", "SVT (30 min)"], ["Semaine 2", "Physique", "Anglais\nMaths", "Repos"]])]));
    expect(p.taches.map((x) => [x.semaine, x.jourSemaine, x.titre, x.minutes])).toEqual([[null, 1, "Maths", 60], [null, 4, "SVT", 30], [2, 1, "Physique", null], [2, 2, "Anglais", null], [2, 2, "Maths", null]]);
  });
});

describe("Excel", () => {
  it("dates, heures, nombres, cellules vides et titre au-dessus", async () => {
    const p = await lire("a.xlsx", await excel({ Feuil1: [["Planning de mars", null, null], ["Date", "Activité", "Durée"], [new Date(Date.UTC(2027, 2, 1)), "Lire", { heure: 1.5 }], [null, "Noter", 20], [new Date(Date.UTC(2027, 2, 3)), "Projet", "8h"]] }));
    expect(p.titre).toBe("Planning de mars");
    expect(p.taches.map((x) => [x.date, x.titre, x.minutes])).toEqual([["2027-03-01", "Lire", 90], ["2027-03-01", "Noter", 20], ["2027-03-03", "Projet", 480]]);
  });
  it("une feuille par semaine, et feuille sans rapport signalée", async () => {
    const f = [["Jour", "Tâche"], ["Lundi", "A"], ["Mardi", "B"]];
    const p = await lire("a.xlsx", await excel({ "Semaine 1": f, "Semaine 2": f, Budget: [["Prix", "Total"], [10, 20]] }));
    expect(p.taches.map((x) => [x.semaine, x.titre])).toEqual([[1, "A"], [1, "B"], [2, "A"], [2, "B"]]);
    expect(p.avertissements.join()).toContain("Tableaux non repris");
  });
  it("une simple liste sans titres de colonnes", async () => {
    expect(vue(await lire("a.xlsx", await excel({ Feuil1: [["Lire", "30 min"], ["Écrire", "1h"]] })))).toEqual([["Lire", 30], ["Écrire", 60]]);
  });
});

describe("PDF", () => {
  it("titres, puces, lignes coupées, numéros de page", async () => {
    const l: LignePdf[] = [[50, 20, "Programme de révision"], [50, 14, "Chapitre 1 : Le bilan"], [60, 11, "• Lire le cours (1h)"],
      [60, 11, "• Faire tous les exercices du manuel, puis comparer mes réponses avec le corrigé du"], [70, 11, "professeur"], [50, 14, "Chapitre 2 : Le résultat"], [60, 11, "• Fiche"], "page", [60, 11, "• Quiz 10 min"], "page", [60, 11, "• Sujet"]];
    const p = await lire("a.pdf", await pdf(l, (n) => `Page ${n} sur 3`));
    expect(p.titre).toBe("Programme de révision");
    expect(vue(p)).toEqual([["Chapitre 1 · Lire le cours", 60], ["Chapitre 1 · Faire tous les exercices du manuel, puis comparer mes réponses avec le corrigé du professeur", null],
      ["Chapitre 2 · Fiche", null], ["Chapitre 2 · Quiz", 10], ["Chapitre 2 · Sujet", null]]);
  });
  it("tableau avec une case sur deux lignes, coupé par un saut de page", async () => {
    const e: LignePdf = [[50, "Semaine"], [120, "Jour"], [200, "Tâche"], [450, "Durée"]];
    const p = await lire("a.pdf", await pdf([[50, 16, "Mon planning"], { saut: 10 }, e, { saut: 10 }, [[50, "1"], [120, "Lundi"], [200, "Lire le chapitre 1"], [450, "45 min"]], { saut: 10 },
      [[120, "Mardi"], [200, "Exercices de la page 12"], [450, "1h"]], [[200, "et correction"]], { saut: 10 }, [[50, "2"], [120, "Lundi"], [200, "Sujet blanc"], [450, "2h"]], "page", e, { saut: 10 }, [[120, "Jeudi"], [200, "Bilan"], [450, "30 min"]]]));
    expect(p.titre).toBe("Mon planning");
    expect(p.taches.map((x) => [x.semaine, x.jourSemaine, x.titre, x.minutes])).toEqual([[1, 1, "Lire le chapitre 1", 45], [1, 2, "Exercices de la page 12 et correction", 60], [2, 1, "Sujet blanc", 120], [2, 4, "Bilan", 30]]);
  });
  it("colonnes serrées, titres centrés, durée coupée et deux tableaux", async () => {
    const e: LignePdf = [[60, "Jour"], [115, "Matière"], [230, "Activité"], [340, "Durée"]], s = { saut: 9 };
    const p = await lire("a.pdf", await pdf([[50, 11, "Semaine 1"], s, e, s, [[50, "Mercredi"], [101, "Mathématiques"], [187, "Relire le cours sur les"], [345, "45"]], [[187, "fonctions"], [345, "min"]], s,
      [[50, "Jeudi"], [101, "SVT"], [187, "Fiche"], [345, "1h"]], { saut: 20 }, [50, 11, "Semaine 2"], s, e, s, [[50, "Lundi"], [101, "Anglais"], [187, "Oral"], [345, "2h"]]]));
    expect(p.taches.map((x) => [x.semaine, x.jourSemaine, x.titre, x.minutes])).toEqual([[1, 3, "Mathématiques · Relire le cours sur les fonctions", 45], [1, 4, "SVT · Fiche", 60], [2, 1, "Anglais · Oral", 120]]);
  });
  it("document scanné, en partie ou en entier", async () => {
    await expect(lire("a.pdf", await pdfScanne())).rejects.toThrow("scanné");
  });
});

describe("fichiers refusés", () => {
  const zip = (nom: string, clair: Buffer, declare = clair.length) => {
    const c = deflateRawSync(clair), n = Buffer.from(nom), l = Buffer.alloc(30), d = Buffer.alloc(46), f = Buffer.alloc(22);
    l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(8, 8); l.writeUInt32LE(c.length, 18); l.writeUInt32LE(declare, 22); l.writeUInt16LE(n.length, 26);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(8, 10); d.writeUInt32LE(c.length, 20); d.writeUInt32LE(declare, 24); d.writeUInt16LE(n.length, 28);
    f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(1, 8); f.writeUInt16LE(1, 10); f.writeUInt32LE(46 + n.length, 12); f.writeUInt32LE(30 + n.length + c.length, 16);
    return Buffer.concat([l, n, c, d, n, f]);
  };
  it("bombe de décompression, même avec une taille mensongère", () => {
    expect(decompresser(zip("a", Buffer.from("ok"))).get("a")!.toString()).toBe("ok");
    expect(() => decompresser(zip("a", Buffer.alloc(100 * 1024 * 1024), 10))).toThrow("lire ce fichier");
  });
  it("faux types, anciens formats, macros, protégés, abîmés, trop gros", async () => {
    const w = await word([t.p("Lire")]), refus: [string, Buffer, string][] = [
      ["a.pdf", Buffer.from("bonjour"), "lire ce fichier"], ["a.docx", Buffer.from("%PDF-1.7"), "lire ce fichier"], ["a.xlsx", w, "lire ce fichier"], ["a.docx", w.subarray(0, w.length / 2), "lire ce fichier"],
      ["a.pdf", Buffer.from("%PDF-1.7\nabîmé"), "lire ce fichier"], ["a.docx", Buffer.from("d0cf11e0a1b11ae1", "hex"), "mot de passe"], ["a.pdf", Buffer.alloc(0), "vide"], ["a.pdf", Buffer.alloc(11e6), "10 Mo"]];
    for (const [n, o, m] of refus) await expect(lire(n, o), `${n} ${m}`).rejects.toThrow(m);
    expect(() => lireExtension("a.doc")).toThrow(".docx");
    expect(() => lireExtension("a.xlsm")).toThrow("macros");
    expect(() => lireExtension("a.exe")).toThrow("pas accepté");
  });
  it("feuille Excel démesurée", async () => {
    const { lireExcel } = await import("@/server/fichiers/excel");
    await expect(lireExcel(Buffer.alloc(0), new Map([["xl/worksheets/sheet1.xml", Buffer.from('<c r="XFD1048576"/>')]]))).rejects.toThrow("trop grande");
  });
});
