import Link from "next/link";
import { dire } from "@/domain/dates";
import type { CodeOffre, Offre } from "@/domain/offre";
import type { ActionAdmin, Fiche, LigneAdmin } from "@/server/lecture-administration";

export const quand = (d: string, fuseau: string, heure = true) => new Intl.DateTimeFormat("fr", { dateStyle: "medium", ...(heure && { timeStyle: "short" }), timeZone: fuseau }).format(new Date(d));
export const nomOffre = (l: Offre[], c: CodeOffre) => l.find((o) => o.code === c)?.nom ?? c;
export const dollars = (millioniemes: number) => `${new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(millioniemes / 1e6)}\u00a0$`;
export const numero = (p: string | string[] | undefined) => (typeof p === "string" && /^\d{1,5}$/.test(p) ? Number(p) : 0);
export const texte = (q: string | string[] | undefined) => (typeof q === "string" ? q.slice(0, 100) : "");

export function LignePersonne({ p, offres }: { p: Fiche; offres: Offre[] }) {
  return (
    <Link href={`/administration/personnes/${p.id}`} className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 py-3">
      <span className="min-w-0 flex-1 basis-56"><strong className="block wrap-anywhere">{p.prenom}{p.admin && <span className="font-normal text-doux"> · administration</span>}</strong><span className="block text-sm text-doux wrap-anywhere">{p.email}</span></span>
      <span className="text-sm">{p.suspendu_le && <span className="font-bold text-alerte">Suspendu · </span>}{nomOffre(offres, p.offre)}{p.fin && ` jusqu'au ${dire(p.fin, true)}`}</span></Link>
  );
}

export function Recherche({ valeur, label }: { valeur: string; label: string }) {
  return <form className="flex flex-wrap items-end gap-2"><div className="min-w-52 flex-1"><label className="etiquette" htmlFor="q">{label}</label><input id="q" name="q" type="search" className="champ" defaultValue={valeur} maxLength={100} /></div><button className="btn-bord">Chercher</button></form>;
}
export function Pages({ page, total, par, chemin, q }: { page: number; total: number; par: number; chemin: string; q?: string }) {
  const lien = (p: number) => `/administration/${chemin}?${new URLSearchParams({ ...(q && { q }), ...(p && { page: String(p) }) })}`;
  if (total <= par && !page) return null;
  return <nav aria-label="Pages" className="flex items-center justify-between gap-3">{page > 0 ? <Link className="btn-bord" href={lien(page - 1)}>Page précédente</Link> : <span />}<span className="text-sm text-doux">Page {page + 1} sur {Math.max(1, Math.ceil(total / par))}</span>{(page + 1) * par < total ? <Link className="btn-bord" href={lien(page + 1)}>Page suivante</Link> : <span />}</nav>;
}

const ACTIONS: Record<ActionAdmin, string> = { offre_donnee: "Offre donnée", offre_retiree: "Retour à l'offre gratuite", demande_refusee: "Demande refusée", offre_modifiee: "Offre modifiée", reglages_modifies: "Réglages modifiés", compte_suspendu: "Compte suspendu", compte_retabli: "Compte rétabli", signalement_traite: "Signalement traité", signalement_rouvert: "Signalement rouvert" };
const CHAMPS: Record<string, string> = { nom: "nom", prix: "prix", projets_max: "projets", equipes_max: "équipes", membres_max: "personnes par équipe", ia_mois: "demandes à l'IA", stats_longues: "statistiques sur 12 mois", suivi_equipe: "suivi d'équipe" };
const valeur = (v: unknown) => (v === true ? "oui" : v === false ? "non" : String(v));
function precisions({ action, details: d }: LigneAdmin): string {
  if (action === "offre_modifiee") { const av = d.avant as Record<string, unknown>, ap = d.apres as Record<string, unknown>; return `${d.offre} : ${Object.keys(ap).map((c) => `${CHAMPS[c] ?? c} ${valeur(av[c])} → ${valeur(ap[c])}`).join(", ")}`; }
  if (action === "offre_donnee") return [d.offre, d.places && `${d.places} personnes`, d.fin ? `jusqu'au ${dire(d.fin as string, true)}` : "sans date de fin"].filter(Boolean).join(", ");
  if (action === "reglages_modifies") return `IA ${d.ia ? "ouverte" : "coupée"}, plafond ${dollars(Number(d.plafond))} par mois`;
  if (action === "compte_suspendu") return String(d.motif ?? "");
  return "";
}
export function Journal({ lignes, fuseau }: { lignes: LigneAdmin[]; fuseau: string }) {
  return (
    <ul className="divide-y divide-trait">{lignes.map((l) => <li key={l.id} className="py-3">
      <p><strong>{ACTIONS[l.action]}</strong>{l.cible_id && <> · <Link className="font-semibold text-vent underline underline-offset-4 wrap-anywhere" href={`/administration/personnes/${l.cible_id}`}>{l.cible}</Link></>}</p>
      {precisions(l) && <p className="text-sm wrap-anywhere">{precisions(l)}</p>}<p className="text-sm text-doux">{quand(l.cree_le, fuseau)} · par {l.admin ?? "un ancien compte"}</p></li>)}</ul>
  );
}
