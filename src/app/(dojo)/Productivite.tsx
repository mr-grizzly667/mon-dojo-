import Link from "next/link";
import { heure, trier, type Element } from "@/domain/productivite/calendrier";
import type { CibleSuivie } from "@/server/lecture-productivite";
import { direValeur } from "./objectifs/cibles/afficher";
import { Avancement } from "./projets/Etiquettes";

/** Les événements du jour. Missions et tâches ont déjà leur place au-dessus. */
export function RendezVous({ liste }: { liste: Element[] }) {
  return (
    <section className="flex flex-col gap-2"><div className="flex items-baseline justify-between gap-3"><h2>Tes événements du jour</h2><Link className="font-semibold text-vent underline underline-offset-4" href="/calendrier">Calendrier</Link></div>
      <ul className="carte divide-y divide-trait py-1">{trier(liste).map((e) => (
        <li key={e.id}><Link href={e.href} className="flex min-h-12 items-center gap-3 py-3"><span className="w-28 shrink-0 text-sm font-bold text-vent">{e.debut && e.fin ? `${heure(e.debut)} à ${heure(e.fin)}` : "Toute la journée"}</span><span className="min-w-0 wrap-anywhere">{e.titre}</span></Link></li>))}</ul></section>
  );
}

export function ResumeCibles({ liste }: { liste: CibleSuivie[] }) {
  return (
    <section className="carte flex flex-col gap-3"><div className="flex items-baseline justify-between gap-3"><h2>Mes cibles</h2><Link className="font-semibold text-vent underline underline-offset-4" href="/objectifs/cibles">Tout voir</Link></div>
      <ul className="flex flex-col gap-3">{liste.slice(0, 3).map((c) => (
        <li key={c.id}><Link href={`/objectifs/cibles/${c.id}`} className="block"><span className="flex justify-between gap-3"><span className="min-w-0 font-semibold wrap-anywhere">{c.etat.atteinte && <><span className="text-vent" aria-hidden="true">✓ </span><span className="sr-only">Atteinte : </span></>}{c.nom}</span><span className="shrink-0 text-sm text-doux">{direValeur(c, c.etat.valeur, true)} sur {direValeur(c, c.cible)}</span></span><Avancement part={Math.floor(c.etat.part * 100)} nom={c.nom} /></Link></li>))}</ul></section>
  );
}
