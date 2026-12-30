import type { Jour } from "../dates";
import { assembler } from "./assembler";
import { estChapitre, lireSemaine } from "./lecture";
import { lireTableau, trouverEntete, type Contexte } from "./tableau";
import { analyserTexte } from "./texte";
import type { Bloc, Programme, TacheLue } from "./types";

const enLigne = (l: string[]) => l.map((c) => c.replace(/\s+/g, " ").trim()).filter(Boolean).join(" : ");
export const enTexte = (blocs: Bloc[]) => blocs.map((b) => (b.type === "ligne" ? b.texte : b.lignes.map(enLigne).filter(Boolean).join("\n"))).join("\n");

/** Comprend un document qui mélange texte et tableaux (Word, Excel, PDF). */
export function analyserDocument(blocs: Bloc[], aujourdhui: Jour): Programme {
  const taches: Omit<TacheLue, "id">[] = [];
  let contexte: Contexte = { semaine: null, section: null }, titre: string | null = null;
  let entete: string[] | null = null, compris = 0, incompris = 0, dehors = 0, nonLues = 0, groupes = 0;
  blocs.forEach((b, i) => {
    if (b.type === "ligne") {
      const t = b.texte.replace(/^[\s#]+/, "").trim(), s = lireSemaine(t);
      entete = null;
      if (s) contexte = { semaine: s.numero, section: null };
      else if (b.texte.startsWith("#") || estChapitre(t) || blocs[i + 1]?.type === "tableau") {
        // Seul titre du document : c'est son nom. S'il y en a d'autres, c'est une partie parmi elles.
        if (i === 0 && !estChapitre(t) && (blocs[i + 1]?.type === "ligne" || !blocs.slice(1).some((x) => x.type === "ligne" && x.texte.startsWith("#")))) titre = t; else contexte = { ...contexte, section: t };
      } else if (i === 0) titre = t; else if (t) dehors++;
      return;
    }
    // Un tableau coupé par un saut de page continue avec les colonnes du précédent.
    const suite = entete && b.lignes[0]?.length === (entete as string[]).length && !trouverEntete(b.lignes);
    const lignes = suite ? [entete as string[], ...b.lignes] : b.lignes, r = lireTableau(lignes, aujourdhui, contexte);
    if (!r) { incompris++; return; }
    entete = r.entete; compris++; nonLues += r.nonLues; titre ??= r.titre;
    taches.push(...r.taches.map((x) => ({ ...x, groupe: x.groupe === null ? null : x.groupe + groupes })));
    groupes += 1 + Math.max(-1, ...r.taches.map((x) => x.groupe ?? -1));
  });
  // Si l'essentiel est écrit hors des tableaux, on lit tout comme du texte.
  if (!compris || taches.length * 2 < dehors) return analyserTexte(enTexte(blocs), aujourdhui);
  const av: string[] = [];
  if (dehors) av.push(`J'ai lu les tableaux. Lignes de texte autour, non reprises : ${dehors}. Si elles contiennent des tâches, colle-les à la place du fichier.`);
  if (incompris) av.push(`Tableaux non repris, car leurs colonnes ne sont pas reconnues : ${incompris}.`);
  if (nonLues) av.push(`Jours ou dates non compris : ${nonLues}. Vérifie ces lignes dans l'aperçu.`);
  return assembler(titre, taches, av);
}
