import Link from "next/link";
import { Ceinture, nomCeinture, Prochaine } from "@/components/Ceinture";
import { calculerCeinture } from "@/domain/progression/ceintures";
import { calculerEvolution } from "@/domain/progression/evolution";
import { historique, objectif } from "@/server/lecture";
import { moi } from "@/server/supabase";

/** Ce que la personne construit jour après jour : sa série et sa prochaine ceinture. Uniquement de vrais chiffres. */
export async function Elan({ id }: { id: string }) {
  const [{ jour }, o, h] = await Promise.all([moi(), objectif(id), historique(id)]);
  if (!o) return null;
  const e = calculerEvolution({ ...o, ...h, jour }), c = calculerCeinture(o.etapes, o.missions, o.ceintures.at(-1)?.niveau);
  const etat = e.etat(jour);
  return (
    <section className="carte arrive flex flex-col gap-5" aria-label="Ton élan">
      <div className="flex items-center gap-4">
        {e.serie ? <p className="text-5xl leading-none font-extrabold tracking-tight tabular-nums text-vent">{e.serie}</p>
          : <p className="grid size-13 shrink-0 place-items-center rounded-full border-2 border-dashed border-vent text-2xl font-extrabold text-vent" aria-hidden="true">1</p>}
        <div className="min-w-0"><h2>{e.serie > 1 ? "jours actifs de suite" : e.serie ? "jour actif : c'est parti" : "Ta série commence ici"}</h2>
          <p className="text-sm text-doux">{!e.serie ? "Une mission faite, et ton compteur démarre." : etat === "prevu" ? "Ta mission du jour la fait grandir." : e.serie > 1 && e.serie >= e.record ? "C'est ton record !" : `Ton record : ${e.record}`}</p></div>
      </div>
      <Link href={`/evolution?objectif=${o.id}`} className="-mx-2 rounded-2xl px-2 pt-1 pb-2">
        <h3>{nomCeinture(c.niveau, c.barrettes)}</h3>
        <Ceinture niveau={c.niveau} barrettes={c.barrettes} pct={e.pct} />
        <div className="text-sm text-doux wrap-anywhere"><Prochaine etat={c} /></div>
      </Link>
    </section>
  );
}
