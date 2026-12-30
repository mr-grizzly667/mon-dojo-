import type { Metadata } from "next";
import Link from "next/link";
import { CEINTURES } from "@/domain/progression/ceintures";
import { dire } from "@/domain/dates";
import { COULEURS } from "@/domain/objectif/schema";
import { ceintures, objectifs } from "@/server/lecture";
import type { Statut } from "@/server/types";
import { OngletsObjectifs } from "./Onglets";

export const metadata: Metadata = { title: "Objectifs" };

const GROUPES: [Statut, string][] = [["actif", "Actifs"], ["pause", "En pause"], ["atteint", "Atteints"], ["abandonne", "Arrêtés"]];

export default async function Objectifs() {
  const [tous, { niveau }] = await Promise.all([objectifs(), ceintures()]);
  const actifs = tous.filter((o) => o.statut === "actif").length;
  return (
    <>
      <header><h1>Mes objectifs</h1><p className="text-doux">{actifs} sur 3 actifs</p></header>
      <OngletsObjectifs ici="programmes" />
      {!tous.length && <p>Tu n'as pas encore d'objectif. Le premier se crée en 3 minutes.</p>}
      {GROUPES.map(([statut, titre]) => {
        const liste = tous.filter((o) => o.statut === statut);
        return liste.length > 0 && (
          <section key={statut} className="flex flex-col gap-3">
            <h2>{titre}</h2>
            <ul className="large grid gap-3 lg:grid-cols-2">{liste.map((o) => (
              <li key={o.id}><Link href={`/objectifs/${o.id}`} className="carte flex items-center gap-4">
                <span className="grid size-13 shrink-0 place-items-center rounded-2xl text-2xl" style={{ background: COULEURS[o.couleur] }} aria-hidden="true">{o.icone}</span>
                <span className="min-w-0"><strong className="block">{o.nom}</strong><span className="text-sm text-doux">{o.date_cible ? `Pour le ${dire(o.date_cible, true)}` : "Sans date"}</span>
                  <span className="mt-1 flex items-center gap-2 text-sm"><span className="h-2.5 w-8 rounded-sm border border-doux" style={{ background: CEINTURES[niveau.get(o.id) ?? 0].couleur }} aria-hidden="true" />Ceinture {CEINTURES[niveau.get(o.id) ?? 0].nom}</span></span>
              </Link></li>))}</ul>
          </section>
        );
      })}
      <Link className="btn" href="/demarrage">Nouvel objectif</Link>
    </>
  );
}
