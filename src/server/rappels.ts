"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ajouterJours, estJour, jourSemaine } from "@/domain/dates";
import { composerRappel } from "@/domain/motivation/rappel";
import { envoyer, type Appareil } from "./push";
import { lu } from "./lecture";
import { moi } from "./supabase";
import type { Retour } from "./types";

const RATE = "Ce n'est pas enregistré. Vérifie ta connexion et réessaie.";

export async function definirRappel(goal: string, heure: string | null): Promise<Retour> {
  if (!z.uuid().safeParse(goal).success || (heure !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(heure))) return { erreur: "Choisis une heure valable." };
  const { sb } = await moi();
  const { error } = await sb.rpc("definir_rappel", { p_goal: goal, p_heure: heure });
  if (error) return { erreur: RATE };
  revalidatePath("/rappels");
  return { ok: heure ? `Rappel à ${heure.replace(":", " h ")}.` : "Rappel retiré." };
}

const appareil = z.object({ endpoint: z.url().max(1000), keys: z.object({ p256dh: z.string().min(80).max(100), auth: z.string().min(16).max(40) }) });

export async function activerAppareil(donnees: unknown): Promise<Retour> {
  const r = appareil.safeParse(donnees);
  if (!r.success) return { erreur: "Ce navigateur ne permet pas les rappels. Essaie avec Chrome, Edge, Firefox ou Safari." };
  const { sb } = await moi();
  const { error } = await sb.rpc("enregistrer_appareil", { p_endpoint: r.data.endpoint, p_p256dh: r.data.keys.p256dh, p_auth: r.data.keys.auth });
  if (error) return { erreur: error.message.includes("check constraint") ? "Ce navigateur ne permet pas les rappels. Essaie avec Chrome, Edge, Firefox ou Safari." : RATE };
  revalidatePath("/rappels"); revalidatePath("/");
  return { ok: "Rappels activés sur cet appareil." };
}

export async function retirerAppareil(endpoint: string): Promise<Retour> {
  if (typeof endpoint !== "string" || endpoint.length > 1000) return { erreur: RATE };
  const { sb } = await moi();
  const { error } = await sb.rpc("retirer_appareil", { p_endpoint: endpoint });
  if (error) return { erreur: RATE };
  revalidatePath("/rappels"); revalidatePath("/");
  return { ok: "Rappels coupés sur cet appareil." };
}

/** Envoie tout de suite un rappel d'essai sur les appareils de la personne. */
export async function essayerRappel(): Promise<Retour> {
  const { sb, jour } = await moi();
  const { error } = await sb.rpc("limiter", { p_action: "essai_rappel", p_max: 10 });
  if (error) return { erreur: "Tu as fait plusieurs essais. Recommence dans une heure." };
  const l = lu<Appareil[]>(await sb.from("push_subscriptions").select("endpoint,p256dh,auth"));
  if (!l.length) return { erreur: "Active d'abord les rappels sur cet appareil." };
  const r = await Promise.all(l.map((a) => envoyer(a, composerRappel(jour, [{ objectif: "Essai", titre: "Ceci est un essai", minutes: 10 }]))));
  await Promise.all(r.map((x, i) => x === "perdu" && sb.rpc("retirer_appareil", { p_endpoint: l[i].endpoint })));
  return r.includes("ok") ? { ok: "Rappel d'essai envoyé. Il arrive dans quelques secondes." } : { erreur: "Le rappel n'est pas parti. Coupe les rappels, puis réactive-les." };
}

export async function noterBilan(semaine: string, ressenti: string, note: string): Promise<Retour> {
  const r = z.object({ semaine: z.string().refine((s) => estJour(s) && jourSemaine(s) === 1), ressenti: z.enum(["facile", "juste", "dur"], "Choisis une réponse."), note: z.string().max(500, "Ta note est trop longue (500 caractères maximum).") }).safeParse({ semaine, ressenti, note });
  if (!r.success) return { erreur: r.error.issues[0].message };
  const { sb, jour } = await moi();
  if (semaine > jour || semaine < ajouterJours(jour, -30)) return { erreur: RATE };
  const { error } = await sb.rpc("noter_bilan", { p_semaine: semaine, p_ressenti: ressenti, p_note: note });
  if (error) return { erreur: RATE };
  revalidatePath("/", "layout");
  return { ok: "Bilan enregistré." };
}
