"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { retirerAttente, terminerOuGarder, useAttente } from "@/components/attente";
import { Message } from "@/components/Message";
import { dire, duree } from "@/domain/dates";
import { alleger } from "@/domain/planification/alleger";
import { annulerMission, rattraper, reporter, reprendreDoucement } from "@/server/actions";
import type { Mission } from "@/server/types";

export function LigneMission({ mission: m, objectif, unite, premiere }: { mission: Mission; objectif: string; unite: string | null; premiere: boolean }) {
  const [occupe, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string>();
  const enAttente = useAttente().some((x) => x.id === m.id);
  const faite = m.statut === "faite" || enAttente;
  const cocher = () => demarrer(async () => {
    if (enAttente && m.statut !== "faite") return retirerAttente([m.id]);
    const r = faite ? await annulerMission(m.id).catch(() => ({ erreur: "Pas de connexion. Réessaie dans un instant." })) : await terminerOuGarder({ id: m.id, minutes: m.minutes, quantite: m.quantite, difficulte: null, note: "" });
    setErreur(r.erreur);
  });
  // Pendant l'envoi, la case montre déjà le résultat attendu.
  const cochee = occupe ? !faite : faite;
  return (
    <li className="carte flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <button onClick={cocher} disabled={occupe} aria-pressed={cochee} aria-label={`${cochee ? "Décocher" : "Cocher"} : ${m.titre}`}
          className="-m-2 grid size-14 shrink-0 place-items-center disabled:opacity-100">
          <span className={`grid size-9 place-items-center rounded-full border-2 text-lg font-extrabold ${cochee ? "arrive border-vent bg-vent text-sur" : "border-doux"}`}>{cochee && "✓"}</span>
        </button>
        <Link href={`/seance/${m.id}`} className="min-w-0 flex-1 py-1">
          <h3 className={cochee ? "text-doux line-through" : ""}>{m.titre}</h3>
          <p className="text-sm text-doux">{objectif} · {duree(m.minutes)}{m.quantite && ` · ${m.quantite} ${unite ?? ""}`}</p>
        </Link>
      </div>
      {premiere && !cochee && <Link href={`/seance/${m.id}`} className="btn">Commencer</Link>}
      {erreur && <Message retour={{ erreur }} />}
    </li>
  );
}

export function Rattrapage({ id, objectif, nombre, fin, finDecalage, finRepartition, absence, discret }: {
  id: string; objectif: string; nombre: number; fin: string; finDecalage: string; finRepartition: string | null; absence: boolean; discret?: boolean;
}) {
  const [occupe, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string>();
  const lancer = (mode: "decaler" | "repartir") => demarrer(async () => setErreur((await rattraper(id, mode)).erreur));
  return (
    <section className={`carte flex flex-col gap-3 ${discret ? "" : "border-2 border-vent"}`}>
      <div><p className="text-sm text-doux">{objectif}</p><h2>{nombre > 1 ? `${nombre} missions t'attendent` : "Une mission t'attend"}</h2></div>
      {absence && <>
        <button className="btn" disabled={occupe} onClick={() => demarrer(async () => setErreur((await reprendreDoucement(id)).erreur))}>Reprendre avec 12 minutes</button>
        <p className="text-sm text-doux">Une seule petite mission aujourd'hui. Ton programme reprend au prochain jour prévu.</p></>}
      <button className={absence || discret ? "btn-bord" : "btn"} disabled={occupe} onClick={() => lancer("decaler")}>Décaler la suite</button>
      <p className="text-sm text-doux">{finDecalage > fin ? `Ton programme finira le ${dire(finDecalage, true)}, au lieu du ${dire(fin, true)}.` : "La date de fin ne change pas."}</p>
      {finRepartition ? <>
        <button className="btn-bord" disabled={occupe} onClick={() => lancer("repartir")}>Répartir le retard</button>
        <p className="text-sm text-doux">Le retard se glisse dans tes places libres jusqu'au {dire(finRepartition, true)}. Le reste ne bouge pas.</p>
      </> : <p className="text-sm text-doux">Tes prochains jours sont déjà remplis : répartir le retard dépasserait ton temps par jour.</p>}
      {erreur && <Message retour={{ erreur }} />}
    </section>
  );
}

export function MoinsDeTemps({ missions }: { missions: { id: string; titre: string; minutes: number }[] }) {
  const [ouvert, setOuvert] = useState(false);
  const [minutes, setMinutes] = useState<number>();
  const [occupe, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string>();
  if (!ouvert) return <button className="btn-bord" onClick={() => setOuvert(true)}>J'ai moins de temps aujourd'hui</button>;
  const choix = minutes === undefined ? null : alleger(missions, minutes);
  return (
    <section className="carte flex flex-col gap-3">
      <fieldset><legend className="etiquette">Combien de temps as-tu ?</legend>
        <div className="grid grid-cols-4 gap-2">{[0, 10, 20, 30, 45, 60, 90, 120].map((m) =>
          <label key={m} className="choix px-1"><input type="radio" name="dispo" className="sr-only" checked={minutes === m} onChange={() => setMinutes(m)} />{m ? duree(m) : "Aucun"}</label>)}</div>
      </fieldset>
      {choix && (choix.reporter.length ? <>
        <div><h3>À reporter</h3><ul className="list-disc pl-5">{choix.reporter.map((m) => <li key={m.id}>{m.titre} ({duree(m.minutes)})</li>)}</ul></div>
        {choix.garder.length > 0 && <div><h3>À garder</h3><ul className="list-disc pl-5">{choix.garder.map((m) => <li key={m.id}>{m.titre} ({duree(m.minutes)})</li>)}</ul></div>}
        <button className="btn" disabled={occupe} onClick={() => demarrer(async () => { const r = await reporter(minutes!); if (r.erreur) setErreur(r.erreur); else { setOuvert(false); setMinutes(undefined); } })}>{occupe ? "Un instant…" : "Reporter au prochain jour prévu"}</button>
      </> : <p>Tout tient dans ce temps. Rien à reporter !</p>)}
      <Message retour={{ erreur }} />
      <button className="btn-texte" onClick={() => setOuvert(false)}>Fermer</button>
    </section>
  );
}
