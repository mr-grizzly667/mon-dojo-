import mammoth from "mammoth";
import type { Bloc } from "@/domain/analyse/types";

type Noeud = {
  type: string; value?: string; children?: Noeud[]; styleName?: string | null; numbering?: { isOrdered: boolean; level: string } | null;
};
const texte = (n: Noeud): string => n.type === "text" ? n.value ?? "" : n.type === "break" ? "\n" : n.type === "tab" ? " " : (n.children ?? []).map(texte).join("");

/** Garde la structure de Word : titres, niveaux de liste et tableaux. */
export async function lireWord(o: Buffer): Promise<Bloc[]> {
  let doc: Noeud | undefined;
  await mammoth.convertToHtml({ buffer: o }, {
    transformDocument: (d: Noeud) => { doc = d; return { ...d, children: [] }; }, // on lit la structure, pas le HTML
  });
  const blocs: Bloc[] = [];
  const parcourir = (l: Noeud[]) => {
    for (const n of l) {
      if (n.type === "table") {
        const lignes = (n.children ?? []).filter((r) => r.type === "tableRow").map((r) => (r.children ?? []).map((c) => cellule(c)));
        // Un tableau d'une seule colonne sert souvent de cadre : on lit son contenu normalement.
        if (lignes.every((r) => r.length < 2)) (n.children ?? []).forEach((r) => (r.children ?? []).forEach((c) => parcourir(c.children ?? [])));
        else blocs.push({ type: "tableau", lignes });
      } else if (n.type === "paragraph") {
        const titre = /^(?:heading|titre) (\d)/i.exec(n.styleName ?? ""), grand = /^(title|titre)$/i.test(n.styleName ?? "");
        const niveau = Number(n.numbering?.level ?? 0);
        const debut = grand ? "# " : titre ? `${"#".repeat(Math.min(6, Number(titre[1]) + 1))} ` : n.numbering ? `${"  ".repeat(niveau)}${n.numbering.isOrdered ? "1." : "-"} ` : "";
        texte(n).split("\n").forEach((t, i) => { if (t.trim()) blocs.push({ type: "ligne", texte: (i ? "" : debut) + (debut ? t.trim() : t) }); });
      } else if (n.children) parcourir(n.children);
    }
  };
  const cellule = (c: Noeud): string => (c.children ?? []).map((x) => (x.type === "table" ? (x.children ?? []).flatMap((r) => (r.children ?? []).map(cellule)).join("\n") : texte(x))).filter((t) => t.trim()).join("\n");
  parcourir(doc?.children ?? []);
  return blocs;
}
