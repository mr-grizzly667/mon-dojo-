"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { schemaDonner, schemaOffre, schemaReglages, type CodeOffre } from "@/domain/offre";
import { ABSENT, champs, uuid } from "./ecriture";
import { accesAdmin } from "./lecture-offre";
import { moi } from "./supabase";
import type { Retour } from "./types";

const RATE = "Ce n'est pas enregistré. Réessaie dans un instant.";
const ERREURS: [string, string][] = [
  ["ADMIN_PROTEGE", "Un compte administrateur ne peut pas être suspendu."], ["DATE_PASSEE", "Choisis une date à venir."], ["PLACES", "Indique le nombre de personnes."], ["ADMIN", "Ton code n'est plus valable. Recharge la page pour en donner un nouveau."], ["INTROUVABLE", "Cet élément n'existe plus ou a déjà été traité. Recharge la page."],
];
async function appeler(nom: string, p: object, ok = "Enregistré."): Promise<Retour> {
  const { error } = await (await moi()).sb.rpc(nom, p);
  if (error) return { erreur: ERREURS.find(([c]) => error.message.includes(c))?.[1] ?? RATE };
  revalidatePath("/", "layout");
  return { ok };
}

/** Prépare la liaison du téléphone. La clé ne s'affiche qu'une fois. */
export async function relierTelephone(): Promise<{ erreur: string } | { id: string; image: string; cle: string }> {
  if ((await accesAdmin()) === "non") return { erreur: ABSENT };
  const { mfa } = (await moi()).sb.auth, { data: deja, error: panne } = await mfa.listFactors();
  if (panne) return { erreur: RATE };
  if (deja.totp.length) return { erreur: "Un téléphone est déjà relié. Recharge la page." };
  // Une liaison commencée puis abandonnée ne sert plus.
  for (const f of deja.all) await mfa.unenroll({ factorId: f.id });
  const { data, error } = await mfa.enroll({ factorType: "totp", friendlyName: "Administration", issuer: "Mon Dojo" });
  if (error) return { erreur: "La liaison n'a pas pu commencer. Vérifie que la double authentification est activée dans Supabase, puis réessaie." };
  const svg = data.totp.qr_code.replace(/^data:image\/svg\+xml;utf-8,/, "");
  return { id: data.id, image: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, cle: data.totp.secret };
}

export async function verifierCode(facteur: string | null, _: Retour, f: FormData): Promise<Retour> {
  const code = z.string().transform((c) => c.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/)).safeParse(f.get("code"));
  if (!code.success) return { erreur: "Écris les 6 chiffres affichés par ton application." };
  if ((await accesAdmin()) === "non") return { erreur: ABSENT };
  const { sb } = await moi(), limite = await sb.rpc("limiter", { p_action: "code_admin", p_max: 10 });
  if (limite.error) return { erreur: "Trop d'essais. Réessaie dans une heure." };
  const id = facteur ?? (await sb.auth.mfa.listFactors()).data?.totp[0]?.id;
  if (!id || !uuid.safeParse(id).success) return { erreur: "Aucun téléphone relié. Recharge la page." };
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: id, code: code.data });
  if (error) return { erreur: error.code === "mfa_verification_failed" ? "Ce code n'est pas le bon. Attends le suivant, puis réessaie." : "Le code n'a pas pu être vérifié. Réessaie dans un instant." };
  redirect("/administration");
}

export async function donnerOffre(id: string, _: Retour, f: FormData): Promise<Retour> {
  const r = schemaDonner.safeParse(champs(f));
  if (!uuid.safeParse(id).success) return { erreur: ABSENT };
  if (!r.success) return { erreur: r.error.issues[0].message };
  return appeler("admin_donner_offre", { p_user: id, p_plan: r.data.plan, p_fin: r.data.fin, p_places: r.data.places }, "Offre enregistrée. La personne est prévenue dans l'app.");
}
export async function refuserDemande(id: string): Promise<Retour> { return uuid.safeParse(id).success ? appeler("admin_refuser_demande", { p_id: id }) : { erreur: ABSENT }; }

export async function modifierOffre(code: CodeOffre, _: Retour, f: FormData): Promise<Retour> {
  const r = schemaOffre.safeParse(champs(f));
  if (!r.success) return { erreur: r.error.issues[0].message };
  const { nom, prix, projets, equipes, membres, ia, stats, suivi } = r.data;
  return appeler("admin_modifier_offre", { p_code: code, p_nom: nom, p_prix: prix, p_projets: projets, p_equipes: equipes, p_membres: membres, p_ia: ia, p_stats: stats, p_suivi: suivi });
}
export async function regler(_: Retour, f: FormData): Promise<Retour> {
  const r = schemaReglages.safeParse(champs(f));
  if (!r.success) return { erreur: r.error.issues[0].message };
  return appeler("admin_regler", { p_actif: r.data.actif, p_plafond: Math.round(r.data.plafond * 1e6), p_consignes: r.data.consignes });
}

export async function suspendre(id: string, _: Retour, f: FormData): Promise<Retour> {
  const motif = z.string().trim().min(1, "Écris la raison : la personne la verra.").max(300, "300 caractères au maximum.").safeParse(f.get("motif"));
  if (!uuid.safeParse(id).success) return { erreur: ABSENT };
  if (!motif.success) return { erreur: motif.error.issues[0].message };
  return appeler("admin_suspendre", { p_user: id, p_oui: true, p_motif: motif.data }, "Compte suspendu.");
}
export async function retablir(id: string): Promise<Retour> { return uuid.safeParse(id).success ? appeler("admin_suspendre", { p_user: id, p_oui: false, p_motif: "" }) : { erreur: ABSENT }; }
export async function traiterSignalement(id: string, fait: boolean): Promise<Retour> { return uuid.safeParse(id).success ? appeler("admin_traiter_signalement", { p_id: id, p_fait: fait === true }) : { erreur: ABSENT }; }
