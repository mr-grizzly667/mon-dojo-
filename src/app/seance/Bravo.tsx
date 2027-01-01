"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Anneau } from "@/components/Anneau";
import { BarreCeinture, Noeud } from "@/components/BarreCeinture";
import { Kaze } from "@/components/Kaze";
import { Petales } from "@/components/Petales";
import { dire, duree } from "@/domain/dates";
import { CEINTURES } from "@/domain/progression/ceintures";
import { voirReussite, type Suite } from "@/server/reussite";
import { RappelDemain } from "./RappelDemain";

/** L'écran qui récompense l'effort, et montre tout de suite la suite. */
export function Bravo({ mission, points, extreme, faites, suivantes, attente }: { mission: string; points: number; extreme: boolean; faites: number; suivantes: { id: string; titre: string; minutes: number }[]; attente: boolean }) {
  const titre = useRef<HTMLHeadingElement>(null), suite = suivantes[0], total = faites + suivantes.length;
  const [r, setR] = useState<Suite | null>(null);
  useEffect(() => { scrollTo(0, 0); titre.current?.focus({ preventScroll: true }); }, []);
  // Sans réseau, la fête reste simple : aucun chiffre deviné.
  useEffect(() => { if (!attente) voirReussite(mission).then(setR).catch(() => {}); }, [mission, attente]);
  return (
    <>
      <Petales />
      <section className={`carte arrive flex flex-col items-center gap-4 py-6 text-center ${r ? "" : "my-auto"}`}>
        <Anneau part={faites / total} className="w-40"><Kaze className="size-20" /></Anneau>
        <div><h2 ref={titre} tabIndex={-1} className="text-2xl outline-none">{suite ? "Mission réussie !" : "Journée gagnée !"}</h2>
          <p className="text-doux">{suite ? `Encore ${suivantes.length > 1 ? `${suivantes.length} missions` : "une mission"} aujourd'hui.` : "Tu as fini tout ce qui était prévu aujourd'hui."}</p></div>
        <div className="flex flex-wrap justify-center gap-2 text-lg font-bold">
          <p className="rounded-full bg-teinte px-5 py-2">+{points} {points > 1 ? "points" : "point"}</p>
          {r && r.serie.apres > 0 && <p className="arrive rounded-full bg-teinte px-5 py-2">{r.serie.apres > r.serie.avant && r.serie.apres > 1 && <span className="font-normal text-doux">{r.serie.avant} <span aria-hidden="true">→</span><span className="sr-only">puis</span> </span>}{r.serie.apres} {r.serie.apres > 1 ? "jours de suite" : "jour : ta série démarre"}</p>}
        </div>
        {extreme && <p className="font-semibold">🔥 Mode Extrême tenu : points doublés !</p>}
        {attente && <p className="text-sm text-doux">C'est gardé sur ton appareil. L'envoi se fera au retour du réseau.</p>}
      </section>
      {r && <Avancee r={r} />}
      {suite && <Link className="btn min-h-16 flex-col" href={`/seance/${suite.id}`}>Continuer sur ma lancée<span className="line-clamp-1 text-sm font-semibold">{suite.titre} · {duree(suite.minutes)}</span></Link>}
      {!suite && r?.prochaine && <section className="carte arrive"><p className="text-sm text-doux">{r.prochaine.demain ? "Demain" : `Prochaine mission, ${dire(r.prochaine.date)}`}</p><p className="font-bold wrap-anywhere">{r.prochaine.titre} <span className="font-normal text-doux">· {duree(r.prochaine.minutes)}</span></p></section>}
      {!suite && r?.prochaine && r.rappel && <RappelDemain objectif={r.objectif} cle={r.rappel} demain={r.prochaine.demain} />}
      <Link className={suite || (r?.rappel && r.prochaine) ? "btn-bord" : "btn"} href="/">Retour au dojo</Link>
    </>
  );
}

/** Kaze repart d'où il était, et avance jusqu'où cette mission l'a mené. */
function Avancee({ r }: { r: Suite }) {
  const v = r.vers, quoi = v && (v.barrette ? "ta barrette" : `la ceinture ${CEINTURES[v.niveau].nom}`);
  return (
    <section className="carte arrive flex flex-col gap-3" aria-label="Vers ta prochaine ceinture">
      {r.nouvelle && <div className="flex items-center gap-4"><span className="appel"><Noeud niveau={r.niveau} className="w-20" /></span><p className="text-lg font-bold">Ceinture {CEINTURES[r.niveau].nom} gagnée !</p></div>}
      {v ? <><p className="text-lg leading-snug font-bold wrap-anywhere">{v.manque ? <>Plus que <span className="text-vent">{duree(v.manque)}</span> de missions pour {quoi}</> : <>Plus qu'à valider l'étape pour {quoi}&nbsp;!</>}</p>
        <BarreCeinture de={r.niveau} vers={v.niveau} part={v.apres} depart={v.avant} nom={`Missions faites pour ${quoi}`} />
        {!v.manque && <Link className="btn-bord" href={`/objectifs/${r.objectif}`}>Valider mon étape</Link>}</>
        : <p className="font-semibold">Tu as toutes les ceintures de cet objectif. Respect !</p>}
    </section>
  );
}
