import { z } from "zod";
import { ecartJours, type Jour } from "./dates";

export type CodeOffre = "gratuit" | "premium" | "equipe";
export type Offre = {
  code: CodeOffre; rang: number; nom: string; prix: number; par_membre: boolean; projets_max: number; equipes_max: number; membres_max: number; ia_mois: number; stats_longues: boolean; suivi_equipe: boolean;
};

export const fcfa = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n).replace(/\s/g, "\u00a0")}\u00a0FCFA`;
export const direPrix = (o: Offre) => (o.prix ? `${fcfa(o.prix)} par ${o.par_membre ? "personne et par mois" : "mois"}` : fcfa(0));
/** Prix du mois pour ce nombre de places. */
export const total = (o: Offre, places: number | null) => o.prix * (o.par_membre ? places ?? 1 : 1);

const n = (x: number, un: string, des: string) => `${x} ${x > 1 ? des : un}`;
/** Ce que l'offre permet, en phrases courtes. Tout vient des réglages : rien n'est écrit en dur. */
export const avantages = (o: Offre): string[] => [
  `${n(o.projets_max, "projet actif", "projets actifs")} par espace`,
  !o.equipes_max ? "Rejoindre des équipes" : `${n(o.equipes_max, "équipe à créer", "équipes à créer")}, ${n(o.membres_max, "personne", "personnes")} au plus dans chacune`,
  o.ia_mois ? `${n(o.ia_mois, "demande", "demandes")} à l'IA par mois${o.par_membre ? " pour chaque membre" : ""}` : "Conseils du site, sans IA",
  `Statistiques sur ${o.stats_longues ? "12 mois" : "8 semaines"}`,
  ...(o.suivi_equipe ? ["Suivi du travail de chaque membre"] : []),
];

/** Texte de fin, avec une alerte la dernière semaine. */
export function direFin(fin: Jour | null, jour: Jour): { reste: number; bientot: boolean } | null {
  if (!fin) return null;
  const reste = Math.max(0, ecartJours(jour, fin));
  return { reste, bientot: reste <= 7 };
}

/** Un champ vide n'est pas un zéro : sinon un prix effacé par erreur deviendrait gratuit. */
const rempli = (v: unknown) => (typeof v === "string" && !v.trim() ? undefined : v);
const entier = (min: number, max: number, quoi: string) => z.preprocess(rempli, z.coerce.number({ error: `${quoi} : écris un nombre.` }).int(`${quoi} : écris un nombre entier.`).min(min, `${quoi} : ${min} au minimum.`).max(max, `${quoi} : ${max} au maximum.`));
const PAYANTES = ["premium", "equipe"] as const;
const places = z.preprocess((v) => (v === "" || v === undefined ? null : v), entier(2, 250, "Nombre de personnes").nullable());
export const schemaDemandeOffre = z.object({ plan: z.enum(PAYANTES, "Choisis une offre."), places, message: z.string().trim().max(500, "500 caractères au maximum.").default("") });
export const schemaDonner = z.object({ plan: z.enum(["gratuit", ...PAYANTES], "Choisis une offre."), places, fin: z.preprocess((v) => v || null, z.iso.date("Cette date n'est pas valide.").nullable()) });
export const schemaOffre = z.object({
  nom: z.string().trim().min(1, "Donne un nom à l'offre.").max(30, "30 caractères au maximum."), prix: entier(0, 10_000_000, "Prix"), projets: entier(1, 200, "Projets actifs"), equipes: entier(0, 20, "Équipes"),
  membres: entier(1, 50, "Personnes par équipe"), ia: entier(0, 10_000, "Demandes à l'IA"), stats: z.literal("oui").optional().transform(Boolean), suivi: z.literal("oui").optional().transform(Boolean),
});
export const schemaReglages = z.object({ actif: z.literal("oui").optional().transform(Boolean), plafond: z.preprocess(rempli, z.coerce.number("Écris le plafond en dollars.").min(0, "Le plafond ne peut pas être négatif.").max(1000, "Plafond : 1000 dollars au maximum.")), consignes: z.string().trim().max(600, "600 caractères au maximum.") });
