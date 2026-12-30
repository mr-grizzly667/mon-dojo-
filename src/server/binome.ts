"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Jour } from "@/domain/dates";
import { ENCOURAGEMENTS } from "@/domain/motivation/encouragements";
import { decaler } from "@/domain/planification/decaler";
import type { Horaire } from "@/domain/planification/horaire";
import { objectifs } from "./lecture";
import { moi } from "./supabase";
import type { Retour } from "./types";

const RATE = "Ce n'est pas enregistré. Vérifie ta connexion et réessaie.";
const ERREURS: Record<string, string> = {
  CODE: "Ce code ne marche pas ou il a expiré. Demande une nouvelle invitation.",
  SOI: "C'est ton propre code ! Envoie-le à la personne de ton choix.",
  DEJA_MOI: "Tu as déjà un binôme. Quitte-le d'abord pour en rejoindre un autre.",
  DEJA_LUI: "Cette personne a déjà un binôme.",
  TROP_DE_REQUETES: "Tu as fait beaucoup de demandes en peu de temps. Réessaie dans une heure.",
  INTROUVABLE: "Cet élément n'existe plus. Recharge la page.",
};
const traduire = (m: string) => ERREURS[Object.keys(ERREURS).find((k) => m.includes(k)) ?? ""] ?? RATE;

async function appeler(nom: string, p: object = {}): Promise<Retour> {
  const { sb } = await moi();
  const { data, error } = await sb.rpc(nom, p);
  if (error) return { erreur: traduire(error.message) };
  if (data?.erreur) return { erreur: traduire(data.erreur) };
  revalidatePath("/", "layout");
  return {};
}

export const inviter = async () => appeler("creer_invitation");
export const annulerInvitation = async () => appeler("annuler_invitation");
export const quitter = async (bloquer: boolean) => appeler("quitter_binome", { p_bloquer: bloquer === true });

export async function accepter(code: string): Promise<Retour> {
  if (typeof code !== "string" || code.replace(/[^0-9a-f]/gi, "").length !== 10 || code.length > 40) return { erreur: ERREURS.CODE };
  return appeler("accepter_invitation", { p_code: code });
}

export async function partager(goal: string, partage: boolean, programme: boolean): Promise<Retour> {
  if (!z.uuid().safeParse(goal).success) return { erreur: RATE };
  return appeler("partager_objectif", { p_goal: goal, p_partage: partage === true, p_programme: programme === true });
}

export async function encourager(n: number): Promise<Retour> {
  const texte = ENCOURAGEMENTS[n];
  return texte ? appeler("envoyer_message", { p_type: "encouragement", p_texte: texte }) : { erreur: RATE };
}

export async function ecrire(texte: string): Promise<Retour> {
  const r = z.string().trim().min(1, "Écris ton message.").max(200, "Ton message est trop long (200 caractères maximum).").safeParse(texte);
  return r.success ? appeler("envoyer_message", { p_type: "message", p_texte: r.data }) : { erreur: r.error.issues[0].message };
}

export async function marquerLu() {
  const { sb } = await moi();
  await sb.rpc("marquer_lu");
}

export async function signaler(motif: string, bloquer: boolean): Promise<Retour> {
  const r = z.string().trim().min(1, "Explique en quelques mots ce qui s'est passé.").max(500, "Ton message est trop long (500 caractères maximum).").safeParse(motif);
  if (!r.success) return { erreur: r.error.issues[0].message };
  const s = await appeler("signaler_binome", { p_motif: r.data });
  if (s.erreur) return s;
  const b = bloquer ? await quitter(true) : {};
  return b.erreur ? { erreur: `Ton signalement est envoyé, mais le blocage a échoué. ${b.erreur}` } : { ok: "Ton signalement est envoyé." };
}

export async function debloquer(id: string): Promise<Retour> {
  if (!z.uuid().safeParse(id).success) return { erreur: RATE };
  const { sb } = await moi();
  const { error } = await sb.from("blocks").delete().eq("bloque_id", id);
  if (error) return { erreur: RATE };
  revalidatePath("/binome");
  return {};
}

type Programme = {
  horaire: Horaire; date_cible: Jour | null; etapes: { id: string; titre: string; critere: string; taches: string[] }[];
  missions: { step_id: string | null; minutes: number }[] | null;
};

/** Copie le programme partagé : mêmes étapes, mêmes missions, dates recalculées à partir d'aujourd'hui. */
export async function copierProgramme(goal: string, raison: string): Promise<Retour> {
  const r = z.string().trim().min(1, "Écris pourquoi c'est important pour toi.").max(500, "Ce texte est trop long (500 caractères maximum).").safeParse(raison);
  if (!r.success) return { erreur: r.error.issues[0].message };
  if (!z.uuid().safeParse(goal).success) return { erreur: RATE };
  const { sb, jour } = await moi();
  const { data, error } = await sb.rpc("programme_partage", { p_goal: goal });
  if (error) return { erreur: traduire(error.message) };
  if (!data) return { erreur: "Ce programme n'est plus partagé." };
  const p = data as Programme;
  if (!p.missions?.length) return { erreur: "Ce programme ne contient aucune mission à copier." };
  const rangs = new Map(p.etapes.map((e, i) => [e.id, i]));
  const dates = new Map(decaler(p.missions.map((m, i) => ({ id: String(i), date: jour, minutes: m.minutes })), p.horaire, jour, {}, "prevus").map((c) => [c.id, c.date]));
  const missions = p.missions.map(({ step_id, ...m }, i) => ({ ...m, etape: step_id ? rangs.get(step_id) ?? null : null, date: dates.get(String(i)) ?? jour, position: i + 1 }));
  const fin = missions.at(-1)!.date;
  const pause = (await objectifs()).filter((o) => o.statut === "actif").length >= 3;
  const { data: id, error: e } = await sb.rpc("creer_objectif", { p: {
    ...p, etapes: p.etapes.map(({ titre, critere, taches }) => ({ titre, critere, taches })), missions, raison: r.data, heures_estimees: null,
    // Une date trop proche serait impossible à tenir : l'objectif copié est alors sans date.
    date_cible: p.date_cible && p.date_cible >= fin ? p.date_cible : null, statut: pause ? "pause" : "actif",
  } });
  if (e) return { erreur: traduire(e.message) };
  revalidatePath("/", "layout");
  redirect(`/objectifs/${id}`);
}
