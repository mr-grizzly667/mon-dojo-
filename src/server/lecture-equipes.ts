import "server-only";
import { cache } from "react";
import type { Avis } from "@/domain/equipe/avis";
import type { Role } from "@/domain/equipe/schema";
import { lundi } from "@/domain/progression/evolution";
import { lu, projets } from "./lecture";
import { moi } from "./supabase";

export type Membre = { id: string; prenom: string; role: Role };
export type Espace = { id: string; nom: string; personnel: boolean; role: Role; membres: Membre[] };

/** Mon espace personnel d'abord, puis mes équipes. */
export const espaces = cache(async () => lu<Espace[]>(await (await moi()).sb.rpc("mes_equipes")));
export const equipes = async () => (await espaces()).filter((e) => !e.personnel);

/** Prénoms des personnes de mes équipes. Quelqu'un qui est parti n'y figure plus. */
export async function prenoms(): Promise<Record<string, string>> {
  const { profil } = await moi();
  return { ...Object.fromEntries((await espaces()).flatMap((e) => e.membres.map((m) => [m.id, m.prenom]))), [profil.id]: "Toi" };
}

/** Les endroits où je peux créer ou déplacer quelque chose, prêts pour une liste de choix. */
export async function endroits(): Promise<Record<string, string>> {
  return Object.fromEntries((await espaces()).filter((e) => e.role !== "lecteur").map((e) => [e.id, e.personnel ? "Toi seulement" : `L'équipe ${e.nom}`]));
}

export type Suivi = { membre: string | null; ouvertes: number; en_retard: number; terminees: number };
export type InvitationEquipe = { id: string; code: string; role: Role; cree_par: string; expire_le: string };
export async function equipe(id: string) {
  const e = (await equipes()).find((x) => x.id === id);
  if (!e) return null;
  const { sb, jour } = await moi();
  const [suivi, invitations, p] = await Promise.all([
    sb.rpc("suivi_equipe", { p_espace: id, p_jour: jour, p_lundi: lundi(jour) }),
    sb.from("workspace_invites").select("id,code,role,cree_par,expire_le").eq("workspace_id", id).gt("expire_le", new Date().toISOString()).order("cree_le"),
    projets(),
  ]);
  return { ...e, suivi: new Map(lu<Suivi[]>(suivi).map((s) => [s.membre, s])), invitations: lu<InvitationEquipe[]>(invitations), projets: p.filter((x) => x.workspace_id === id) };
}

export type Apercu = { equipe: string; role: Role; par: string; deja: string | null };
export async function apercuEquipe(code: string): Promise<Apercu | "trop" | null> {
  const { data, error } = await (await moi()).sb.rpc("apercu_equipe", { p_code: code });
  return error ? (error.message.includes("TROP_DE_REQUETES") ? "trop" : lu({ data, error })) : (data as Apercu | null);
}

export type Commentaire = { id: string; auteur_id: string | null; texte: string; cree_le: string };
export async function commentaires(tache: string) {
  return lu<Commentaire[]>(await (await moi()).sb.from("task_comments").select("id,auteur_id,texte,cree_le").eq("task_id", tache).order("cree_le"));
}

export type AvisRecu = Avis & { id: number; lu_le: string | null; cree_le: string };
export async function notifications() {
  const { sb } = await moi();
  // Ajoute d'abord les échéances et les rappels du moment.
  lu(await sb.rpc("avis_non_lus"));
  const [l, liste, noms] = await Promise.all([
    sb.from("notifications").select("id,type,titre,donnees,acteur_id,workspace_id,project_id,task_id,event_id,lu_le,cree_le").order("id", { ascending: false }).limit(100), espaces(), prenoms(),
  ]);
  const equipe = new Map(liste.map((e) => [e.id, e.personnel ? null : e.nom]));
  return lu<(Omit<AvisRecu, "acteur" | "equipe"> & { acteur_id: string | null })[]>(l).map(({ acteur_id, ...a }): AvisRecu => ({ ...a, acteur: acteur_id ? noms[acteur_id] ?? null : null, equipe: (a.workspace_id && equipe.get(a.workspace_id)) || null }));
}
export async function nombreAvis() { return lu<number>(await (await moi()).sb.rpc("avis_non_lus")); }
/** Reste-t-il une notification non lue sur cette tâche ou cet événement ? */
export async function avisSur(champ: "task_id" | "event_id", id: string) {
  return lu<unknown[]>(await (await moi()).sb.from("notifications").select("id").eq(champ, id).is("lu_le", null).limit(1)).length > 0;
}
