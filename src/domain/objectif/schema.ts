import { z } from "zod";
import { estJour } from "../dates";

export const COULEURS = { indigo: "#4a63c9", turquoise: "#12838f", vert: "#2c8a52", orange: "#c7600f", rouge: "#c93a4b", violet: "#8450bd" } as const;
export const ICONES = ["🎯", "🎓", "🗣️", "🏃", "🛠️", "📚", "💻", "💪", "🎵", "🎨", "💼", "🌱"];
export const SUIVIS = { tache: "Cocher mes missions", duree: "Compter mon temps", quantite: "Compter une quantité", projet: "Avancer un projet" } as const;

const texte = (max: number, vide: string, min = 1) =>
  z.string().trim().min(min, vide).max(max, `Ce texte est trop long (${max} caractères maximum).`);

export const jour = z.string().refine(estJour, "Cette date n'est pas valide.");

const etape = z.object({
  id: z.uuid().optional(),
  titre: texte(120, "Donne un titre à chaque étape."),
  critere: texte(300, "Indique comment tu sauras que chaque étape est réussie."),
  taches: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
});

const commun = z.object({
  nom: texte(120, "Donne un nom à ton objectif (3 lettres au moins).", 3),
  icone: z.enum(ICONES as [string, ...string[]]),
  couleur: z.enum(Object.keys(COULEURS) as [keyof typeof COULEURS, ...(keyof typeof COULEURS)[]]),
  raison: texte(500, "Écris pourquoi c'est important pour toi."),
  resultat: texte(300, "Écris le résultat que tu attends."),
  date_cible: jour.nullable(),
  jours: z.array(z.number().int().min(1).max(7)).min(1, "Choisis au moins un jour.").max(7)
    .refine((j) => new Set(j).size === j.length),
  minutes: z.number("Indique ton temps par jour.").int().min(5, "Compte au moins 5 minutes par jour.").max(600, "10 heures par jour au maximum."),
  etapes: z.array(etape).min(1, "Garde au moins une étape.").max(12, "12 étapes au maximum."),
});

export const schemaCreation = commun.extend({
  template_id: z.string().max(40).nullable(),
  heures_estimees: z.number().positive().max(10000).nullable(),
  suivi: z.enum(Object.keys(SUIVIS) as [keyof typeof SUIVIS, ...(keyof typeof SUIVIS)[]]),
  unite: z.string().trim().max(30).nullable(),
  quantite_seance: z.number().positive().max(100000).nullable(),
  premiere: z.object({ titre: texte(200, "Donne un titre à ta première mission."), minutes: z.number().int().min(1).max(60) }),
}).refine((o) => o.suivi !== "quantite" || (o.unite && o.quantite_seance), "Indique la quantité par séance et son unité.");

export const schemaImport = commun.extend({
  missions: z.array(z.object({
    etape: z.number().int().min(0).max(11).nullable(), date: jour,
    titre: texte(500, "Donne un titre à chaque mission."),
    minutes: z.number("Indique une durée pour chaque mission.").int().min(1, "Compte au moins 1 minute par mission.").max(600, "Une mission dure 10 heures au maximum. Divise-la."),
    estimee: z.boolean(), type: z.enum(["normale", "revision"]),
  })).min(1, "Garde au moins une mission.").max(3000, "Ce programme contient trop de missions. Importe-le en plusieurs objectifs."),
  source: z.object({
    type: z.enum(["texte", "csv", "txt", "pdf", "docx", "xlsx"]), nom_fichier: z.string().max(200).nullable(), contenu: z.string().min(1).max(500_000),
  }),
}).refine((o) => o.missions.every((m) => m.etape === null || m.etape < o.etapes.length));

export const schemaModification = commun;
export type Creation = z.infer<typeof schemaCreation>;
export type Importation = z.infer<typeof schemaImport>;
export type Modification = z.infer<typeof schemaModification>;
