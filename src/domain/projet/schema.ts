import { z } from "zod";
import { estJour } from "../dates";

export const PRIORITES = { urgente: "Urgente", haute: "Haute", normale: "Normale", basse: "Basse" } as const;
export const STATUTS_TACHE = { a_faire: "À faire", en_cours: "En cours", en_revision: "En révision", terminee: "Terminée" } as const;
export const STATUTS_PROJET = { actif: "Actif", pause: "En pause", termine: "Terminé", archive: "Archivé" } as const;
export const ICONES_PROJET = ["📁", "💼", "🛒", "💻", "🎨", "📚", "🏠", "🎉", "🌱", "🚀", "🎬", "🤝"];
export type Priorite = keyof typeof PRIORITES;
export type StatutTache = keyof typeof STATUTS_TACHE;
export type StatutProjet = keyof typeof STATUTS_PROJET;
export const cles = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

export const texte = (max: number) => z.string().trim().max(max, `Ce texte est trop long (${max} caractères maximum).`);
export const requis = (max: number, vide: string) => texte(max).min(1, vide);
/** Un champ de formulaire laissé vide devient « rien ». */
export const vide = <T extends z.ZodType>(s: T) => z.preprocess((v) => (v === "" || v === undefined ? null : v), s.nullable());
export const jour = vide(z.string().refine(estJour, "Cette date n'est pas valide."));
const minutes = (min: number, message: string) => z.coerce.number(message).int(message).min(min, message).max(60000, "Cette durée est trop longue.");
const ordre = (o: { debut: string | null; echeance: string | null }) => !o.debut || !o.echeance || o.debut <= o.echeance;
const INVERSE = "La date de fin arrive avant le début.";

const dates = { debut: jour, echeance: jour };
const priorite = z.enum(cles(PRIORITES)).default("normale");

export const schemaProjet = z.object({
  nom: requis(120, "Donne un nom à ton projet."), description: texte(2000).default(""), categorie: texte(40).default(""),
  icone: z.enum(ICONES_PROJET as [string, ...string[]], "Choisis une icône."), priorite, statut: z.enum(cles(STATUTS_PROJET)).default("actif"), ...dates,
}).refine(ordre, INVERSE);

/** Champ absent : la base garde la personne actuelle, ou celle qui crée la tâche. */
const responsable = z.preprocess((v) => (v === "" ? null : v), z.uuid("Choisis une personne de l'équipe.").nullable()).optional();

export const schemaTacheRapide = z.object({ titre: requis(200, "Écris ce qu'il faut faire."), priorite, echeance: jour, responsable_id: responsable });

export const schemaTache = z.object({
  titre: requis(200, "Écris ce qu'il faut faire."), description: texte(5000).default(""), priorite, statut: z.enum(cles(STATUTS_TACHE)), ...dates,
  milestone_id: vide(z.uuid("Ce jalon n'existe plus.")), minutes_estimees: vide(minutes(1, "Compte au moins 1 minute.")), minutes_passees: minutes(0, "Indique un temps en minutes.").default(0), responsable_id: responsable,
}).refine(ordre, INVERSE);

export const schemaSousTache = z.object({ titre: requis(200, "Écris la sous-tâche.") });
export const schemaJalon = z.object({ titre: requis(120, "Donne un nom au jalon."), date: jour });
