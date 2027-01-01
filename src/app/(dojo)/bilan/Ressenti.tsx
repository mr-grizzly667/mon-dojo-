"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Message } from "@/components/Message";
import { duree } from "@/domain/dates";
import { reglerSemaine } from "@/server/actions";
import { noterBilan } from "@/server/rappels";
import type { Retour } from "@/server/types";

const CHOIX = [["facile", "Facile"], ["juste", "Juste bien"], ["dur", "Trop dur"]] as const;
const CONSEILS = {
  facile: "Tu as de la marge. Tu peux ajouter quelques minutes par jour, ou garder ce rythme et savourer.",
  juste: "Ne change rien. Un rythme qu'on tient vaut mieux qu'un rythme qu'on admire.",
  dur: "Allège : moins de minutes par jour, ou un jour de repos en plus. Un programme plus léger que tu suis bat un gros programme abandonné.",
};

type Objectif = { id: string; nom: string } & Record<"facile" | "dur", { avant: number; apres: number } | null>;

export function Ressenti({ semaine, depart, note: noteDepart, objectifs }: { semaine: string; depart: keyof typeof CONSEILS | null; note: string; objectifs: Objectif[] }) {
  const [choix, setChoix] = useState(depart), [note, setNote] = useState(noteDepart), [retour, setRetour] = useState<Retour>({}), [fait, setFait] = useState(!!depart);
  const [occupe, demarrer] = useTransition();
  return (
    <form className="carte flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); demarrer(async () => { const r = await noterBilan(semaine, choix ?? "", note).catch(() => ({ erreur: "Pas de connexion. Réessaie dans un instant." })); setRetour(r); if (!r.erreur) setFait(true); }); }}>
      <fieldset><legend className="etiquette">Comment était ton rythme ?</legend><div className="grid grid-cols-3 gap-2">{CHOIX.map(([v, n]) => <label key={v} className="choix"><input type="radio" name="ressenti" className="sr-only" checked={choix === v} onChange={() => { setChoix(v); setFait(false); }} />{n}</label>)}</div></fieldset>
      <div><label className="etiquette" htmlFor="note">Qu'est-ce qui t'a aidé ou gêné ? (facultatif)</label><textarea id="note" className="champ" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /><p className="mt-1 text-sm text-doux">Cette note reste privée.</p></div>
      <Message retour={retour} />
      <button className="btn" disabled={occupe}>Enregistrer mon bilan</button>
      {fait && choix && <div className="rounded-2xl bg-teinte px-4 py-3"><h3>Pour la semaine prochaine</h3><p>{CONSEILS[choix]}</p>
        {choix !== "juste" && <ul className="mt-3 flex flex-col gap-4">{objectifs.map((o) => <Regler key={o.id + choix} o={o} choix={choix} />)}</ul>}</div>}
    </form>
  );
}

/** Le conseil devient un geste : les 7 prochains jours changent d'un coup, le rythme de fond reste à part. */
function Regler({ o, choix }: { o: Objectif; choix: "facile" | "dur" }) {
  const [retour, setRetour] = useState<Retour>({}), [occupe, demarrer] = useTransition(), p = o[choix];
  const regler = () => demarrer(async () => setRetour(await reglerSemaine(o.id, choix).catch(() => ({ erreur: "Pas de connexion. Réessaie dans un instant." }))));
  return (
    <li className="flex flex-col gap-2"><h4 className="font-bold wrap-anywhere">{o.nom}</h4>
      {p && !retour.ok && <><p>Sur les 7 prochains jours : {duree(p.apres)} au lieu de {duree(p.avant)}.</p>
        <button type="button" className="btn-bord" disabled={occupe} onClick={regler}>{occupe ? "Un instant…" : choix === "dur" ? "Alléger ma semaine" : "Allonger ma semaine"}<span className="sr-only"> : {o.nom}</span></button></>}
      <Message retour={retour} />
      <Link className="block self-start py-2 font-semibold underline underline-offset-4" href={`/objectifs/${o.id}/modifier`}>Changer le rythme pour toujours<span className="sr-only"> : {o.nom}</span></Link></li>
  );
}
