import type { Metadata } from "next";
import Link from "next/link";
import { direAvis } from "@/domain/equipe/avis";
import { notifications } from "@/server/lecture-equipes";
import { moi } from "@/server/supabase";
import { LienAvis, ToutLire } from "./Actions";

export const metadata: Metadata = { title: "Notifications" };

export default async function Notifications() {
  const [{ profil }, liste] = await Promise.all([moi(), notifications()]);
  const quand = new Intl.DateTimeFormat("fr", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: profil.fuseau });
  const nouvelles = liste.filter((a) => !a.lu_le).length;
  return (
    <>
      <header className="flex flex-wrap items-center justify-between gap-2"><h1>Notifications</h1>{nouvelles > 0 && <ToutLire />}</header>
      {liste.length ? <ul className="carte divide-y divide-trait py-1">{liste.map((a) => {
        const t = direAvis(a);
        return <li key={a.id}><LienAvis id={a.id} href={t.url} lu={!!a.lu_le}>
          <span className={`block wrap-anywhere ${a.lu_le ? "" : "font-bold"}`}>{!a.lu_le && <span className="sr-only">Nouveau : </span>}{t.titre}</span>
          {t.texte && <span className="block text-sm wrap-anywhere">{t.texte}</span>}<span className="block text-sm text-doux">{quand.format(new Date(a.cree_le))}</span></LienAvis></li>;
      })}</ul> : <section className="carte flex flex-col gap-2"><h2>Rien pour le moment</h2><p>Tu verras ici tes échéances, tes rappels d'événements et ce qui se passe dans tes équipes.</p></section>}
      <Link className="btn-texte" href="/rappels">Régler mes notifications</Link>
      <p className="text-sm text-doux">Une notification est effacée après 60 jours.</p>
    </>
  );
}
