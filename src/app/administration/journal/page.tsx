import type { Metadata } from "next";
import { admin, journalAdmin } from "@/server/lecture-administration";
import { Journal, numero, Pages } from "../Commun";

export const metadata: Metadata = { title: "Journal" };
export default async function PageJournal({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { profil } = await admin(), page = numero((await searchParams).page), r = await journalAdmin(page);
  return (
    <><h1>Journal de l'administration</h1><section className="carte">{r.liste.length ? <Journal lignes={r.liste} fuseau={profil.fuseau} /> : <p>Aucune action pour le moment.</p>}</section>
      <Pages page={page} total={r.total} par={50} chemin="journal" /><p className="text-sm text-doux">Chaque changement fait dans l'administration est noté ici. Rien ne peut être effacé depuis le site.</p></>
  );
}
