"use client";
import { useState } from "react";
import { ajouterJours, dire, duree, jourSemaine } from "@/domain/dates";
import { diviser, fusionner, modifier, suivante, supprimer, totalDuJour } from "@/domain/planification/editer";
import { minutesDuJour, type Horaire } from "@/domain/planification/horaire";
import type { MissionPlan } from "@/domain/planification/programme";

const lundi = (d: string) => ajouterJours(d, 1 - jourSemaine(d));

/** Calendrier modifiable, une semaine à la fois. */
export function Apercu({ missions, horaire, jour, fin, changer }: {
  missions: MissionPlan[]; horaire: Horaire; jour: string; fin: string | null; changer: (m: MissionPlan[]) => void;
}) {
  const [semaine, setSemaine] = useState(() => lundi(missions[0]?.date ?? jour));
  const [ouverte, setOuverte] = useState<string>();
  const [avant, setAvant] = useState<MissionPlan[]>();
  const agir = (m: MissionPlan[]) => { setAvant(missions); changer(m); };
  if (!missions.length) return <div className="carte flex flex-col gap-3"><p>Tu as retiré toutes les missions.</p>{avant && <button className="btn-bord" onClick={() => { changer(avant); setAvant(undefined); }}>Annuler la suppression</button>}</div>;

  const premiere = lundi(missions[0].date), derniere = lundi(missions.at(-1)!.date);
  const trop = [...new Set(missions.map((m) => m.date))].filter((d) => totalDuJour(missions, d) > minutesDuJour(horaire, d));
  const apres = fin ? missions.filter((m) => m.date > fin).length : 0;
  return (
    <>
      <p>{missions.length} missions, {duree(missions.reduce((s, m) => s + m.minutes, 0))}, du {dire(missions[0].date, true)} au {dire(missions.at(-1)!.date, true)}.</p>
      {trop.length > 0 && <div className="rounded-xl bg-teinte px-4 py-3">
        <p>Journées plus longues que ton temps prévu : {trop.length}.</p>
        <button className="btn-texte px-0" onClick={() => setSemaine(lundi(trop.find((d) => lundi(d) > semaine) ?? trop[0]))}>Voir la suivante</button></div>}
      {apres > 0 && <p className="rounded-xl bg-teinte px-4 py-3">Missions placées après ta date de fin : {apres}.</p>}
      <div className="flex items-center justify-between gap-2">
        <button className="btn-bord px-4" disabled={semaine <= premiere} onClick={() => setSemaine(ajouterJours(semaine, -7))} aria-label="Semaine précédente">←</button>
        <h2 aria-live="polite" className="text-center">Semaine du {dire(semaine, true)}</h2>
        <button className="btn-bord px-4" disabled={semaine >= derniere} onClick={() => setSemaine(ajouterJours(semaine, 7))} aria-label="Semaine suivante">→</button>
      </div>
      <ol className="flex flex-col gap-3">{Array.from({ length: 7 }, (_, i) => ajouterJours(semaine, i)).filter((d) => d >= jour).map((d) => {
        const liste = missions.filter((m) => m.date === d), total = totalDuJour(missions, d), prevu = minutesDuJour(horaire, d);
        return (
          <li key={d} className={`border-l-4 pl-3 ${liste.length ? "border-indigo" : "border-trait"}`}
            onDragOver={(x) => x.preventDefault()} onDrop={(x) => { x.preventDefault(); const cle = x.dataTransfer.getData("text/plain"); if (missions.some((m) => m.cle === cle && m.date !== d)) agir(modifier(missions, cle, { date: d })); }}>
            <h3 className="text-sm font-semibold text-doux first-letter:uppercase">{dire(d)}{total > 0 && ` · ${duree(total)}`}{total > prevu && prevu > 0 && <span className="text-alerte"> (tu avais prévu {duree(prevu)})</span>}{total > 0 && !prevu && <span className="text-alerte"> (jour de repos)</span>}</h3>
            {!liste.length && <p className="py-1 text-doux">{prevu ? "Libre" : "Repos"}</p>}
            <ul>{liste.map((m) => (
              <li key={m.cle} draggable={ouverte !== m.cle} onDragStart={(x) => x.dataTransfer.setData("text/plain", m.cle)}>
                <button className="flex min-h-12 w-full items-center justify-between gap-3 py-1 text-left" aria-expanded={ouverte === m.cle} onClick={() => setOuverte(ouverte === m.cle ? undefined : m.cle)}>
                  <span className="min-w-0 wrap-break-word"><strong>{m.titre}</strong><span className="block text-sm text-doux">{duree(m.minutes)}{m.estimee && ", durée estimée"}</span></span>
                  <span className="shrink-0 text-sm font-semibold text-indigo underline underline-offset-4">{ouverte === m.cle ? "Fermer" : "Modifier"}</span>
                </button>
                {ouverte === m.cle && <Edition key={m.cle} m={m} jour={jour} suite={suivante(missions, m.cle)}
                  enregistrer={(x) => { agir(modifier(missions, m.cle, x)); if (x.date) setSemaine(lundi(x.date)); setOuverte(undefined); }}
                  diviser={() => { agir(diviser(missions, m.cle)); setOuverte(undefined); }} fusionner={() => { agir(fusionner(missions, m.cle)); setOuverte(undefined); }}
                  supprimer={() => { agir(supprimer(missions, m.cle)); setOuverte(undefined); }} />}
              </li>))}</ul>
          </li>
        );
      })}</ol>
      {avant && <button className="btn-texte" onClick={() => { changer(avant); setAvant(undefined); setOuverte(undefined); }}>Annuler le dernier changement</button>}
    </>
  );
}

function Edition({ m, jour, suite, enregistrer, diviser, fusionner, supprimer }: {
  m: MissionPlan; jour: string; suite: MissionPlan | null;
  enregistrer: (x: { titre?: string; minutes?: number; date?: string }) => void; diviser: () => void; fusionner: () => void; supprimer: () => void;
}) {
  const [d, setD] = useState({ titre: m.titre, minutes: m.minutes, date: m.date });
  const [erreur, setErreur] = useState("");
  function valider() {
    if (!d.titre.trim()) return setErreur("Donne un titre à la mission.");
    if (!(d.minutes >= 1 && d.minutes <= 600)) return setErreur("Choisis une durée entre 1 et 600 minutes.");
    if (!d.date || d.date < jour) return setErreur("Choisis aujourd'hui ou une date à venir.");
    enregistrer({ ...(d.titre !== m.titre && { titre: d.titre.trim() }), ...(d.minutes !== m.minutes && { minutes: d.minutes }), ...(d.date !== m.date && { date: d.date }) });
  }
  return (
    <div className="carte arrive mb-2 flex flex-col gap-3">
      <label><span className="etiquette">Déplacer au</span><input type="date" className="champ" min={jour} value={d.date} onChange={(x) => setD({ ...d, date: x.target.value })} /></label>
      <label><span className="etiquette">Durée, en minutes</span><input type="number" inputMode="numeric" min={1} max={600} className="champ" value={d.minutes || ""} onChange={(x) => setD({ ...d, minutes: Math.round(Number(x.target.value)) })} /></label>
      <label><span className="etiquette">Titre</span><textarea className="champ" rows={2} maxLength={500} value={d.titre} onChange={(x) => setD({ ...d, titre: x.target.value })} /></label>
      {erreur && <p role="alert" className="font-semibold text-alerte">{erreur}</p>}
      <button className="btn" onClick={valider}>Enregistrer</button>
      <div className="grid grid-cols-2 gap-2">
        {m.minutes >= 2 && <button className="btn-bord px-2" onClick={diviser}>Diviser en 2</button>}
        <button className="btn-bord px-2" onClick={supprimer}>Supprimer</button>
      </div>
      {suite && <button className="btn-bord" onClick={fusionner}><span className="line-clamp-2">Fusionner avec « {suite.titre} »</span></button>}
    </div>
  );
}
