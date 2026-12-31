import type { Metadata } from "next";
import Link from "next/link";
import { admin, equipesAdmin } from "@/server/lecture-administration";
import { offres } from "@/server/lecture-offre";
import { nomOffre, numero, Pages, quand, Recherche, texte } from "../Commun";

export const metadata: Metadata = { title: "Équipes" };
export default async function Equipes({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { profil } = await admin(), s = await searchParams, q = texte(s.q), page = numero(s.page), [r, liste] = await Promise.all([equipesAdmin(q, page), offres()]);
  return (
    <><h1>Équipes</h1><Recherche valeur={q} label="Nom de l'équipe" />
      <section className="carte"><p className="text-sm text-doux">{r.total > 1 ? `${r.total} équipes` : `${r.total} équipe`}{q && ` pour « ${q} »`}</p>
        {r.liste.length > 0 && <ul className="divide-y divide-trait">{r.liste.map((e) => <li key={e.id} className="flex flex-col gap-1 py-3"><strong className="wrap-anywhere">{e.nom}</strong><span className="text-sm text-doux">Membres : {e.membres} · Projets : {e.projets} · Offre {nomOffre(liste, e.offre)} · créée le {quand(e.cree_le, profil.fuseau, false)}</span>
          <span className="flex flex-wrap gap-x-3 text-sm">{e.proprietaires?.map((p) => <Link key={p.id} className="inline-flex min-h-11 items-center font-semibold text-vent underline underline-offset-4 wrap-anywhere" href={`/administration/personnes/${p.id}`}>Propriétaire : {p.prenom}</Link>)}</span></li>)}</ul>}</section>
      <Pages page={page} total={r.total} par={30} chemin="equipes" q={q} />
      <p className="text-sm text-doux">Le contenu des équipes n'est pas visible ici.</p></>
  );
}
