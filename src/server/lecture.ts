import "server-only";
import type { Horaire } from "@/domain/planification/horaire";
import { moi } from "./supabase";
import type { Etape, Mission, Modele, Objectif } from "./types";

export const COL_OBJECTIF = "id,nom,icone,couleur,resultat,date_cible,suivi,unite,quantite_seance,statut,termine_le";
export const COL_MISSION = "id,goal_id,step_id,date,position,titre,minutes,quantite,statut,faite_date,origine";

/** Une lecture en échec doit s'afficher comme une erreur, jamais comme une liste vide. */
export function lu<T>(r: { data: unknown; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export async function objectifs() {
  const { sb } = await moi();
  return lu<Objectif[]>(await sb.from("goals").select(COL_OBJECTIF).order("cree_le"));
}

export async function modeles() {
  const { sb } = await moi();
  return lu<Modele[]>(await sb.from("templates").select("*").order("ordre"));
}

export async function missionsDuJour() {
  const { sb, jour } = await moi();
  const tous = await objectifs();
  const actifs = tous.filter((o) => o.statut === "actif");
  const ids = actifs.map((o) => o.id);
  if (!ids.length) return { tous, actifs, retard: [], aFaire: [], faites: [], prochaine: null, raison: null };
  const [ouvertes, faites, suivantes, raisons] = await Promise.all([
    sb.from("missions").select(COL_MISSION).in("goal_id", ids).eq("statut", "a_faire").lte("date", jour).order("date").order("position"),
    sb.from("missions").select(COL_MISSION).in("goal_id", ids).eq("statut", "faite").eq("faite_date", jour).order("position"),
    sb.from("missions").select(COL_MISSION).in("goal_id", ids).eq("statut", "a_faire").gt("date", jour).order("date").order("position").limit(1),
    sb.from("goal_private").select("raison").eq("goal_id", ids[0]),
  ]);
  const o = lu<Mission[]>(ouvertes);
  return {
    tous, actifs, faites: lu<Mission[]>(faites),
    retard: o.filter((m) => m.date < jour), aFaire: o.filter((m) => m.date === jour),
    prochaine: lu<Mission[]>(suivantes)[0] ?? null, raison: lu<{ raison: string }[]>(raisons)[0]?.raison ?? null,
  };
}

/** Objectif complet, ou null s'il n'existe pas (ou appartient à quelqu'un d'autre). */
export async function objectif(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb } = await moi();
  const [o, prive, horaire, etapes, missions, seances, programme] = await Promise.all([
    sb.from("goals").select(COL_OBJECTIF).eq("id", id).maybeSingle(),
    sb.from("goal_private").select("raison").eq("goal_id", id).maybeSingle(),
    sb.from("goal_schedule").select("jour,minutes").eq("goal_id", id).order("jour"),
    sb.from("steps").select("id,position,titre,critere,taches,validee_le").eq("goal_id", id).order("position"),
    sb.from("missions").select(COL_MISSION).eq("goal_id", id).order("position"),
    sb.from("sessions").select("minutes,quantite").eq("goal_id", id),
    sb.from("imports").select("id,nom_fichier").eq("goal_id", id).maybeSingle(),
  ]);
  const base = lu<Objectif | null>(o);
  if (!base) return null;
  return {
    ...base, raison: lu<{ raison: string } | null>(prive)?.raison ?? "", horaire: lu<Horaire>(horaire),
    etapes: lu<Etape[]>(etapes), missions: lu<Mission[]>(missions),
    seances: lu<{ minutes: number; quantite: number | null }[]>(seances),
    programme: lu<{ id: string; nom_fichier: string | null } | null>(programme),
  };
}
