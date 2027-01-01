import type { Metadata } from "next";
import Link from "next/link";
import { absent } from "@/domain/motivation/absence";
import { nomCeinture } from "@/components/Ceinture";
import { Couleurs } from "@/components/Couleurs";
import { Parcours, VersCeinture } from "@/components/Parcours";
import { ajouterJours, dire, duree, ecartJours } from "@/domain/dates";
import { calculerCeinture, detaillerCeintures } from "@/domain/progression/ceintures";
import { BONUS_SERIE, calculerEvolution, joursDuMois, moisVoisin, type EtatJour } from "@/domain/progression/evolution";
import { historique, objectif, objectifs } from "@/server/lecture";
import { moi } from "@/server/supabase";
import { OngletsEvolution } from "./Onglets";

export const metadata: Metadata = { title: "Évolution" };

const ETATS: Record<EtatJour, { nom: string; signe: string; style: string }> = {
  fait: { nom: "Fait", signe: "✓", style: "bg-vent font-bold text-sur" },
  joker: { nom: "Joker", signe: "★", style: "bg-soleil font-bold text-[#141d35]" },
  manque: { nom: "Pas fait", signe: "–", style: "border-2 border-doux" },
  prevu: { nom: "Prévu", signe: "○", style: "border-2 border-vent" },
  pause: { nom: "Pause ou fin", signe: "‖", style: "bg-teinte" },
  repos: { nom: "Repos", signe: "", style: "text-doux" },
};
const TITRES = { pause: "Objectif en pause", atteint: "Objectif atteint !", abandonne: "Objectif arrêté" };
const court = (j: string) => `${Number(j.slice(8))}/${Number(j.slice(5, 7))}`;

export default async function Evolution({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ jour }, tous, q] = await Promise.all([moi(), objectifs(), searchParams]);
  if (!tous.length) return <><h1>Évolution</h1><OngletsEvolution ici="objectif" /><p>Crée ton premier objectif : tes progrès s'afficheront ici.</p><Link className="btn" href="/demarrage">Créer mon objectif</Link></>;
  const base = tous.find((o) => o.id === q.objectif) ?? tous.find((o) => o.statut === "actif") ?? tous[0];
  const [o, h] = await Promise.all([objectif(base.id), historique(base.id)]);
  if (!o) return <><h1>Évolution</h1><p>Cet objectif n'existe plus.</p></>;

  const e = calculerEvolution({ ...o, ...h, jour });
  const ceinture = calculerCeinture(o.etapes, o.missions, o.ceintures.at(-1)?.niveau);
  const seance = o.horaire[0]?.minutes || 30, n = Math.ceil(Math.abs(e.ecart) / seance), s = n > 1 ? "séances" : "séance";
  const pause = o.statut === "actif" && e.ecart < 0 && absent(o.missions, jour); // après une pause, pas de compte en grand titre
  const titre = o.statut !== "actif" ? TITRES[o.statut] : !e.ecart ? "Tu es à jour" : e.ecart > 0 ? `${n} ${s} d'avance` : pause ? "Ton chemin t'attend" : `${n} ${s} à rattraper`;
  const depasse = o.statut === "actif" && o.date_cible && e.finPrevue && e.finPrevue > o.date_cible ? ecartJours(o.date_cible, e.finPrevue) : 0;
  const mois = typeof q.mois === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(q.mois) ? q.mois : jour.slice(0, 7);
  const lien = (m: string) => `/evolution?objectif=${o.id}&mois=${m}`;
  const nomMois = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${mois}-01T00:00:00Z`));
  const jours = joursDuMois(mois), presents = [...new Set(jours.flatMap((d) => (d ? e.etat(d) : [])))];
  const max = Math.max(1, ...e.semaines.map((x) => x.minutes));

  return (
    <>
      <OngletsEvolution ici="objectif" />
      <header><p className="text-doux">{o.icone} {o.nom}</p><h1>{titre}</h1></header>
      {tous.length > 1 && (
        <nav aria-label="Choisir un objectif"><ul className="flex flex-wrap gap-2">{tous.map((x) => (
          <li key={x.id} className="max-w-full"><Link href={`/evolution?objectif=${x.id}`} aria-current={x.id === o.id ? "true" : undefined}
            className={`flex min-h-12 items-center rounded-2xl border px-4 py-2 ${x.id === o.id ? "border-vent bg-vent font-bold text-sur" : "border-doux bg-plein"}`}><span className="truncate">{x.icone} {x.nom}</span></Link></li>))}</ul></nav>
      )}
      {pause && <p>Rien n'est perdu. Ton programme a {n} {s} de décalage : il se remet en ordre quand tu reprends.</p>}
      {o.statut === "actif" && e.ecart < 0 && <Link className="btn-bord" href="/">Reprendre en douceur</Link>}
      {depasse > 0 && <p className="rounded-2xl bg-teinte px-4 py-3">Ton programme finit le {dire(e.finPrevue!, true)}, soit {depasse} {depasse > 1 ? "jours" : "jour"} après ta date. Tu peux changer ta date ou ton rythme. <Link className="font-semibold underline" href={`/objectifs/${o.id}/modifier`}>Modifier</Link></p>}

      <div className="large flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6"><div className="flex min-w-0 flex-col gap-4">
      <section className="carte flex flex-col gap-4"><h2>{nomCeinture(ceinture.niveau, ceinture.barrettes)}</h2>
        <VersCeinture etat={ceinture} missions={o.missions} jour={jour} objectif={o.id} actif={o.statut === "actif"} />
        <Couleurs key={o.id} fiches={detaillerCeintures(ceinture, o.etapes, o.missions, o.ceintures)} jour={jour} actif={o.statut === "actif"} /></section>
      <Parcours etat={ceinture} missions={o.missions} jour={jour} obtenues={o.ceintures} actif={o.statut === "actif"} />

      </div><div className="flex min-w-0 flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3">
        {[[e.serie, e.serie > 1 ? "jours actifs de suite" : "jour actif de suite", tous.length > 1 ? `Sur cet objectif. Record : ${e.record}` : `Record : ${e.record}`], [`${e.pct}\u00a0%`, "du programme", `${duree(e.fait)} sur ${duree(e.prevu)}`],
          [duree(e.travail), "de travail réel", `Missions : ${e.faites}`], [e.xp, "points (XP)", `Dont régularité : ${e.bonus}${e.extreme ? `, Mode Extrême : ${e.extreme}` : ""}`]].map(([v, nom, detail]) => (
          <div key={nom} className="carte flex flex-col"><dt className="order-2">{nom}<span className="block text-sm text-doux">{detail}</span></dt><dd className="text-2xl font-extrabold tracking-tight">{v}</dd></div>))}
      </dl>

      {o.statut === "actif" && <section className="carte"><h2>{e.jokerUtilise ? "★ Joker utilisé cette semaine" : "★ Un joker en réserve"}</h2>
        <p className="text-doux">{e.jokerUtilise ? "Il a protégé ta série. Un nouveau joker arrive lundi." : "Si tu manques un jour cette semaine, il protège ta série tout seul."}</p></section>}

      <section className="carte flex flex-col gap-3" aria-label={`Activité en ${nomMois}`}>
        <div className="flex items-center justify-between">
          <Link scroll={false} className="grid size-12 place-items-center rounded-2xl border-2 border-vent font-bold text-vent" aria-label="Mois précédent" href={lien(moisVoisin(mois, -1))}>←</Link>
          <h2 className="first-letter:uppercase">{nomMois}</h2>
          <Link scroll={false} className="grid size-12 place-items-center rounded-2xl border-2 border-vent font-bold text-vent" aria-label="Mois suivant" href={lien(moisVoisin(mois, 1))}>→</Link>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-sm text-doux" aria-hidden="true">{[..."LMMJVSD"].map((l, i) => <span key={i}>{l}</span>)}</div>
        <ol className="grid grid-cols-7 gap-1">{jours.map((d, i) => {
          if (!d) return <li key={i} aria-hidden="true" />;
          const x = ETATS[e.etat(d)];
          return <li key={d} title={`${dire(d)} : ${x.nom}`} aria-label={`${dire(d)} : ${x.nom}${d === jour ? ", aujourd'hui" : ""}`}
            className={`flex aspect-square flex-col items-center justify-center rounded-lg text-sm leading-tight ${x.style} ${d === jour ? "outline-2 outline-offset-1 outline-encre" : ""}`}><span>{Number(d.slice(8))}</span><span className="h-3 text-xs leading-3">{x.signe}</span></li>;
        })}</ol>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-doux" aria-label="Légende">{presents.filter((x) => x !== "repos").map((x) => <li key={x}>{ETATS[x].signe} {ETATS[x].nom}</li>)}<li>Sans signe : rien de prévu</li></ul>
      </section>

      <section className="carte flex flex-col gap-3"><h2>Temps de travail par semaine</h2>
        {e.semaines.every((x) => !x.minutes) ? <p>Termine ta première mission : ta première barre apparaîtra ici.</p> : <>
          <div className="flex h-40 items-end gap-0.5 border-b border-doux" aria-hidden="true">{e.semaines.map((x, i) => (
            <div key={x.debut} title={`Semaine du ${dire(x.debut)} : ${duree(x.minutes)}`} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end">
              <span className={`text-xs whitespace-nowrap ${x.minutes && (x.minutes === max || i === 7) ? "" : "invisible group-hover:visible"}`}>{duree(x.minutes)}</span>
              <span className="w-6 rounded-t bg-vent" style={{ height: x.minutes ? `${Math.max(3, (x.minutes / max) * 85)}%` : 0 }} />
            </div>))}</div>
          <div className="-mt-2 flex gap-0.5 text-xs text-doux" aria-hidden="true">{e.semaines.map((x) => <span key={x.debut} className="min-w-0 flex-1 text-center">{court(x.debut)}</span>)}</div>
          <details><summary className="btn-texte px-0">Voir les chiffres</summary>
            <table className="w-full text-left"><thead><tr><th className="py-1">Semaine</th><th className="text-right">Temps</th></tr></thead>
              <tbody>{[...e.semaines].reverse().map((x) => <tr key={x.debut} className="border-t border-trait"><td className="py-1">Du {dire(x.debut, true)} au {dire(ajouterJours(x.debut, 6), true)}</td><td className="text-right whitespace-nowrap">{duree(x.minutes)}</td></tr>)}</tbody></table></details>
        </>}
      </section>

      </div></div>

      <Link className="btn-bord" href="/bilan">Mon bilan de la semaine</Link>
      <Link className="btn-bord" href="/carnet">Mon carnet</Link>

      <details className="carte"><summary className="font-bold">Comment c'est calculé ?</summary>
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-5">
          <li>Points : 1 par minute prévue et terminée, plus {BONUS_SERIE} pour chaque jour qui prolonge ta série.</li>
          <li>Mode Extrême : si tu tiens toute la mission sans quitter l'écran, ses points sont doublés. Deux défis par jour au maximum.</li>
          <li>Ceinture : le critère de l'étape validé, et au moins 60 % de ses missions faites. Les points seuls ne suffisent pas.</li>
          <li>Série : seuls les jours prévus comptent. Un repos ou une pause ne casse rien.</li>
          <li>Joker : il protège le premier jour manqué de chaque semaine.</li>
        </ul></details>
    </>
  );
}
