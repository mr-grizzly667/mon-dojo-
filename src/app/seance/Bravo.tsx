"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Anneau } from "@/components/Anneau";
import { Kaze } from "@/components/Kaze";
import { Petales } from "@/components/Petales";
import { duree } from "@/domain/dates";

/** L'écran qui récompense l'effort, et montre tout de suite la suite. */
export function Bravo({ points, extreme, faites, suivantes, attente }: { points: number; extreme: boolean; faites: number; suivantes: { id: string; titre: string; minutes: number }[]; attente: boolean }) {
  const titre = useRef<HTMLHeadingElement>(null), suite = suivantes[0], total = faites + suivantes.length;
  useEffect(() => { scrollTo(0, 0); titre.current?.focus(); }, []);
  return (
    <>
      <Petales />
      <section className="carte arrive my-auto flex flex-col items-center gap-4 py-8 text-center">
        <Anneau part={faites / total} className="w-48"><Kaze className="size-24" /></Anneau>
        <div><h2 ref={titre} tabIndex={-1} className="text-2xl outline-none">{suite ? "Mission réussie !" : "Journée gagnée !"}</h2>
          <p className="text-doux">{suite ? `Encore ${suivantes.length > 1 ? `${suivantes.length} missions` : "une mission"} aujourd'hui.` : "Tu as fini tout ce qui était prévu aujourd'hui."}</p></div>
        <p className="rounded-full bg-teinte px-5 py-2 text-lg font-bold">+{points} {points > 1 ? "points" : "point"}</p>
        {extreme && <p className="font-semibold">🔥 Mode Extrême tenu : points doublés !</p>}
        {attente && <p className="text-sm text-doux">C'est gardé sur ton appareil. L'envoi se fera au retour du réseau.</p>}
      </section>
      {suite && <Link className="btn min-h-16 flex-col" href={`/seance/${suite.id}`}>Continuer sur ma lancée<span className="line-clamp-1 text-sm font-semibold">{suite.titre} · {duree(suite.minutes)}</span></Link>}
      <Link className={suite ? "btn-bord" : "btn"} href="/">Retour au dojo</Link>
    </>
  );
}
