import Link from "next/link";
import { nomCeinture } from "@/components/Ceinture";
import { Couleurs } from "@/components/Couleurs";
import { VersCeinture } from "@/components/Parcours";
import { calculerCeinture, detaillerCeintures } from "@/domain/progression/ceintures";
import { serieDeTous } from "@/domain/progression/evolution";
import { objectif, suivis } from "@/server/lecture";
import { moi } from "@/server/supabase";

/** Ce que la personne construit jour après jour : sa série, tous objectifs réunis, et la prochaine ceinture de celui-ci. Uniquement de vrais chiffres. */
export async function Elan({ id }: { id: string }) {
  const [{ jour }, o, tous] = await Promise.all([moi(), objectif(id), suivis()]);
  if (!o) return null;
  const e = serieDeTous(tous, jour), c = calculerCeinture(o.etapes, o.missions, o.ceintures.at(-1)?.niveau);
  const etat = e.etat(jour);
  return (
    <section className="carte arrive flex flex-col gap-5" aria-label="Ton élan">
      <div className="flex items-center gap-4">
        {e.serie ? <p className="text-5xl leading-none font-extrabold tracking-tight tabular-nums text-vent">{e.serie}</p>
          : <p className="grid size-13 shrink-0 place-items-center rounded-full border-2 border-dashed border-vent text-2xl font-extrabold text-vent" aria-hidden="true">1</p>}
        <div className="min-w-0"><h2>{e.serie > 1 ? "jours actifs de suite" : e.serie ? "jour actif : c'est parti" : "Ta série commence ici"}</h2>
          <p className="text-sm text-doux">{!e.serie ? "Une mission faite, et ton compteur démarre." : etat === "prevu" ? "Ta mission du jour la fait grandir." : e.serie > 1 && e.serie >= e.record ? "C'est ton record !" : `Ton record : ${e.record}`}</p></div>
      </div>
      <div className="flex flex-col gap-4 border-t border-trait pt-4">
        <h3 className="text-sm font-semibold text-doux">{nomCeinture(c.niveau, c.barrettes)}</h3>
        <VersCeinture etat={c} missions={o.missions} jour={jour} objectif={o.id} />
        <Couleurs key={o.id} fiches={detaillerCeintures(c, o.etapes, o.missions, o.ceintures)} jour={jour} />
        <Link href={`/evolution?objectif=${o.id}#parcours`} className="btn-texte -mb-2 self-center">Voir tout mon parcours</Link>
      </div>
    </section>
  );
}
