"use server";
import { createClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { lireCodeEquipe } from "@/domain/equipe/schema";
import { lienRecent } from "@/domain/session";
import { connecte, creerClient, moi } from "./supabase";
import type { Retour } from "./types";

const email = z.email("Cette adresse e-mail n'est pas valide.").trim().toLowerCase();
const mdp = z.string().min(8, "Choisis un mot de passe d'au moins 8 caractères.").max(72, "72 caractères au maximum.");
const fuseau = z.string().refine((f) => { try { new Intl.DateTimeFormat("fr", { timeZone: f }); return true; } catch { return false; } }, "Fuseau horaire inconnu.");
const prenom = z.string().trim().min(1, "Indique ton prénom ou un surnom.").max(40, "40 caractères au maximum.");

function traduire(code?: string) {
  switch (code) {
    case "invalid_credentials": return "E-mail ou mot de passe incorrect.";
    case "email_not_confirmed": return "Ouvre d'abord le lien reçu par e-mail pour confirmer ton compte.";
    case "user_already_exists": case "email_exists": return "Un compte existe déjà avec cette adresse. Connecte-toi.";
    case "weak_password": return "Ce mot de passe est trop facile à deviner. Choisis-en un autre.";
    case "same_password": return "Choisis un mot de passe différent de l'ancien.";
    case "insufficient_aal": return "Ce compte est protégé par ton téléphone. Ouvre d'abord l'administration, donne ton code, puis recommence.";
    case "over_email_send_rate_limit": case "over_request_rate_limit": return "Trop d'essais. Attends quelques minutes, puis recommence.";
    default: return "La demande n'a pas abouti. Vérifie ta connexion et réessaie.";
  }
}

async function retenirTheme(theme: string) {
  (await cookies()).set("theme", theme, { maxAge: 31536000, path: "/", sameSite: "lax" });
}

async function adresse() {
  return process.env.NEXT_PUBLIC_SITE_URL ?? `https://${(await headers()).get("host")}`;
}

export async function inscrire(_: Retour, f: FormData): Promise<Retour> {
  const r = z.object({ prenom, email, mdp, fuseau }).safeParse(Object.fromEntries(f));
  if (!r.success) return { erreur: r.error.issues[0].message };
  const sb = await creerClient();
  const { data, error } = await sb.auth.signUp({
    email: r.data.email, password: r.data.mdp,
    options: { data: { prenom: r.data.prenom, fuseau: r.data.fuseau }, emailRedirectTo: `${await adresse()}/auth/confirm` },
  });
  if (error) return { erreur: traduire(error.code) };
  if (!data.session) return { ok: "Presque fini ! Ouvre le lien que nous venons d'envoyer à ton adresse e-mail." };
  redirect(lireCodeEquipe((await cookies()).get("invitation")?.value ?? "") ? "/equipes/rejoindre" : "/demarrage");
}

export async function connecter(_: Retour, f: FormData): Promise<Retour> {
  const r = z.object({ email, mdp: z.string().min(1, "Écris ton mot de passe.") }).safeParse(Object.fromEntries(f));
  if (!r.success) return { erreur: r.error.issues[0].message };
  const sb = await creerClient();
  const { data, error } = await sb.auth.signInWithPassword({ email: r.data.email, password: r.data.mdp });
  if (error) return { erreur: traduire(error.code) };
  const { data: profil } = await sb.from("profiles").select("theme").eq("id", data.user.id).maybeSingle();
  if (profil) await retenirTheme(profil.theme);
  redirect("/");
}

export async function demanderLien(_: Retour, f: FormData): Promise<Retour> {
  const r = email.safeParse(f.get("email"));
  if (!r.success) return { erreur: r.error.issues[0].message };
  const { error } = await (await creerClient()).auth.resetPasswordForEmail(r.data, { redirectTo: `${await adresse()}/auth/confirm?suite=/nouveau-mot-de-passe` });
  if (error?.code?.startsWith("over_")) return { erreur: traduire(error.code) };
  // Même réponse que l'adresse existe ou non, pour ne pas révéler qui a un compte.
  return { ok: "Si un compte existe avec cette adresse, un lien vient d'être envoyé." };
}

/** Vérifie le mot de passe actuel, sans toucher à la session en cours. Rend un message en cas de refus. */
async function refuserMotDePasse(actuel: unknown): Promise<string | undefined> {
  if (typeof actuel !== "string" || !actuel || actuel.length > 200) return "Écris ton mot de passe actuel.";
  const { sb } = await connecte();
  const limite = await sb.rpc("limiter", { p_action: "mot_de_passe", p_max: 10 });
  if (limite.error) return limite.error.message.includes("TROP_DE_REQUETES") ? "Trop d'essais. Réessaie dans une heure." : traduire();
  const { data } = await sb.auth.getUser();
  if (!data.user?.email) return traduire();
  const essai = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await essai.auth.signInWithPassword({ email: data.user.email, password: actuel });
  if (error) return error.code === "invalid_credentials" ? "Ce mot de passe n'est pas le bon." : traduire(error.code);
  await essai.auth.signOut({ scope: "local" });
}

export async function changerMotDePasse(_: Retour, f: FormData): Promise<Retour> {
  const r = mdp.safeParse(f.get("mdp"));
  if (!r.success) return { erreur: r.error.issues[0].message };
  const { sb } = await moi();
  // Après « Mot de passe oublié », le lien reçu par e-mail suffit.
  const { data } = await sb.auth.getClaims();
  if (!lienRecent(data?.claims.amr, Date.now())) {
    const refus = await refuserMotDePasse(f.get("actuel"));
    if (refus) return { erreur: refus };
  }
  const { error } = await sb.auth.updateUser({ password: r.data });
  if (error) return { erreur: traduire(error.code) };
  await sb.auth.signOut({ scope: "others" });
  await sb.rpc("journaliser", { p_action: "mot_de_passe_change" });
  if (f.get("retour") === "securite") {
    revalidatePath("/securite");
    return { ok: "Mot de passe changé. Tes autres appareils devront se reconnecter." };
  }
  redirect("/");
}

export async function deconnecter() {
  await (await creerClient()).auth.signOut({ scope: "local" });
  redirect("/connexion");
}

export async function supprimerCompte(mot: string, actuel: string): Promise<Retour> {
  if (typeof mot !== "string" || mot.trim().toUpperCase() !== "SUPPRIMER") return { erreur: "Écris SUPPRIMER pour confirmer." };
  const refus = await refuserMotDePasse(actuel);
  if (refus) return { erreur: refus };
  const { sb, profil } = await connecte(), stock = sb.storage.from("programmes");
  // Un fichier peut rester si un import a été interrompu.
  const { data: fichiers } = await stock.list(profil.id);
  if (fichiers?.length) await stock.remove(fichiers.map((f) => `${profil.id}/${f.name}`));
  const { error } = await sb.rpc("supprimer_compte");
  if (error?.message.includes("DERNIER_PROPRIETAIRE")) return { erreur: "Tu es la seule personne propriétaire d'une équipe. Dans Équipes, donne d'abord ce rôle à quelqu'un d'autre, ou supprime l'équipe." };
  if (error) return { erreur: "Ton compte n'a pas été supprimé. Réessaie dans un instant." };
  await sb.auth.signOut({ scope: "local" });
  return {};
}

export async function enregistrerProfil(_: Retour, f: FormData): Promise<Retour> {
  const r = z.object({ prenom, fuseau, theme: z.enum(["auto", "clair", "sombre"]) }).safeParse(Object.fromEntries(f));
  if (!r.success) return { erreur: r.error.issues[0].message };
  const { sb, profil } = await moi();
  const { error } = await sb.from("profiles").update(r.data).eq("id", profil.id);
  if (error) return { erreur: "Tes réglages n'ont pas été enregistrés. Réessaie." };
  await retenirTheme(r.data.theme);
  return { ok: "Réglages enregistrés." };
}
