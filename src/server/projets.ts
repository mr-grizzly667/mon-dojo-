"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { schemaJalon, schemaProjet, schemaSousTache, schemaTache, schemaTacheRapide, STATUTS_TACHE, type StatutTache } from "@/domain/projet/schema";
import { ABSENT, champs, ESPACE_MUET, espaceChoisi, finir, parent, uuid } from "./ecriture";
import { moi } from "./supabase";
import type { Retour } from "./types";

export async function creerProjet(_: Retour, f: FormData): Promise<Retour> {
  const r = schemaProjet.safeParse(champs(f));
  if (!r.success) return { erreur: r.error.issues[0].message };
  const espace = await espaceChoisi(f);
  if (!espace) return { erreur: ESPACE_MUET };
  const p = await (await moi()).sb.from("projects").insert({ ...r.data, workspace_id: espace }).select("id");
  const fin = finir(p);
  if (fin.erreur) return fin;
  redirect(`/projets/${(p.data as { id: string }[])[0].id}`);
}

export async function modifierProjet(id: string, _: Retour, f: FormData): Promise<Retour> {
  const r = schemaProjet.safeParse(champs(f));
  if (!uuid.safeParse(id).success) return { erreur: ABSENT };
  if (!r.success) return { erreur: r.error.issues[0].message };
  const fin = finir(await (await moi()).sb.from("projects").update(r.data).eq("id", id).select("id"));
  if (fin.erreur) return fin;
  redirect(`/projets/${id}`);
}

export async function supprimerProjet(id: string): Promise<Retour> {
  if (!uuid.safeParse(id).success) return { erreur: ABSENT };
  const fin = finir(await (await moi()).sb.from("projects").delete().eq("id", id).select("id"));
  if (fin.erreur) return fin;
  redirect("/projets");
}

/** Depuis la liste : un projet en pause, terminé ou archivé. Un projet actif ne part jamais d'un simple geste. */
export async function effacerProjet(id: string): Promise<Retour> {
  if (!uuid.safeParse(id).success) return { erreur: ABSENT };
  return finir(await (await moi()).sb.from("projects").delete().eq("id", id).in("statut", ["pause", "termine", "archive"]).select("id"));
}

export async function creerTache(projet: string, _: Retour, f: FormData): Promise<Retour> {
  const r = schemaTacheRapide.safeParse(champs(f)), p = await parent("projects", projet);
  if (!p) return { erreur: ABSENT };
  if (!r.success) return { erreur: r.error.issues[0].message };
  return finir(await (await moi()).sb.from("tasks").insert({ ...r.data, project_id: p.id, workspace_id: p.workspace_id }).select("id"), "Tâche ajoutée.");
}

export async function modifierTache(id: string, _: Retour, f: FormData): Promise<Retour> {
  const r = schemaTache.safeParse(champs(f));
  if (!uuid.safeParse(id).success) return { erreur: ABSENT };
  if (!r.success) return { erreur: r.error.issues[0].message };
  return finir(await (await moi()).sb.from("tasks").update(r.data).eq("id", id).select("id"), "Tâche enregistrée.");
}

export async function deplacerTache(id: string, statut: StatutTache): Promise<Retour> {
  if (!uuid.safeParse(id).success || !Object.hasOwn(STATUTS_TACHE, statut)) return { erreur: ABSENT };
  return finir(await (await moi()).sb.from("tasks").update({ statut }).eq("id", id).select("id"));
}

export async function supprimerTache(id: string): Promise<Retour> {
  if (!uuid.safeParse(id).success) return { erreur: ABSENT };
  const r = await (await moi()).sb.from("tasks").delete().eq("id", id).select("project_id");
  const fin = finir(r);
  if (fin.erreur) return fin;
  redirect(`/projets/${(r.data as { project_id: string }[])[0].project_id}`);
}

export async function creerSousTache(tache: string, _: Retour, f: FormData): Promise<Retour> {
  const r = schemaSousTache.safeParse(champs(f)), t = await parent("tasks", tache);
  if (!t) return { erreur: ABSENT };
  if (!r.success) return { erreur: r.error.issues[0].message };
  return finir(await (await moi()).sb.from("subtasks").insert({ ...r.data, task_id: t.id, workspace_id: t.workspace_id }).select("id"), "Sous-tâche ajoutée.");
}

export async function cocherSousTache(id: string, faite: boolean): Promise<Retour> {
  if (!uuid.safeParse(id).success || typeof faite !== "boolean") return { erreur: ABSENT };
  return finir(await (await moi()).sb.from("subtasks").update({ faite }).eq("id", id).select("id"));
}

export async function supprimerSousTache(id: string): Promise<Retour> {
  if (!uuid.safeParse(id).success) return { erreur: ABSENT };
  return finir(await (await moi()).sb.from("subtasks").delete().eq("id", id).select("id"));
}

export async function creerJalon(projet: string, _: Retour, f: FormData): Promise<Retour> {
  const r = schemaJalon.safeParse(champs(f)), p = await parent("projects", projet);
  if (!p) return { erreur: ABSENT };
  if (!r.success) return { erreur: r.error.issues[0].message };
  return finir(await (await moi()).sb.from("milestones").insert({ ...r.data, project_id: p.id, workspace_id: p.workspace_id }).select("id"), "Jalon ajouté.");
}

export async function atteindreJalon(id: string, atteint: boolean): Promise<Retour> {
  if (!uuid.safeParse(id).success || typeof atteint !== "boolean") return { erreur: ABSENT };
  const { sb, jour } = await moi();
  return finir(await sb.from("milestones").update({ atteint_le: atteint ? jour : null }).eq("id", id).select("id"));
}

export async function supprimerJalon(id: string): Promise<Retour> {
  if (!uuid.safeParse(id).success) return { erreur: ABSENT };
  return finir(await (await moi()).sb.from("milestones").delete().eq("id", id).select("id"));
}
