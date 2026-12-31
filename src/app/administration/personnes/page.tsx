import type { Metadata } from "next";
import { admin, personnesAdmin } from "@/server/lecture-administration";
import { offres } from "@/server/lecture-offre";
import { LignePersonne, numero, Pages, Recherche, texte } from "../Commun";

export const metadata: Metadata = { title: "Personnes" };
export default async function Personnes({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await admin();
  const s = await searchParams, q = texte(s.q), page = numero(s.page), [r, liste] = await Promise.all([personnesAdmin(q, page), offres()]);
  return (
    <><h1>Personnes</h1><Recherche valeur={q} label="Prénom ou adresse e-mail" />
      <section className="carte"><p className="text-sm text-doux">{r.total > 1 ? `${r.total} comptes` : `${r.total} compte`}{q && ` pour « ${q} »`}</p>{r.liste.length > 0 && <ul className="divide-y divide-trait">{r.liste.map((p) => <li key={p.id}><LignePersonne p={p} offres={liste} /></li>)}</ul>}</section>
      <Pages page={page} total={r.total} par={30} chemin="personnes" q={q} /></>
  );
}
