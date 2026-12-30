import lire from "read-excel-file/node";
import type { Bloc } from "@/domain/analyse/types";
import { FichierRefuse } from "./verifier";

const deux = (n: number) => String(n).padStart(2, "0");

/** Une cellule « 1:30 » est une heure pour Excel : elle arrive comme une date de 1899. */
function cellule(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    if (Number.isNaN(+v)) return "";
    if (v.getUTCFullYear() < 1901) {
      const min = Math.round((((+v - Date.UTC(1899, 11, 30)) % 86_400_000) + 86_400_000) % 86_400_000 / 60_000);
      return `${Math.floor(min / 60)}h${deux(min % 60)}`;
    }
    return `${v.getUTCFullYear()}-${deux(v.getUTCMonth() + 1)}-${deux(v.getUTCDate())}`;
  }
  if (typeof v === "number") return String(Math.round(v * 1000) / 1000);
  return String(v);
}

function numeroColonne(lettres: string) {
  return [...lettres].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
}

export async function lireExcel(o: Buffer, contenu: Map<string, Buffer>): Promise<Bloc[]> {
  // Une seule cellule placée tout en bas ferait créer des milliards de cases vides.
  for (const [nom, xml] of contenu) {
    if (!/^xl\/worksheets\/.*\.xml$/i.test(nom)) continue;
    let lignes = 0, colonnes = 0;
    for (const m of xml.toString("latin1").matchAll(/<c\b[^>]*?\br="([A-Z]{1,3})(\d{1,7})"/g)) { lignes = Math.max(lignes, +m[2]); colonnes = Math.max(colonnes, numeroColonne(m[1])); }
    if (lignes * colonnes > 1_000_000) throw new FichierRefuse("Une feuille de ce fichier est trop grande. Copie ton programme dans un nouveau fichier Excel, puis réessaie.");
  }
  const feuilles = await lire(o);
  return feuilles.flatMap(({ sheet, data }): Bloc[] => {
    const lignes = data.map((l) => l.map(cellule)).filter((l) => l.some((c) => c.trim()));
    if (!lignes.length) return [];
    // « Feuil1 » n'apporte rien ; « Semaine 2 » ou « Maths » si.
    const nomUtile = !/^(feuil(le)?|sheet) ?\d*$/i.test(sheet) && (feuilles.length > 1 || /\d/.test(sheet));
    return [...(nomUtile ? [{ type: "ligne" as const, texte: `# ${sheet}` }] : []), { type: "tableau", lignes }];
  });
}
