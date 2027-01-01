"use server";
import { z } from "zod";
import { calculerReussite, estDemain, type Reussite } from "@/domain/progression/reussite";
import { presenter } from "@/domain/motivation/titre";
import { historique, lu, missionsDuJour, objectif, suivis } from "./lecture";
import { proposerDuree, type Ajustement } from "@/domain/motivation/ressenti";
import { clePublique } from "./push";
import { moi } from "./supabase";

export type Suite = Reussite & {
  objectif: string; prochaine: { id: string; titre: string; date: string; minutes: number; demain: boolean } | null;
  /** La clé pour proposer un rappel, ou null s'il y en a déjà un ou si c'est impossible. */
  rappel: string | null;
  /** Une durée mieux réglée pour la prochaine mission de cet objectif, si la personne a dit « facile » ou « difficile ». */
  ajustement: Ajustement | null;
};

/** Ce qu'il faut pour fêter une mission terminée. Null si elle n'existe pas ou n'est pas terminée. */
export async function voirReussite(id: string, note: number | null = null): Promise<Suite | null> {
  if (!z.uuid().safeParse(id).success || !z.number().int().min(1).max(5).nullable().safeParse(note).success) return null;
  const { sb, jour } = await moi();
  const m = lu<{ goal_id: string; statut: string } | null>(await sb.from("missions").select("goal_id,statut").eq("id", id).maybeSingle());
  if (m?.statut !== "faite") return null;
  const [o, h, j, r, tous] = await Promise.all([objectif(m.goal_id), historique(m.goal_id), missionsDuJour(), sb.from("goal_reminders").select("goal_id").limit(1), suivis()]);
  if (!o) return null;
  const p = j.prochaine;
  return {
    ...calculerReussite({ ...o, ...h, acquis: o.ceintures.at(-1)?.niveau ?? 0, mission: id, jour, autres: tous.filter((x) => x.id !== m.goal_id) }), objectif: o.id,
    prochaine: p && { id: p.id, titre: presenter(p.titre).titre, date: p.date, minutes: p.minutes, demain: estDemain(p.date, jour) },
    ajustement: o.statut === "actif" ? proposerDuree(note, o.missions, jour) : null,
    rappel: lu<unknown[]>(r).length || o.statut !== "actif" ? null : clePublique(),
  };
}
