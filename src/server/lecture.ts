import "server-only";
import { cache } from "react";
import { ajouterJours } from "@/domain/dates";
import { calculerBilan, semaineDuBilan } from "@/domain/progression/bilan";
import type { Horaire } from "@/domain/planification/horaire";
import { moi } from "./supabase";
import { lundi, type Pause } from "@/domain/progression/evolution";
import { calculerSemaine } from "@/domain/progression/semaine";
import type { Binome, Ceinture, Etape, Mission, Modele, Objectif } from "./types";

export const COL_OBJECTIF = "id,nom,icone,couleur,resultat,date_cible,suivi,unite,quantite_seance,statut,termine_le";
export const COL_MISSION = "id,goal_id,step_id,date,position,titre,minutes,quantite,statut,faite_date,origine";

/** Une lecture en échec doit s'afficher comme une erreur, jamais comme une liste vide. */
export function lu<T>(r: { data: unknown; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

/** Supabase renvoie 1 000 lignes au plus par lecture : un long programme se lit en plusieurs fois. */
async function toutes<T>(lire: (de: number, a: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const r: T[] = [];
  for (let de = 0; ; de += 1000) {
    const page = lu<T[]>(await lire(de, de + 999));
    r.push(...page);
    if (page.length < 1000) return r;
  }
}

/** Une seule lecture par requête : plusieurs parties de la page en ont besoin. */
export const objectifs = cache(async () => {
  const { sb } = await moi();
  return lu<Objectif[]>(await sb.from("goals").select(COL_OBJECTIF).order("cree_le"));
});

export async function modeles() {
  const { sb } = await moi();
  return lu<Modele[]>(await sb.from("templates").select("*").order("ordre"));
}

export async function missionsDuJour() {
  const { sb, jour } = await moi();
  const tous = await objectifs();
  const actifs = tous.filter((o) => o.statut === "actif");
  const ids = actifs.map((o) => o.id);
  if (!ids.length) return { tous, actifs, retard: [], aFaire: [], faites: [], prochaine: null, raison: null, etapes: [] };
  const [ouvertes, faites, suivantes, raisons, etapes] = await Promise.all([
    sb.from("missions").select(COL_MISSION).in("goal_id", ids).eq("statut", "a_faire").lte("date", jour).order("date").order("position"),
    sb.from("missions").select(COL_MISSION).in("goal_id", ids).eq("statut", "faite").eq("faite_date", jour).order("position"),
    sb.from("missions").select(COL_MISSION).in("goal_id", ids).eq("statut", "a_faire").gt("date", jour).order("date").order("position").limit(1),
    sb.from("goal_private").select("raison").eq("goal_id", ids[0]),
    sb.from("steps").select("id,goal_id,titre,critere").in("goal_id", ids).order("position"),
  ]);
  const o = lu<Mission[]>(ouvertes);
  return {
    tous, actifs, faites: lu<Mission[]>(faites),
    retard: o.filter((m) => m.date < jour), aFaire: o.filter((m) => m.date === jour),
    prochaine: lu<Mission[]>(suivantes)[0] ?? null, raison: lu<{ raison: string }[]>(raisons)[0]?.raison ?? null,
    etapes: lu<{ id: string; goal_id: string; titre: string; critere: string }[]>(etapes),
  };
}

/** Les missions prévues ou terminées cette semaine, pour les objectifs actifs. */
export async function semaine() {
  const { sb, jour } = await moi(), ids = (await objectifs()).filter((o) => o.statut === "actif").map((o) => o.id);
  if (!ids.length) return [];
  const de = lundi(jour), a = ajouterJours(de, 6);
  const [prevues, faites] = await Promise.all([
    sb.from("missions").select(COL_MISSION).in("goal_id", ids).eq("statut", "a_faire").gte("date", de).lte("date", a).order("date").order("position"),
    sb.from("missions").select(COL_MISSION).in("goal_id", ids).eq("statut", "faite").gte("faite_date", de).lte("faite_date", a).order("faite_date").order("position"),
  ]);
  return calculerSemaine([...lu<Mission[]>(faites), ...lu<Mission[]>(prevues)], jour);
}

type Seance = { date: string; minutes: number; quantite: number | null };

/** Objectif complet, ou null s'il n'existe pas (ou appartient à quelqu'un d'autre). */
export async function objectif(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb } = await moi();
  const [o, prive, horaire, etapes, missions, seances, programme, ceintures] = await Promise.all([
    sb.from("goals").select(COL_OBJECTIF).eq("id", id).maybeSingle(),
    sb.from("goal_private").select("raison").eq("goal_id", id).maybeSingle(),
    sb.from("goal_schedule").select("jour,minutes").eq("goal_id", id).order("jour"),
    sb.from("steps").select("id,position,titre,critere,taches,validee_le").eq("goal_id", id).order("position"),
    toutes<Mission>((de, a) => sb.from("missions").select(COL_MISSION).eq("goal_id", id).order("position").order("id").range(de, a)),
    toutes<Seance>((de, a) => sb.from("sessions").select("date,minutes,quantite").eq("goal_id", id).order("id").range(de, a)),
    sb.from("imports").select("id,nom_fichier").eq("goal_id", id).maybeSingle(),
    sb.from("belt_awards").select("niveau,obtenue_le,fetee").eq("goal_id", id).order("niveau"),
  ]);
  const base = lu<Objectif | null>(o);
  if (!base) return null;
  return {
    ...base, raison: lu<{ raison: string } | null>(prive)?.raison ?? "", horaire: lu<Horaire>(horaire),
    etapes: lu<Etape[]>(etapes), missions, seances, ceintures: lu<Ceinture[]>(ceintures),
    programme: lu<{ id: string; nom_fichier: string | null } | null>(programme),
  };
}

/** Ce qu'il faut en plus pour l'écran Évolution. */
export async function historique(id: string) {
  const { sb } = await moi();
  const [manques, pauses] = await Promise.all([
    toutes<{ date: string }>((de, a) => sb.from("missed_days").select("date").eq("goal_id", id).order("date").range(de, a)),
    sb.from("goal_pauses").select("debut,fin").eq("goal_id", id).order("debut"),
  ]);
  return { manques: manques.map((m) => m.date), pauses: lu<Pause[]>(pauses) };
}

/** Le bilan de la semaine et la réponse déjà donnée. */
export async function bilanSemaine() {
  const { sb, jour } = await moi(), semaine = semaineDuBilan(jour);
  const [seances, note] = await Promise.all([
    toutes<{ goal_id: string; date: string; minutes: number }>((de, a) => sb.from("sessions").select("goal_id,date,minutes").gte("date", ajouterJours(semaine, -7)).lt("date", ajouterJours(semaine, 7)).order("id").range(de, a)),
    sb.from("weekly_reviews").select("ressenti,note").eq("semaine", semaine).maybeSingle(),
  ]);
  return { semaine, bilan: calculerBilan(seances, semaine), note: lu<{ ressenti: "facile" | "juste" | "dur"; note: string } | null>(note) };
}

/** Ce que ton binôme a choisi de partager, ou null si tu n'en as pas. */
export async function binome() {
  const { sb } = await moi();
  return lu<Binome | null>(await sb.rpc("vue_binome"));
}
export async function invitation() {
  const { sb } = await moi();
  return lu<{ code: string; expire_le: string } | null>(await sb.rpc("mon_invitation"));
}
export async function apercuInvitation(code: string) {
  const { sb } = await moi();
  const { data } = await sb.rpc("apercu_invitation", { p_code: code });
  return (data as string | null) ?? null;
}
export async function nonLus() {
  const { sb } = await moi();
  return lu<{ prenom: string; nombre: number; dernier: string } | null>(await sb.rpc("messages_non_lus"));
}
export async function blocages() {
  const { sb } = await moi();
  return lu<{ bloque_id: string; prenom: string }[]>(await sb.from("blocks").select("bloque_id,prenom").order("prenom"));
}

/** Plus haute ceinture obtenue pour chaque objectif, et celles qui restent à fêter. */
export async function ceintures() {
  const { sb } = await moi();
  const l = lu<(Ceinture & { goal_id: string })[]>(await sb.from("belt_awards").select("goal_id,niveau,obtenue_le,fetee").order("niveau"));
  return { niveau: new Map(l.map((c) => [c.goal_id, c.niveau])), aFeter: new Map(l.filter((c) => !c.fetee).map((c) => [c.goal_id, c.niveau])) };
}

export type LigneJournal = { id: number; action: "mot_de_passe_change" | "donnees_exportees" | "compte_supprime" | "signalement_envoye"; cree_le: string };
/** Dernières opérations sensibles de la personne. */
export async function journal() {
  const { sb, profil } = await moi();
  return lu<LigneJournal[]>(await sb.from("audit_logs").select("id,action,cree_le").eq("auteur_id", profil.id).order("cree_le", { ascending: false }).limit(10));
}
