"use client";
import Link from "next/link";
import { useState } from "react";
import { Anneau } from "@/components/Anneau";
import { useAttente } from "@/components/attente";
import { Kaze } from "@/components/Kaze";
import { dire, duree } from "@/domain/dates";
import { presenter } from "@/domain/motivation/titre";
import type { JourSemaine } from "@/domain/progression/semaine";

/** Sensei Kaze au centre de l'anneau du jour. Il compte aussi les missions terminées sans réseau. */
export function CadranDuJour({ missions }: { missions: { id: string; minutes: number; faite: boolean }[] }) {
  const attente = useAttente(), finies = missions.filter((m) => m.faite || attente.some((x) => x.id === m.id));
  const total = missions.reduce((t, m) => t + m.minutes, 0), fait = finies.reduce((t, m) => t + m.minutes, 0);
  return (
    <Anneau part={total ? fait / total : 0} className="w-30 shrink-0 lg:w-52">
      <Kaze className="size-14 lg:size-26" />
      <p className="absolute inset-x-0 top-[calc(100%+.4rem)] text-sm font-bold tabular-nums lg:top-[calc(100%+1.2rem)] lg:text-lg"><span className="sr-only">Missions terminées : </span>{finies.length}<span className="text-doux"><span className="sr-only"> sur </span><span aria-hidden="true">/</span>{missions.length}</span></p>
    </Anneau>
  );
}

const SIGNES = { fait: "✓", encours: "", prevu: "", passe: "", libre: "" };

/** La semaine en un coup d'œil. Toucher un jour montre ses missions. */
export function Semaine({ jours, aujourdhui }: { jours: JourSemaine[]; aujourdhui: string }) {
  const [choisi, setChoisi] = useState<string>();
  const j = jours.find((x) => x.jour === choisi), actifs = jours.filter((x) => x.faites > 0).length;
  return (
    <section className="carte flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3"><h2>Ma semaine</h2><p className="text-sm text-doux">{actifs > 1 ? `${actifs} jours actifs` : actifs ? "1 jour actif" : "Elle commence ici"}</p></div>
      <div className="grid grid-cols-7 gap-1">{jours.map((x) => {
        const ici = x.jour === choisi, n = x.missions.length;
        return (
          <button key={x.jour} aria-pressed={ici} onClick={() => setChoisi(ici ? undefined : x.jour)}
            className={`relative flex flex-col items-center gap-1.5 rounded-2xl py-2 text-sm transition-colors ${ici ? "bg-teinte font-bold" : ""}`}>
            <span className="sr-only">{`${dire(x.jour)}${x.jour === aujourdhui ? ", aujourd'hui" : ""} : ${n ? `${x.faites} ${x.faites > 1 ? "missions faites" : "mission faite"} sur ${n}` : "rien de prévu"}`}</span>
            <span className="text-doux" aria-hidden="true">{"LMMJVSD"[jours.indexOf(x)]}</span>
            <span aria-hidden="true" className={`grid size-9 place-items-center rounded-full tabular-nums ${x.etat === "fait" ? "bg-vent font-bold text-sur" : x.etat === "encours" || x.etat === "prevu" ? "border-2 border-vent" : x.etat === "passe" ? "border-2 border-dashed border-doux" : ""}`}>{SIGNES[x.etat] || Number(x.jour.slice(8))}</span>
            <span aria-hidden="true" className={`size-1.5 rounded-full ${x.jour === aujourdhui ? "bg-soleil" : ""}`} />
          </button>);
      })}</div>
      <div aria-live="polite">
        {!j ? <p className="text-sm text-doux">Touche un jour pour voir ses missions.</p> : <>
        <h3 className="first-letter:uppercase">{dire(j.jour)}</h3>
        {j.missions.length ? <ul className="divide-y divide-trait">{j.missions.map((m) => (
          <li key={m.id}><Link href={`/seance/${m.id}`} className="flex min-h-12 items-center justify-between gap-3 py-2"><span className={`min-w-0 wrap-anywhere ${m.faite ? "text-doux" : ""}`}>{m.faite && <>✓<span className="sr-only"> Faite : </span> </>}{presenter(m.titre).titre}</span><span className="text-sm whitespace-nowrap text-doux">{duree(m.minutes)}</span></Link></li>))}</ul>
          : <p className="text-doux">Rien de prévu. Le repos fait partie de l'entraînement.</p>}</>}
      </div>
    </section>
  );
}
