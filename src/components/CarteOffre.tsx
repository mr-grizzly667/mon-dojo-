import { avantages, direPrix, type Offre } from "@/domain/offre";

export function CarteOffre({ offre: o, children }: { offre: Offre; children?: React.ReactNode }) {
  return (
    <section className="carte flex h-full flex-col gap-3">
      <div><h2 className="wrap-anywhere">{o.nom}</h2><p className="text-2xl font-bold tracking-tight">{direPrix(o)}</p></div>
      <ul className="flex flex-1 flex-col gap-2">{avantages(o).map((a) => <li key={a} className="flex gap-2"><span aria-hidden="true" className="font-bold text-vent">✓</span>{a}</li>)}</ul>
      {children}
    </section>
  );
}
