import Link from "next/link";
import { duree } from "@/domain/dates";
import type { TableauProjets, TacheDuJour } from "@/server/types";
import { CaseTache } from "./projets/Actions";
import { Activites } from "./projets/Activites";
import { Echeance, Urgence } from "./projets/Etiquettes";

/** Les tâches de projet à faire aujourd'hui, en retard ou déjà commencées. */
export function TachesDuJour({ taches, jour, titre }: { taches: TacheDuJour[]; jour: string; titre: string }) {
  return (
    <section className="flex flex-col gap-2"><h2>{titre}</h2>
      <ul className="carte divide-y divide-trait py-1">{taches.map((t) => (
        <li key={t.id} className="flex flex-wrap items-center gap-3 py-3"><CaseTache tache={t} />
          <Link href={`/projets/${t.project_id}/taches/${t.id}`} className="min-w-0 flex-1"><span className="block font-semibold wrap-anywhere">{t.titre}</span>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-doux"><span className="wrap-anywhere">{t.icone} {t.projet}</span><Echeance date={t.echeance} jour={jour} />{t.minutes_estimees && <span>{duree(t.minutes_estimees)}</span>}<Urgence priorite={t.priorite} /></span></Link>
        </li>))}</ul></section>
  );
}

export function ResumeProjets({ t, fuseau, noms }: { t: TableauProjets; fuseau: string; noms: Record<string, string> }) {
  const chiffres: [string, number, boolean?][] = [["Projets actifs", t.actifs], ["Terminées cette semaine", t.terminees], ["En attente", t.attente], ["En retard", t.retard, t.retard > 0]];
  return (
    <section className="carte flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3"><h2>Mes projets</h2><Link className="font-semibold text-vent underline underline-offset-4" href="/projets">Tout voir</Link></div>
      <dl className="grid grid-cols-2 gap-3">{chiffres.map(([nom, n, alerte]) => (
        <div key={nom} className="flex flex-col-reverse rounded-2xl bg-teinte px-4 py-3"><dt className="text-sm">{nom}</dt><dd className={`text-2xl font-bold tabular-nums ${alerte ? "text-alerte" : ""}`}>{n}</dd></div>))}</dl>
      {t.activites.length > 0 && <details><summary className="min-h-11 content-center font-semibold">Activité récente</summary><Activites liste={t.activites} fuseau={fuseau} noms={noms} /></details>}
    </section>
  );
}
