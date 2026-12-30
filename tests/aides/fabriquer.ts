import { Document, HeadingLevel, LevelFormat, Packer, Paragraph, Table, TableCell, TableRow } from "docx";
import { PDFDocument, StandardFonts } from "pdf-lib";
import ecrire from "write-excel-file/node";

const p = (text: string) => new Paragraph(text);
export const t = {
  p, h: (n: 1 | 2, text: string) => new Paragraph({ text, heading: n === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2 }),
  titre: (text: string) => new Paragraph({ text, heading: HeadingLevel.TITLE }),
  puce: (text: string, level = 0) => new Paragraph({ text, bullet: { level } }),
  num: (text: string) => new Paragraph({ text, numbering: { reference: "n", level: 0 } }),
  table: (l: string[][]) => new Table({ rows: l.map((r) => new TableRow({ children: r.map((c) => new TableCell({ children: c.split("\n").map(p) })) })) }),
};
export const word = (children: (Paragraph | Table)[]) => Packer.toBuffer(new Document({
  numbering: { config: [{ reference: "n", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1." }] }] }, sections: [{ children }],
}));

export type Case = string | number | Date | { heure: number } | null;
export async function excel(feuilles: Record<string, Case[][]>) {
  const noms = Object.keys(feuilles);
  const data = noms.map((n) => feuilles[n].map((l) => l.map((c) => c === null ? null : c instanceof Date ? { value: c, type: Date, format: "dd/mm/yyyy" } : typeof c === "object" ? { value: c.heure / 24, type: Number, format: "h:mm" } : { value: c })));
  const r = await (ecrire as any)(noms.map((sheet, i) => ({ sheet, data: data[i] })));
  return r.toBuffer() as Promise<Buffer>;
}

/** Chaque ligne : [x, taille, texte] ou plusieurs colonnes [[x, texte], …]. `null` saute une ligne. */
export type LignePdf = [number, number, string] | [number, string][] | { saut: number } | "page";
export async function pdf(lignes: LignePdf[], repere?: (n: number) => string) {
  const d = await PDFDocument.create(), f = await d.embedFont(StandardFonts.Helvetica);
  let page = d.addPage([595, 842]), y = 780, n = 1;
  const pied = () => repere && page.drawText(repere(n), { x: 280, y: 30, size: 9, font: f });
  pied();
  for (const l of lignes) {
    if (l === "page" || y < 60) { page = d.addPage([595, 842]); y = 780; n++; pied(); if (l === "page") continue; }
    if ("saut" in (l as object)) { y -= (l as { saut: number }).saut; continue; }
    if (typeof (l as unknown[])[0] === "number") { const [x, size, texte] = l as [number, number, string]; page.drawText(texte, { x, y, size, font: f }); y -= size * 1.4; }
    else { for (const [x, texte] of l as [number, string][]) page.drawText(texte, { x, y, size: 11, font: f }); y -= 13.5; }
  }
  return Buffer.from(await d.save());
}
export async function pdfScanne(pages = 2) {
  const d = await PDFDocument.create();
  for (let i = 0; i < pages; i++) d.addPage().drawRectangle({ x: 50, y: 50, width: 400, height: 600 });
  return Buffer.from(await d.save());
}
