"use server";
import { schemaDemandeOffre } from "@/domain/offre";
import { champs, finir } from "./ecriture";
import { moi } from "./supabase";
import type { Retour } from "./types";

export async function demanderOffre(_: Retour, f: FormData): Promise<Retour> {
  const r = schemaDemandeOffre.safeParse(champs(f));
  if (!r.success) return { erreur: r.error.issues[0].message };
  if (r.data.plan === "equipe" && !r.data.places) return { erreur: "Indique le nombre de personnes." };
  const { error } = await (await moi()).sb.rpc("demander_offre", { p_plan: r.data.plan, p_places: r.data.places, p_message: r.data.message });
  if (error?.message.includes("TROP_DE_REQUETES")) return { erreur: "Tu as fait plusieurs demandes. Réessaie dans une heure." };
  return finir({ data: null, error }, "Demande envoyée.");
}
export async function annulerDemande(): Promise<Retour> {
  return finir({ data: null, error: (await (await moi()).sb.rpc("annuler_demande_offre")).error });
}
