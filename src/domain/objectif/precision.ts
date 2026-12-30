const simple = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-z0-9 ]/g, " ").trim();

const MOTS_VAGUES = new Set(("etre devenir avoir faire reussir progresser ameliorer changer meilleur meilleure mieux plus bien " +
  "bon bonne fort forte riche heureux heureuse sportif sportive tout toute ma mon mes la le les un une des en a au dans de du et vie " +
  "je veux voudrais aimerais me m sante forme argent").split(" "));

/** Vrai si l'objectif ne dit rien de concret, comme « être meilleur » ou « réussir ma vie ». */
export function estVague(texte: string) {
  const mots = simple(texte).split(/\s+/).filter(Boolean);
  return !mots.some((m) => /\d/.test(m)) && mots.every((m) => MOTS_VAGUES.has(m));
}

/** Vrai si le résultat attendu semble vérifiable : un chiffre ou une action observable. */
export function estMesurable(texte: string) {
  return /\d|\b(obten|recev|recu|admis|termin|fini|publi|livr|signe|lanc|vend|reussi[rs]? (l|le|mon|un)|sans |diplome|en ligne)/.test(simple(texte));
}

/** Modèle dont les mots-clés correspondent le mieux au texte, ou null. */
export function suggererModele<T extends { mots_cles: string[] }>(texte: string, modeles: T[]): T | null {
  const mots = new Set(simple(texte).split(/\s+/));
  let meilleur: T | null = null, score = 0;
  for (const m of modeles) {
    const s = m.mots_cles.filter((c) => mots.has(simple(c))).length;
    if (s > score) { score = s; meilleur = m; }
  }
  return meilleur;
}
