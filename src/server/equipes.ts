"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lireCodeEquipe, ROLES, schemaCommentaire, schemaEquipe, type Role } from "@/domain/equipe/schema";
import { ABSENT, champs, finir, parent, uuid } from "./ecriture";
import { moi } from "./supabase";
import type { Retour } from "./types";

const RATE = "Ce n'est pas enregistré. Vérifie ta connexion et réessaie.";
const ERREURS: Record<string, string> = {
  CODE: "Cette invitation ne marche pas ou elle a expiré. Demande un nouveau lien.",
  DEJA: "Tu fais déjà partie de cette équipe.",
  EQUIPE_PLEINE: "Cette équipe a déjà 50 personnes, le maximum.",
  TROP_D_EQUIPES: "Tu fais déjà partie de 20 équipes, le maximum.",
  TROP_D_INVITATIONS: "Il y a déjà 20 invitations en attente. Annule d'abord une ancienne invitation.",
  TROP_DE_REQUETES: "Tu as fait beaucoup de demandes en peu de temps. Réessaie dans une heure.",
  DERNIER_PROPRIETAIRE: "L'équipe doit garder un propriétaire. Donne d'abord ce rôle à quelqu'un d'autre.",
  LIMITE_ATTEINTE: "Cet espace a déjà 200 projets, le maximum.",
  OFFRE_EQUIPES: "Tu as déjà toutes les équipes que ton offre permet. Regarde « Mon offre » dans Plus.",
  OFFRE_PLEINE: "Cette équipe est complète. La personne qui t'a invité doit d'abord libérer une place ou changer d'offre.",
  OFFRE_PROJETS: "Cet espace a déjà tous les projets actifs que son offre permet. Mets-en un en pause, ou regarde « Mon offre » dans Plus.",
  DROIT: "Ton rôle ne permet pas de faire ça.",
  INTROUVABLE: "Cette équipe n'existe plus, ou tu n'en fais plus partie.",
};
const traduire = (m: string) => ERREURS[Object.keys(ERREURS).find((k) => new RegExp(`\\b${k}\\b`).test(m)) ?? ""] ?? RATE;

async function appeler(nom: string, p: object, ok?: string): Promise<Retour & { data?: unknown }> {
  const { data, error } = await (await moi()).sb.rpc(nom, p);
  if (error) return { erreur: traduire(error.message) };
  if (data?.erreur) return { erreur: traduire(data.erreur) };
  revalidatePath("/", "layout");
  return { ok, data };
}
const sansDonnees = ({ erreur, ok }: Retour): Retour => ({ erreur, ok });
const valides = (...ids: string[]) => ids.every((i) => uuid.safeParse(i).success);
const estRole = (r: unknown): r is Role => typeof r === "string" && Object.hasOwn(ROLES, r);

export async function creerEquipe(_: Retour, f: FormData): Promise<Retour> {
  const r = schemaEquipe.safeParse(champs(f));
  if (!r.success) return { erreur: r.error.issues[0].message };
  const e = await appeler("creer_equipe", { p_nom: r.data.nom });
  if (e.erreur) return { erreur: e.erreur };
  redirect(`/equipes/${e.data}`);
}

export async function renommerEquipe(id: string, _: Retour, f: FormData): Promise<Retour> {
  const r = schemaEquipe.safeParse(champs(f));
  if (!valides(id)) return { erreur: ERREURS.INTROUVABLE };
  if (!r.success) return { erreur: r.error.issues[0].message };
  return sansDonnees(await appeler("renommer_equipe", { p_espace: id, p_nom: r.data.nom }, "Nom changé."));
}

export async function supprimerEquipe(id: string): Promise<Retour> {
  if (!valides(id)) return { erreur: ERREURS.INTROUVABLE };
  const r = await appeler("supprimer_equipe", { p_espace: id });
  if (r.erreur) return { erreur: r.erreur };
  redirect("/equipes");
}

export async function inviterMembre(id: string, _: Retour, f: FormData): Promise<Retour> {
  const role = f.get("role");
  if (!valides(id)) return { erreur: ERREURS.INTROUVABLE };
  if (!estRole(role) || role === "proprietaire") return { erreur: "Choisis un rôle." };
  return sansDonnees(await appeler("inviter_membre", { p_espace: id, p_role: role }, "Invitation créée. Envoie maintenant son lien."));
}

export async function annulerInvitationEquipe(id: string): Promise<Retour> {
  return valides(id) ? sansDonnees(await appeler("annuler_invitation_equipe", { p_id: id })) : { erreur: ABSENT };
}

export async function rejoindreEquipe(code: string): Promise<Retour> {
  const c = typeof code === "string" ? lireCodeEquipe(code.slice(0, 200)) : null;
  if (!c) return { erreur: ERREURS.CODE };
  const r = await appeler("rejoindre_equipe", { p_code: c });
  if (r.erreur) return { erreur: r.erreur };
  redirect(`/equipes/${(r.data as { espace: string }).espace}`);
}

export async function changerRole(id: string, membre: string, role: string): Promise<Retour> {
  if (!valides(id, membre) || !estRole(role)) return { erreur: ERREURS.INTROUVABLE };
  return sansDonnees(await appeler("changer_role", { p_espace: id, p_membre: membre, p_role: role }));
}

export async function retirerMembre(id: string, membre: string): Promise<Retour> {
  if (!valides(id, membre)) return { erreur: ERREURS.INTROUVABLE };
  const { profil } = await moi(), r = await appeler("retirer_membre", { p_espace: id, p_membre: membre });
  if (!r.erreur && membre === profil.id) redirect("/equipes");
  return sansDonnees(r);
}

export async function deplacerProjet(id: string, _: Retour, f: FormData): Promise<Retour> {
  const espace = f.get("espace");
  if (typeof espace !== "string" || !valides(id, espace)) return { erreur: ABSENT };
  const r = await appeler("deplacer_projet", { p_projet: id, p_espace: espace });
  if (r.erreur) return { erreur: r.erreur === ERREURS.INTROUVABLE ? ABSENT : r.erreur };
  redirect(`/projets/${id}`);
}

// ───────────── Commentaires et notifications ─────────────
export async function commenter(tache: string, _: Retour, f: FormData): Promise<Retour> {
  const r = schemaCommentaire.safeParse(champs(f)), t = await parent("tasks", tache);
  if (!t) return { erreur: ABSENT };
  if (!r.success) return { erreur: r.error.issues[0].message };
  return finir(await (await moi()).sb.from("task_comments").insert({ ...r.data, task_id: t.id, workspace_id: t.workspace_id }).select("id"), "Commentaire envoyé.");
}

export async function supprimerCommentaire(id: string): Promise<Retour> {
  if (!valides(id)) return { erreur: ABSENT };
  return finir(await (await moi()).sb.from("task_comments").delete().eq("id", id).select("id"));
}

/** Marque comme lue une notification, celles d'une tâche ou d'un événement, ou toutes. */
export async function marquerAvis(quoi: { id?: number; task_id?: string; event_id?: string } = {}): Promise<Retour> {
  const [champ, valeur] = Object.entries(quoi)[0] ?? [];
  if (champ && !(champ === "id" ? Number.isSafeInteger(valeur) : ["task_id", "event_id"].includes(champ) && valides(String(valeur)))) return { erreur: ABSENT };
  const q = (await moi()).sb.from("notifications").update({ lu_le: new Date().toISOString() }).is("lu_le", null);
  const { error } = await (champ ? q.eq(champ, valeur) : q);
  if (error) return { erreur: RATE };
  revalidatePath("/notifications");
  return {};
}

export async function reglerAvis(actif: boolean): Promise<Retour> {
  const { sb, profil } = await moi();
  return finir(await sb.from("profiles").update({ notif_push: actif === true }).eq("id", profil.id).select("id"), actif ? "Notifications activées." : "Notifications coupées. Tu les retrouves toujours dans l'app.");
}
