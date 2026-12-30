/** Saisies gardées dans l'onglet, pour survivre à un rechargement. Rien n'est envoyé au serveur. */
export const BROUILLON = { objectif: "objectif-en-cours", import: "import-en-cours" } as const;
type Cle = (typeof BROUILLON)[keyof typeof BROUILLON];

/** `qui` : identifiant du compte. Sur un téléphone partagé, un compte ne voit jamais le brouillon d'un autre. */
export function lireBrouillon<T>(qui: string, cle: Cle): T | null {
  try {
    const b = JSON.parse(sessionStorage.getItem(cle) ?? "null");
    if (b && b.qui !== qui) sessionStorage.removeItem(cle);
    return b?.qui === qui ? b.valeur : null;
  } catch { return null; }
}
export function garderBrouillon(qui: string, cle: Cle, valeur: unknown) {
  try { sessionStorage.setItem(cle, JSON.stringify({ qui, valeur })); } catch {} // stockage plein ou bloqué
}
export function effacerBrouillons() {
  try { Object.values(BROUILLON).forEach((c) => sessionStorage.removeItem(c)); } catch {}
}
