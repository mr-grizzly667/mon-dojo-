import type { Metadata } from "next";
import Link from "next/link";
import { MotDuSensei } from "@/components/Kaze";
import { ajouterJours, dire, duree, ecartJours } from "@/domain/dates";
import { motDuSensei } from "@/domain/motivation/messages";
import { bilanSemaine, objectifs } from "@/server/lecture";
import { Ressenti } from "./Ressenti";

export const metadata: Metadata = { title: "Bilan de la semaine" };

export default async function Bilan() {
  const [{ semaine, bilan: b, note }, tous] = await Promise.all([bilanSemaine(), objectifs()]);
  const noms = new Map(tous.map((o) => [o.id, `${o.icone} ${o.nom}`])), ecart = b.minutes - b.avant;
  return (
    <>
      <header><p className="text-doux">Du {dire(semaine)} au {dire(ajouterJours(semaine, 6))}</p><h1>{b.minutes ? `${duree(b.minutes)} de travail` : "Une semaine calme"}</h1></header>
      <MotDuSensei>{motDuSensei(b.jours >= 3 ? "bilan_fort" : "bilan_doux", ecartJours("2026-01-05", semaine) / 7)}</MotDuSensei>
      {b.minutes > 0 && <section className="carte flex flex-col gap-3">
        <p>Jours actifs : {b.jours}. Missions terminées : {b.missions}.{b.avant > 0 && (ecart > 0 ? ` C'est ${duree(ecart)} de plus que la semaine d'avant !` : ecart === 0 ? " Autant que la semaine d'avant." : ` La semaine d'avant : ${duree(b.avant)}.`)}</p>
        <ul className="divide-y divide-trait">{b.parObjectif.map((o) => <li key={o.id} className="flex justify-between gap-3 py-2"><span className="min-w-0 wrap-anywhere">{noms.get(o.id)}</span><span className="font-bold whitespace-nowrap">{duree(o.minutes)}</span></li>)}</ul></section>}
      <Ressenti semaine={semaine} depart={note?.ressenti ?? null} note={note?.note ?? ""} objectifs={tous.filter((o) => o.statut === "actif").map((o) => ({ id: o.id, nom: o.nom }))} />
      <Link className="btn-texte" href="/">Retour à aujourd'hui</Link>
    </>
  );
}
