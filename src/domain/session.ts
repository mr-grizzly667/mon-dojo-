const DUREE = 30 * 60; // secondes

/** Vrai si la session vient d'un lien reçu par e-mail il y a moins de 30 minutes, et non d'un mot de passe. */
export function lienRecent(amr: unknown, maintenant: number): boolean {
  if (!Array.isArray(amr)) return false;
  return amr.some((a) => ["otp", "recovery", "magiclink"].includes(a?.method) && typeof a.timestamp === "number" && maintenant / 1000 - a.timestamp < DUREE);
}
