import { z } from "zod";
import { estJour } from "../dates";
import { cles, requis, texte, vide } from "../projet/schema";
import { enTemps, PERIODES, SOURCES } from "./cibles";

const jour = z.string("Choisis un jour.").refine(estJour, "Choisis un jour.");
const heure = vide(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, "Cette heure n'est pas valide."));
/** Accepte « 2,5 » comme « 2.5 ». */
const nombre = (message: string) => z.preprocess((v) => (typeof v === "string" ? (v.trim() === "" ? NaN : Number(v.replace(",", ".").replace(/\s/g, ""))) : v), z.number(message).positive(message).max(1_000_000, "Ce nombre est trop grand."));

/** Minutes avant l'événement. */
export const RAPPELS = { "": "Aucun rappel", "0": "À l'heure prévue", "10": "10 minutes avant", "30": "30 minutes avant", "60": "1 heure avant", "1440": "La veille" };

export const schemaEvenement = z.object({
  titre: requis(200, "Donne un titre à l'événement."), description: texte(2000).default(""), date: jour, debut: heure, fin: heure, task_id: vide(z.uuid("Cette tâche n'existe plus.")),
  rappel: vide(z.enum(cles(RAPPELS).filter(Boolean) as [string, ...string[]], "Choisis un rappel de la liste.").transform(Number)),
}).refine((e) => !e.debut === !e.fin, "Indique le début et la fin, ou aucune des deux.")
  .refine((e) => !e.debut || !e.fin || e.debut < e.fin, "La fin doit arriver après le début.");

const base = { nom: requis(120, "Donne un nom à ta cible."), periode: z.enum(cles(PERIODES)), unite: texte(30).default(""), cible: nombre("Indique un nombre plus grand que zéro.") };
/** Le temps se saisit en heures et se garde en minutes. */
const enMinutes = <T extends { cible: number; source: keyof typeof SOURCES }>(c: T) => (enTemps(c.source) ? { ...c, unite: "", cible: Math.max(1, Math.round(c.cible * 60)) } : c);
export const schemaCible = z.object({ ...base, source: z.enum(cles(SOURCES)) }).transform(enMinutes);
export const schemaSaisie = z.object({ date: jour, valeur: nombre("Indique un nombre plus grand que zéro.") });

export const schemaConcentration = z.object({
  id: z.uuid(), minutes: z.number("Indique un temps en minutes.").int("Indique un temps en minutes.").min(1, "Compte au moins 1 minute.").max(1440, "Une séance dure 24 heures au maximum."),
  sujet: texte(120).default(""), projet: z.uuid().nullable(), tache: z.uuid().nullable(),
});
