import type { Metadata } from "next";
import Link from "next/link";
import { Onglets } from "@/components/Onglets";
import { dire, duree } from "@/domain/dates";
import { FENETRES, type Fenetre } from "@/domain/productivite/statistiques";
import { statistiques } from "@/server/lecture-productivite";
import { monOffre } from "@/server/lecture-offre";
import { OngletsEvolution } from "../evolution/Onglets";
import { Avancement } from "../projets/Etiquettes";
import { Barres, type Barre } from "./Barres";

export const metadata: Metadata = { title: "Statistiques" };

export default async function Statistiques({ searchParams }: { searchParams: Promise<{ par?: string | string[] }> }) {
  const [{ par }, { offre }] = await Promise.all([searchParams, monOffre()]);
  const f: Fenetre = par === "mois" && offre.stats_longues ? "mois" : "semaines", { s, projets, cibles, retardMissions, retardTaches } = await statistiques(f);
  const nomme = (debut: string) => {
    const mois = (month: "long" | "narrow") => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month, ...(month === "long" && { year: "numeric" }) }).format(new Date(`${debut}T00:00:00Z`));
    return f === "mois" ? { court: mois("narrow"), long: mois("long") } : { court: `${Number(debut.slice(8))}/${Number(debut.slice(5, 7))}`, long: `semaine du ${dire(debut, true)}` };
  };
  const barres = (a: "travail" | "missions", b: "concentration" | "taches"): Barre[] => s.barres.map((x) => ({ cle: x.debut, ...nomme(x.debut), valeurs: [x[a], x[b]] }));
  const textes = (l: Barre[], ecrire: (n: number) => string) => Object.fromEntries(l.flatMap((x) => [...x.valeurs, x.valeurs[0] + x.valeurs[1]]).map((n) => [n, ecrire(n)]));
  const temps = barres("travail", "concentration"), fait = barres("missions", "taches"), passees = cibles.flatMap((c) => c.etat.passees), retard = retardMissions + retardTaches;
  const chiffres: [string, string, string][] = [
    [duree(s.travail + s.concentration), "de travail", `Jours actifs : ${s.actifs}`], [duree(s.concentration), "de concentration libre", `Séances : ${s.seances}`],
    [String(s.missions + s.taches), "missions et tâches terminées", `Missions : ${s.missions} · Tâches : ${s.taches}`],
    [s.realisation === null ? "–" : `${s.realisation}\u00a0%`, "de réalisation", s.realisation === null ? "Rien n'était encore prévu" : `${s.tenues} sur ${s.prevues} prévues`],
  ];
  return (
    <div className="large flex flex-col gap-4">
      <h1>Évolution</h1>
      <OngletsEvolution ici="ensemble" />
      <nav aria-label="Période"><ul className="flex flex-wrap gap-2">{(Object.keys(FENETRES) as Fenetre[]).filter((x) => x === "semaines" || offre.stats_longues).map((x) => <li key={x}><Link scroll={false} href={`/statistiques${x === "mois" ? "?par=mois" : ""}`} aria-current={x === f ? "true" : undefined}
        className={`flex min-h-11 items-center rounded-2xl border px-4 ${x === f ? "border-vent bg-vent font-bold text-sur" : "border-doux bg-plein"}`}>{FENETRES[x].nom}</Link></li>)}
        {!offre.stats_longues && <li><Link className="btn-texte" href="/offre">Voir sur 12 mois avec une autre offre</Link></li>}</ul></nav>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{chiffres.map(([v, nom, detail]) => (
        <div key={nom} className="carte flex flex-col"><dt className="order-2">{nom}<span className="block text-sm text-doux">{detail}</span></dt><dd className="text-2xl font-bold tracking-tight">{v}</dd></div>))}</dl>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        <Barres key={`t${f}`} titre="Temps de travail" series={["Missions", "Concentration libre"]} barres={temps} dire={textes(temps, duree)} vide="Termine une mission ou une séance libre : ta première barre apparaîtra ici." />
        <Barres key={`f${f}`} titre="Ce que j'ai terminé" series={["Missions", "Tâches"]} barres={fait} dire={textes(fait, String)} vide="Ta première mission ou tâche terminée s'affichera ici." />
        <section className="carte flex flex-col gap-3"><h2>Projets actifs</h2>
          {projets.length ? <ul className="flex flex-col gap-4">{projets.map((p) => <li key={p.id}><Link href={`/projets/${p.id}`} className="flex flex-col gap-1"><span className="font-semibold wrap-anywhere">{p.icone} {p.nom}</span><Avancement part={p.resume?.progression ?? 0} nom={p.nom} /></Link></li>)}</ul>
            : <p>Aucun projet actif. <Link className="font-semibold text-vent underline underline-offset-4" href="/projets/nouveau">Créer un projet</Link></p>}</section>
        <div className="flex flex-col gap-4">
          <section className="carte flex flex-col gap-2"><h2>Retards en ce moment</h2>
            {retard ? <><p>{retardMissions > 0 && <>Missions : <strong>{retardMissions}</strong>. </>}{retardTaches > 0 && <>Tâches : <strong>{retardTaches}</strong>.</>}</p><Link className="btn-texte self-start px-0" href="/">Reprendre en douceur</Link></> : <p>Aucun retard. Tout est à jour.</p>}</section>
          <section className="carte flex flex-col gap-2"><h2>Cibles chiffrées</h2>
            {cibles.length ? <><p>Atteintes en ce moment : <strong>{cibles.filter((c) => c.etat.atteinte).length}</strong> sur {cibles.length}.{passees.length > 0 && <> Périodes passées réussies : <strong>{passees.filter((p) => p.atteinte).length}</strong> sur {passees.length}.</>}</p><Link className="btn-texte self-start px-0" href="/objectifs/cibles">Voir mes cibles</Link></>
              : <p>Aucune cible. <Link className="font-semibold text-vent underline underline-offset-4" href="/objectifs/cibles/nouvelle">En créer une</Link></p>}</section>
        </div>
      </div>
      <details className="carte"><summary className="font-bold">Comment c'est calculé ?</summary><ul className="mt-3 flex list-disc flex-col gap-2 pl-5">
        <li>Temps de travail : le temps noté à la fin de chaque mission et de chaque séance libre. Le temps saisi à la main dans une tâche n'a pas de date : il n'est pas compté ici.</li>
        <li>Réalisation : les missions et tâches prévues jusqu'à hier, et la part qui est faite, même en retard. Une mission décalée après son jour compte comme non tenue ce jour-là.</li>
        <li>Projets : la moyenne de leurs tâches, comme dans la page du projet.</li></ul></details>
    </div>
  );
}
