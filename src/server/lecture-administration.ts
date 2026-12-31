import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import type { CodeOffre } from "@/domain/offre";
import { lu } from "./lecture";
import { accesAdmin } from "./lecture-offre";
import { moi } from "./supabase";

/** À appeler dans chaque page. La base vérifie encore le droit et le code à chaque lecture et à chaque action. */
export const admin = cache(async () => {
  const acces = await accesAdmin();
  if (acces === "non") notFound();
  if (acces === "code") redirect("/administration/code");
  return moi();
});
const lire = async <T,>(nom: string, p?: object) => { const { sb } = await admin(); return lu<T>(await sb.rpc(nom, p)); };

export type Fiche = { id: string; prenom: string; email: string; cree_le: string; suspendu_le: string | null; suspendu_motif: string | null; admin: boolean; offre: CodeOffre; fin: string | null; places: number | null };
export type DemandeRecue = { id: string; plan: CodeOffre; places: number | null; message: string; cree_le: string };
export type ActionAdmin = "offre_donnee" | "offre_retiree" | "demande_refusee" | "offre_modifiee" | "reglages_modifies" | "compte_suspendu" | "compte_retabli" | "signalement_traite" | "signalement_rouvert";
export type LigneAdmin = { id: number; action: ActionAdmin; details: Record<string, unknown>; cree_le: string; admin: string | null; cible_id?: string | null; cible?: string | null };
type Page<T> = { total: number; liste: T[] };

export const resumeAdmin = () => lire<{
  comptes: number; nouveaux: number; actifs7: number; actifs30: number; equipes: number; projets: number; suspendus: number; signalements: number; offres: { code: CodeOffre; nom: string; nombre: number }[];
  finissent: Fiche[]; demandes: (DemandeRecue & { user_id: string; prenom: string; email: string })[]; ia: { mois: string; demandes: number; cout: number }[]; plafond: number;
}>("admin_resume");
export const personnesAdmin = (cherche: string, page: number) => lire<Page<Fiche>>("admin_personnes", { p_cherche: cherche, p_page: page });
export const personneAdmin = (id: string) => (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ? lire<(Fiche & { nombres: { objectifs: number; projets: number; equipes: number; places_prises: number; ia: number }; demande: DemandeRecue | null; journal: LigneAdmin[] }) | null>("admin_personne", { p_user: id }) : null);
export const equipesAdmin = (cherche: string, page: number) => lire<Page<{ id: string; nom: string; cree_le: string; membres: number; projets: number; offre: CodeOffre; proprietaires: { id: string; prenom: string }[] | null }>>("admin_equipes", { p_cherche: cherche, p_page: page });
export const reglagesAdmin = () => lire<{ actif: boolean; modele: string; plafond: number; consignes: string }>("admin_reglages");
export const signalementsAdmin = () => lire<{ id: string; motif: string; cree_le: string; traite_le: string | null; auteur_id: string | null; auteur: string | null; vise_id: string | null; vise: string | null; messages: { vise: boolean | null; texte: string; le: string }[] | null }[]>("admin_signalements");
export const journalAdmin = (page: number) => lire<Page<LigneAdmin>>("admin_journal", { p_page: page });

/** Un téléphone est-il déjà relié à ce compte ? */
export async function telephoneRelie() {
  const { data, error } = await (await moi()).sb.auth.mfa.listFactors();
  if (error) throw new Error(error.message);
  return data.totp.length > 0;
}
