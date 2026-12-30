import type { Metadata } from "next";
import Link from "next/link";
import { dire, duree } from "@/domain/dates";
import { choixTaches, concentration } from "@/server/lecture-productivite";
import { supprimerConcentration } from "@/server/productivite";
import { Retirer } from "../projets/Actions";
import { Minuteur } from "./Minuteur";

export const metadata: Metadata = { title: "Concentration" };

export default async function Concentration({ searchParams }: { searchParams: Promise<{ tache?: string | string[] }> }) {
  const [choix, c, q] = await Promise.all([choixTaches(), concentration(), searchParams]);
  const tache = choix.flatMap((p) => p.taches).find((t) => t.id === q.tache)?.id ?? null;
  return (
    <div className="large flex flex-col gap-4">
      <header><h1>Concentration</h1><p className="text-doux">Un temps calme pour avancer, même sans mission prévue.</p></header>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-6">
        <Minuteur key={tache} choix={choix} tache={tache} />
        <div className="flex min-w-0 flex-col gap-4">
          <dl className="grid grid-cols-2 gap-3">{([["Aujourd'hui", c.aujourdhui, null], ["Cette semaine", c.semaine, c.avant.minutes]] as const).map(([nom, x, avant]) => (
            <div key={nom} className="carte flex flex-col"><dt className="order-2">{nom}<span className="block text-sm text-doux">Séances : {x.seances}{avant !== null && avant > 0 && <span className="block">Semaine d'avant : {duree(avant)}</span>}</span></dt><dd className="text-2xl font-bold tracking-tight">{duree(x.minutes)}</dd></div>))}</dl>
          <section className="carte"><h2>Mes dernières séances</h2>
            {c.seances.length ? <ul className="divide-y divide-trait">{c.seances.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-2"><span className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{s.titre}</span><span className="block text-sm text-doux wrap-anywhere">{dire(s.date)}{s.detail && ` · ${s.detail}`}</span></span>
                <strong className="whitespace-nowrap">{duree(s.minutes)}</strong><Retirer nom={`${s.titre}, ${duree(s.minutes)}`} action={supprimerConcentration.bind(null, s.id)} /></li>))}</ul>
              : <p className="text-doux">Ta première séance s'affichera ici.</p>}</section>
          <p className="text-sm text-doux">Ce temps s'ajoute à tes statistiques et au temps passé de la tâche choisie. Les points et ceintures viennent seulement des missions. <Link className="font-semibold text-vent underline underline-offset-4" href="/statistiques">Voir mes statistiques</Link></p>
        </div>
      </div>
    </div>
  );
}
