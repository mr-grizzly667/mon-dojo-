import { z } from "zod";
import { requis } from "../projet/schema";

export const ROLES = { proprietaire: "Propriétaire", administrateur: "Administrateur", membre: "Membre", lecteur: "Lecteur" } as const;
export type Role = keyof typeof ROLES;
export const AIDE_ROLES: Record<Role, string> = {
  proprietaire: "Gère tout, y compris la suppression de l'équipe.", administrateur: "Invite et gère les membres et les lecteurs.",
  membre: "Crée et modifie les projets et les tâches.", lecteur: "Voit tout, sans rien modifier.",
};
/** Les rôles qu'une personne peut donner. La base applique la même règle. */
export const rolesADonner = (moi: Role): Role[] => (moi === "proprietaire" ? ["proprietaire", "administrateur", "membre", "lecteur"] : moi === "administrateur" ? ["membre", "lecteur"] : []);
export const peutGerer = (moi: Role, autre: Role) => rolesADonner(moi).includes(autre);

export const schemaEquipe = z.object({ nom: requis(60, "Donne un nom à l'équipe.") });
export const schemaCommentaire = z.object({ texte: requis(2000, "Écris ton commentaire.") });

/** Retrouve le code dans un lien collé, ou dans le code seul. */
export function lireCodeEquipe(s: string): string | null {
  const brut = s.trim().replace(/[?#].*$/, "").split("/").at(-1)!.replace(/[\s-]/g, "").toUpperCase();
  return /^[0-9A-F]{20}$/.test(brut) ? brut : null;
}
