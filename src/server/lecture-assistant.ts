import "server-only";
import { cache } from "react";
import { HORIZON } from "@/domain/assistant/contexte";
import type { Donnees, EvenementVu, JalonVu, MissionVue, TacheVue } from "@/domain/assistant/donnees";
import type { Proposition } from "@/domain/assistant/propositions";
import { ajouterJours } from "@/domain/dates";
import type { JourActif } from "@/domain/productivite/cibles";
import { iaBranchee } from "./ia";
import { lu, objectifs, projets } from "./lecture";
import { espaces } from "./lecture-equipes";
import { moi } from "./supabase";

/** Tout passe par les droits de la personne : l'assistant ne voit rien de plus qu'elle. */
export const donneesAssistant = cache(async (): Promise<Donnees> => {
  const { sb, profil, jour } = await moi(), loin = ajouterJours(jour, HORIZON);
  const [p, o, e, taches, finies, jalons, missions, evenements, activite] = await Promise.all([
    projets(), objectifs(), espaces(),
    sb.from("tasks").select("id,project_id,milestone_id,titre,priorite,statut,debut,echeance,minutes_estimees,responsable_id").neq("statut", "terminee").order("echeance").order("cree_le"),
    sb.from("tasks").select("project_id,terminee_le").eq("statut", "terminee").gte("terminee_le", ajouterJours(jour, -14)),
    sb.from("milestones").select("id,project_id,titre,date").is("atteint_le", null).order("date"),
    sb.from("missions").select("id,goal_id,titre,date,minutes").eq("statut", "a_faire").lte("date", loin).order("date").order("position"),
    sb.from("events").select("id,titre,date,debut,fin").gte("date", jour).lte("date", loin).order("date").order("debut"),
    sb.rpc("activite_par_jour", { p_de: ajouterJours(jour, -60), p_a: jour }),
  ]);
  const lieux = new Map(e.map((x) => [x.id, x])), actifs = p.filter((x) => x.statut === "actif"), ici = new Set(actifs.map((x) => x.id)), buts = o.filter((x) => x.statut === "actif"), vise = new Set(buts.map((x) => x.id));
  const vus = actifs.map((x) => {
    const l = lieux.get(x.workspace_id);
    return { id: x.id, nom: x.nom, echeance: x.echeance, total: x.resume?.total ?? 0, terminees: x.resume?.terminees ?? 0, equipe: l && !l.personnel ? l.nom : null, modifiable: !!l && l.role !== "lecteur" };
  });
  const modifiable = new Map(vus.map((x) => [x.id, x.modifiable]));
  return {
    jour, projets: vus,
    taches: lu<(Omit<TacheVue, "aMoi" | "modifiable"> & { responsable_id: string | null })[]>(taches).filter((t) => ici.has(t.project_id)).map(({ responsable_id, ...t }) => ({ ...t, aMoi: responsable_id === profil.id, modifiable: !!modifiable.get(t.project_id) })),
    finies: lu<Donnees["finies"]>(finies), jalons: lu<JalonVu[]>(jalons).filter((j) => ici.has(j.project_id)),
    missions: lu<MissionVue[]>(missions).filter((m) => vise.has(m.goal_id)), evenements: lu<EvenementVu[]>(evenements),
    objectifs: buts.map(({ id, nom, date_cible }) => ({ id, nom, date_cible })), activite: lu<JourActif[]>(activite),
  };
});

export type EtatIA = { accord: boolean; quota: number; reste: number; ouvert: boolean };
export async function etatIA() {
  const { sb } = await moi();
  return { ...lu<EtatIA>(await sb.rpc("etat_ia")), branchee: iaBranchee() };
}

export type Echange = { id: number; auteur: "moi" | "sensei"; texte: string; propositions: Proposition[]; etat: "attente" | "appliquee" | "ignoree" | null; choix: number[] | null };
export type Conversation = { id: string; titre: string; modifie_le: string };
export async function conversations() {
  const { sb } = await moi();
  return lu<Conversation[]>(await sb.from("ai_conversations").select("id,titre,modifie_le").order("modifie_le", { ascending: false }).limit(20));
}
export async function echanges(conversation: string) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(conversation)) return [];
  const { sb } = await moi();
  // Les plus récents, remis dans l'ordre de lecture.
  return lu<Echange[]>(await sb.from("ai_messages").select("id,auteur,texte,propositions,etat,choix").eq("conversation_id", conversation).order("id", { ascending: false }).limit(60)).reverse();
}
