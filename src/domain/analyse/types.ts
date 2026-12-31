import type { Jour } from "../dates";

/** Une tâche telle qu'elle figure dans le programme. Rien n'est ajouté : ce qui manque vaut null. */
export type TacheLue = {
  id: number;
  titre: string;
  minutes: number | null;
  /** Vrai si la durée est déduite (durée d'un chapitre partagée, nombre de pages) et non écrite telle quelle. */
  deduite: boolean;
  section: string | null;
  semaine: number | null;
  /** Numéro du groupe « jour » dans l'ordre du programme, ou null si aucun jour n'est indiqué. */
  groupe: number | null;
  jourSemaine: number | null;
  date: Jour | null;
  /** Explication du programme, et non travail à faire : proposée décochée dans l'aperçu. */
  presentation?: true;
};

/** Morceau de document Word, Excel ou PDF. Une ligne de titre commence par des « # ». */
export type Bloc = { type: "ligne"; texte: string } | { type: "tableau"; lignes: string[][] };

export type Organisation = "jour" | "semaine" | "chapitre" | "liste";

export type Programme = {
  titre: string | null;
  organisation: Organisation;
  taches: TacheLue[];
  avertissements: string[];
};

export const MAX_TACHES = 1000;
export const MAX_CARACTERES = 500_000;
export const MAX_TITRE = 500;
