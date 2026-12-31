import "server-only";
import { cache } from "react";
import type { CodeOffre, Offre } from "@/domain/offre";
import { lu } from "./lecture";
import { creerClient, moi } from "./supabase";

/** Les offres, telles que réglées dans l'administration. Lisibles par tout le monde. */
export const offres = cache(async () => lu<Offre[]>(await (await creerClient()).from("plans").select("*").order("rang")));

export type MonOffre = {
  offre: Offre; perso: CodeOffre; fin: string | null; places: number | null; places_prises: number | null; projets: number; equipes: number; equipes_max: number; membres_max: number; ia: number;
  demande: { plan: CodeOffre; places: number | null; cree_le: string } | null; consignes: string;
};
export const monOffre = cache(async () => lu<MonOffre>(await (await moi()).sb.rpc("mon_offre")));

export type DroitsEquipe = { offre: string; membres_max: number; suivi: boolean; place: boolean };
export async function droitsEquipe(id: string) { return lu<DroitsEquipe>(await (await moi()).sb.rpc("droits_equipe", { p_espace: id })); }

/** Un compte ordinaire reçoit « non » : rien ne lui montre que l'administration existe. */
export const accesAdmin = cache(async () => lu<"oui" | "code" | "non">(await (await moi()).sb.rpc("acces_admin")));
