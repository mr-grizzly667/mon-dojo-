"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { creerClient, moi } from "./supabase";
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
  redirect("/demarrage");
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

export async function changerMotDePasse(_: Retour, f: FormData): Promise<Retour> {
  const r = mdp.safeParse(f.get("mdp"));
  if (!r.success) return { erreur: r.error.issues[0].message };
  const { sb } = await moi();
  const { error } = await sb.auth.updateUser({ password: r.data });
  if (error) return { erreur: traduire(error.code) };
  redirect("/");
}

export async function deconnecter() {
  await (await creerClient()).auth.signOut({ scope: "local" });
  redirect("/connexion");
}

export async function supprimerCompte(mot: string): Promise<Retour> {
  if (typeof mot !== "string" || mot.trim().toUpperCase() !== "SUPPRIMER") return { erreur: "Écris SUPPRIMER pour confirmer." };
  const { sb, profil } = await moi(), stock = sb.storage.from("programmes");
  // Un fichier peut rester si un import a été interrompu.
  const { data: fichiers } = await stock.list(profil.id);
  if (fichiers?.length) await stock.remove(fichiers.map((f) => `${profil.id}/${f.name}`));
  const { error } = await sb.rpc("supprimer_compte");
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
