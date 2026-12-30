import { estimerPages } from "./lecture";
import { MAX_TACHES, MAX_TITRE, type Programme, type TacheLue } from "./types";

/** Contrôles communs au texte et aux tableaux : longueurs, organisation, estimations. */
export function assembler(titre: string | null, lues: Omit<TacheLue, "id">[], avertissements: string[] = []): Programme {
  const av = [...avertissements];
  if (lues.length > MAX_TACHES) av.push(`Ton programme contient ${lues.length} tâches. Seules les ${MAX_TACHES} premières sont reprises ici : importe la suite dans un autre objectif.`);
  const coupees = lues.filter((t) => t.titre.length > MAX_TITRE).length;
  if (coupees) av.push(`Lignes très longues raccourcies : ${coupees}. Vérifie-les dans la liste.`);
  const taches = lues.slice(0, MAX_TACHES).map((t, id) => {
    const pages = t.minutes === null ? estimerPages(t.titre) : null;
    return { ...t, id, titre: t.titre.length > MAX_TITRE ? `${t.titre.slice(0, MAX_TITRE - 1)}…` : t.titre, minutes: t.minutes ?? pages, deduite: t.deduite || pages !== null };
  });
  const avecJour = taches.filter((t) => t.groupe !== null).length;
  const organisation = avecJour > 0 && avecJour >= taches.length / 2 ? "jour"
    : taches.some((t) => t.semaine !== null) ? "semaine" : taches.some((t) => t.section) ? "chapitre" : "liste";
  return { titre: titre?.slice(0, 120) ?? null, organisation, taches, avertissements: av };
}
