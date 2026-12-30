"use server";
import { redirect } from "next/navigation";
import { estJour } from "@/domain/dates";
import type { TypeElement } from "@/domain/productivite/calendrier";
import { schemaCible, schemaConcentration, schemaEvenement, schemaSaisie } from "@/domain/productivite/schema";
import { ABSENT, champs, ESPACE_MUET, espacePersonnel, finir, parent, uuid } from "./ecriture";
import { moi } from "./supabase";
import type { Retour } from "./types";

const valide = (id: string) => uuid.safeParse(id).success;

// ───────────── Calendrier ─────────────
export async function creerEvenement(_: Retour, f: FormData): Promise<Retour> {
  const r = schemaEvenement.safeParse(champs(f));
  if (!r.success) return { erreur: r.error.issues[0].message };
  // Lié à une tâche, l'événement va dans l'espace de cette tâche.
  const t = r.data.task_id ? await parent("tasks", r.data.task_id) : null;
  if (r.data.task_id && !t) return { erreur: ABSENT };
  const espace = t?.workspace_id ?? (await espacePersonnel());
  if (!espace) return { erreur: ESPACE_MUET };
  const fin = finir(await (await moi()).sb.from("events").insert({ ...r.data, workspace_id: espace }).select("id"));
  if (fin.erreur) return fin;
  redirect(`/calendrier?vue=jour&jour=${r.data.date}`);
}

export async function modifierEvenement(id: string, _: Retour, f: FormData): Promise<Retour> {
  const r = schemaEvenement.safeParse(champs(f));
  if (!valide(id)) return { erreur: ABSENT };
  if (!r.success) return { erreur: r.error.issues[0].message };
  const fin = finir(await (await moi()).sb.from("events").update(r.data).eq("id", id).select("id"));
  if (fin.erreur) return fin;
  redirect(`/calendrier?vue=jour&jour=${r.data.date}`);
}

export async function supprimerEvenement(id: string): Promise<Retour> {
  if (!valide(id)) return { erreur: ABSENT };
  const r = await (await moi()).sb.from("events").delete().eq("id", id).select("date"), fin = finir(r);
  if (fin.erreur) return fin;
  redirect(`/calendrier?vue=jour&jour=${(r.data as { date: string }[])[0].date}`);
}

/** Change le jour d'un élément du calendrier. Une mission terminée ou un jalon ne bougent pas ici. */
export async function deplacerElement(type: TypeElement, id: string, date: string): Promise<Retour> {
  if (!valide(id) || typeof date !== "string" || !estJour(date)) return { erreur: ABSENT };
  const { sb, jour } = await moi();
  if (type === "evenement") return finir(await sb.from("events").update({ date }).eq("id", id).select("id"), "Déplacé.");
  if (type === "tache") {
    const r = await sb.from("tasks").update({ echeance: date }).eq("id", id).select("id");
    return r.error?.code === "23514" ? { erreur: "Cette tâche commence après ce jour. Change d'abord sa date de début." } : finir(r, "Déplacé.");
  }
  if (type === "mission") {
    if (date < jour) return { erreur: "Une mission se déplace à aujourd'hui ou plus tard." };
    return finir(await sb.from("missions").update({ date }).eq("id", id).eq("statut", "a_faire").select("id"), "Déplacé.");
  }
  return { erreur: ABSENT };
}

// ───────────── Cibles chiffrées ─────────────
export async function creerCible(_: Retour, f: FormData): Promise<Retour> {
  const r = schemaCible.safeParse(champs(f));
  if (!r.success) return { erreur: r.error.issues[0].message };
  const fin = finir(await (await moi()).sb.from("targets").insert(r.data).select("id"));
  if (fin.erreur) return fin;
  redirect("/objectifs/cibles");
}

export async function modifierCible(id: string, _: Retour, f: FormData): Promise<Retour> {
  if (!valide(id)) return { erreur: ABSENT };
  const { sb } = await moi();
  // La source ne change pas : l'historique perdrait son sens. On la relit donc dans la base.
  const { data } = await sb.from("targets").select("source").eq("id", id).maybeSingle();
  if (!data) return { erreur: ABSENT };
  const r = schemaCible.safeParse({ ...champs(f), source: data.source });
  if (!r.success) return { erreur: r.error.issues[0].message };
  const { nom, periode, unite, cible } = r.data;
  const fin = finir(await sb.from("targets").update({ nom, periode, unite, cible }).eq("id", id).select("id"));
  if (fin.erreur) return fin;
  redirect("/objectifs/cibles");
}

export async function supprimerCible(id: string): Promise<Retour> {
  if (!valide(id)) return { erreur: ABSENT };
  const fin = finir(await (await moi()).sb.from("targets").delete().eq("id", id).select("id"));
  if (fin.erreur) return fin;
  redirect("/objectifs/cibles");
}

export async function ajouterSaisie(cible: string, _: Retour, f: FormData): Promise<Retour> {
  const { sb, jour } = await moi(), r = schemaSaisie.safeParse({ date: jour, ...champs(f) });
  if (!valide(cible)) return { erreur: ABSENT };
  if (!r.success) return { erreur: r.error.issues[0].message };
  if (r.data.date > jour) return { erreur: "Note seulement ce qui est déjà fait." };
  return finir(await sb.from("target_entries").insert({ ...r.data, target_id: cible }).select("id"), "C'est noté.");
}

export async function supprimerSaisie(id: string): Promise<Retour> {
  if (!valide(id)) return { erreur: ABSENT };
  return finir(await (await moi()).sb.from("target_entries").delete().eq("id", id).select("id"));
}

// ───────────── Concentration libre ─────────────
export async function noterConcentration(s: { id: string; minutes: number; sujet: string; projet: string | null; tache: string | null }): Promise<Retour> {
  const r = schemaConcentration.safeParse(s);
  if (!r.success) return { erreur: r.error.issues[0].message };
  const { data, error } = await (await moi()).sb.rpc("noter_concentration", { p_id: r.data.id, p_minutes: r.data.minutes, p_sujet: r.data.sujet, p_projet: r.data.projet, p_tache: r.data.tache });
  if (error?.message.includes("INTROUVABLE")) return { erreur: "Ce projet ou cette tâche n'existe plus. Choisis autre chose." };
  if (error?.message.includes("TROP_DE_REQUETES")) return { erreur: "Beaucoup de séances en une heure. Réessaie un peu plus tard." };
  return finir({ data, error }, "Séance enregistrée.");
}

export async function supprimerConcentration(id: string): Promise<Retour> {
  if (!valide(id)) return { erreur: ABSENT };
  const { data, error } = await (await moi()).sb.rpc("supprimer_concentration", { p_id: id });
  return error?.message.includes("INTROUVABLE") ? { erreur: ABSENT } : finir({ data, error });
}
