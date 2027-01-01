import { suggererModele } from "./precision";

/** Des exemples à toucher, jamais ajoutés tout seuls : la personne choisit ses actions. */
const COMMUNES = [
  ["Lister ce que je dois apprendre ou préparer", "Faire un premier essai, même imparfait", "Noter ce qui m'a bloqué et chercher une réponse"],
  ["Refaire ce qui m'a posé problème", "Avancer sur la partie la plus difficile", "Montrer mon travail à quelqu'un"],
  ["M'entraîner comme le jour J", "Corriger mes derniers points faibles", "Vérifier que mon résultat est atteint"],
];
type Modele = { id: string; mots_cles: string[]; etapes: { taches: string[] }[] };

/** Les idées de chaque étape : celles du modèle choisi, sinon du modèle qui ressemble à l'objectif, sinon des idées communes. */
export function ideesParEtape(texte: string, modeles: Modele[], choisi: string | null, etapes: number): string[][] {
  const m = modeles.find((x) => x.id === choisi) ?? suggererModele(texte, modeles), l = m ? m.etapes.map((e) => e.taches) : COMMUNES;
  // La dernière étape reste la dernière, même si leur nombre a changé.
  return Array.from({ length: etapes }, (_, i) => l[i === etapes - 1 && i > 0 ? l.length - 1 : Math.min(i, l.length - 1)] ?? []);
}

/** Retire les lignes vides et les doublons. */
export const nettoyerActions = (l: string[]) => [...new Set(l.map((t) => t.trim()).filter(Boolean))];
