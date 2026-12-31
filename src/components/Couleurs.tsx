"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { dire, duree, type Jour } from "@/domain/dates";
import { presenter } from "@/domain/motivation/titre";
import { CEINTURES, type FicheCeinture } from "@/domain/progression/ceintures";

/** Toutes les couleurs de l'objectif. Toucher une couleur montre ce qu'il faut faire pour la gagner. */
export function Couleurs({ fiches, jour, actif = true }: { fiches: FicheCeinture[]; jour: Jour; actif?: boolean }) {
  const [choix, setChoix] = useState<number>(), id = useId(), f = fiches.find((x) => x.niveau === choix);
  return (
    <div className="flex flex-col gap-2">
      <ol className="flex items-center" aria-label="Les ceintures de cet objectif">{fiches.map((x, i) => (
        <li key={x.niveau} className={`flex items-center ${i ? "min-w-0 flex-1" : ""}`}>
          {i > 0 && <span aria-hidden="true" className={`h-0.5 min-w-0 flex-1 ${x.acquise ? "bg-vent" : "bg-trait"}`} />}
          <button type="button" aria-expanded={choix === x.niveau} aria-controls={id} onClick={() => setChoix(choix === x.niveau ? undefined : x.niveau)} className="group grid h-12 w-9 shrink-0 place-items-center">
            <span aria-hidden="true" className={`grid place-items-center rounded-full border-2 transition-transform duration-300 group-hover:scale-115 group-active:scale-90 ${x.ici ? "size-8 border-vent" : `size-6 ${x.acquise ? "border-encre" : "border-dashed border-doux"}`} ${choix === x.niveau ? "scale-125 outline-2 outline-offset-2 outline-vent" : ""}`}
              style={{ background: x.acquise ? CEINTURES[x.niveau].couleur : `color-mix(in srgb, ${CEINTURES[x.niveau].couleur} 75%, transparent)` }} />
            <span className="sr-only">Ceinture {CEINTURES[x.niveau].nom} : {x.ici ? "tu es ici" : x.acquise ? "gagnée" : "à gagner"}</span>
          </button>
        </li>))}</ol>
      <div id={id}>{f ? <Fiche key={f.niveau} f={f} jour={jour} actif={actif} /> : <p className="text-center text-sm text-doux">Touche une couleur pour voir comment la gagner.</p>}</div>
    </div>
  );
}

function Fiche({ f, jour, actif }: { f: FicheCeinture; jour: Jour; actif: boolean }) {
  const { nom, couleur } = CEINTURES[f.niveau], reste = f.etapes.filter((e) => !e.gagnee);
  return (
    <div className="arrive flex flex-col gap-3 rounded-2xl border-t-4 bg-teinte p-4 wrap-anywhere" style={{ borderColor: couleur }}>
      <div><h4 className="text-lg font-bold">Ceinture {nom}</h4>
        <p className="text-sm">{!f.niveau ? "Le départ : tout le monde commence ici." : f.acquise ? `Gagnée${f.obtenue ? ` le ${dire(f.obtenue, true)}` : ""}. Elle est à toi pour toujours.` : f.avant ? `D'abord, ${f.avant > 1 ? `les ${f.avant} étapes précédentes` : "l'étape précédente"}. Ensuite :` : "Voici ce qu'il te reste à faire :"}</p></div>
      {f.acquise && reste.length > 0 && f.niveau > 0 && <p className="text-sm font-semibold">Tu peux encore y ajouter :</p>}
      {reste.map((e, i) => (
        <section key={e.id} className="flex flex-col gap-1.5">
          <h5 className="font-bold">{e.titre}{(f.acquise || i > 0) && f.niveau > 0 && <span className="font-normal text-doux"> · une barrette</span>}</h5>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
            {e.manque > 0 && <li>Fais encore <strong>{duree(e.manque)}</strong> de missions{e.nombre > 0 && `, soit ${e.nombre} ${e.nombre > 1 ? "missions" : "mission"}`}{actif && e.date && e.date >= jour && ` (prévu pour le ${dire(e.date)})`}.</li>}
            {e.requis > 0 && !e.manque && <li>Missions faites : bravo !</li>}
            {e.validee ? <li>Étape déjà validée.</li> : <li>Prouve que tu sais le faire{e.critere && <> : «&nbsp;{e.critere}&nbsp;»</>}</li>}
          </ul>
          {actif && !f.avant && e.missions.length > 0 && <div className="mt-1 flex flex-col gap-2"><p className="text-sm font-semibold">Tes prochaines missions</p>
            {e.missions.map((m) => <Link key={m.id} href={`/seance/${m.id}`} className="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-plein px-4 py-2 text-sm font-semibold"><span className="line-clamp-2 min-w-0">{presenter(m.titre).titre}</span><span className="shrink-0 text-doux">{duree(m.minutes)}</span></Link>)}</div>}
        </section>))}
    </div>
  );
}
