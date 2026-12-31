import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { moi } from "./supabase";
import type { Retour } from "./types";

export const uuid = z.uuid();
export const ABSENT = "Cet élément n'existe plus, ou tu n'as pas le droit de le modifier.";
export type Reponse = { data: unknown; error: { message: string; code?: string } | null };

/** La base ignore en silence une écriture interdite : zéro ligne touchée est donc une erreur. */
export function bilan({ data, error }: Reponse): string | undefined {
  if (error?.message.includes("LIMITE_ATTEINTE")) return "Tu as atteint la limite. Supprime d'abord un ancien élément.";
  if (error?.message.includes("OFFRE_PROJETS")) return "Cet espace a déjà tous les projets actifs que son offre permet. Mets un projet en pause, ou regarde « Mon offre » dans Plus.";
  if (error?.message.includes("RESPONSABLE_HORS_ESPACE")) return "Cette personne ne fait plus partie de l'équipe. Choisis quelqu'un d'autre.";
  if (error?.code === "42501" || error?.code === "23503") return ABSENT;
  if (error) return "Ce n'est pas enregistré. Vérifie ta connexion et réessaie.";
  return Array.isArray(data) && !data.length ? ABSENT : undefined;
}
export function finir(r: Reponse, ok = "Enregistré."): Retour {
  const erreur = bilan(r);
  if (erreur) return { erreur };
  revalidatePath("/", "layout");
  return { ok };
}
export const champs = (f: FormData) => Object.fromEntries([...f].filter(([c]) => !c.startsWith("$")));

/** L'espace vient de l'élément parent quand il existe. */
export async function parent(table: "projects" | "tasks", id: string) {
  if (!uuid.safeParse(id).success) return null;
  const { data } = await (await moi()).sb.from(table).select("id,workspace_id").eq("id", id).maybeSingle();
  return data as { id: string; workspace_id: string } | null;
}

export const ESPACE_MUET = "Ton espace n'a pas répondu. Réessaie dans un instant.";
/** L'endroit choisi dans la page. La base refuse un espace où la personne n'a pas le droit d'écrire. */
export const espaceChoisi = async (f: FormData) => uuid.safeParse(f.get("espace")).data ?? (await espacePersonnel());
async function espacePersonnel() {
  const { sb, profil } = await moi();
  const { data } = await sb.from("workspaces").select("id").eq("personnel_de", profil.id).maybeSingle();
  return (data as { id: string } | null)?.id ?? null;
}
