"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Message } from "@/components/Message";
import { noterBilan } from "@/server/rappels";
import type { Retour } from "@/server/types";

const CHOIX = [["facile", "Facile"], ["juste", "Juste bien"], ["dur", "Trop dur"]] as const;
const CONSEILS = {
  facile: "Tu as de la marge. Tu peux ajouter quelques minutes par jour, ou garder ce rythme et savourer.",
  juste: "Ne change rien. Un rythme qu'on tient vaut mieux qu'un rythme qu'on admire.",
  dur: "Allège : moins de minutes par jour, ou un jour de repos en plus. Un programme plus léger que tu suis bat un gros programme abandonné.",
};

export function Ressenti({ semaine, depart, note: noteDepart, objectifs }: { semaine: string; depart: keyof typeof CONSEILS | null; note: string; objectifs: { id: string; nom: string }[] }) {
  const [choix, setChoix] = useState(depart), [note, setNote] = useState(noteDepart), [retour, setRetour] = useState<Retour>({}), [fait, setFait] = useState(!!depart);
  const [occupe, demarrer] = useTransition();
  return (
    <form className="carte flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); demarrer(async () => { const r = await noterBilan(semaine, choix ?? "", note).catch(() => ({ erreur: "Pas de connexion. Réessaie dans un instant." })); setRetour(r); if (!r.erreur) setFait(true); }); }}>
      <fieldset><legend className="etiquette">Comment était ton rythme ?</legend><div className="grid grid-cols-3 gap-2">{CHOIX.map(([v, n]) => <label key={v} className="choix"><input type="radio" name="ressenti" className="sr-only" checked={choix === v} onChange={() => { setChoix(v); setFait(false); }} />{n}</label>)}</div></fieldset>
      <div><label className="etiquette" htmlFor="note">Qu'est-ce qui t'a aidé ou gêné ? (facultatif)</label><textarea id="note" className="champ" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /><p className="mt-1 text-sm text-doux">Cette note reste privée.</p></div>
      <Message retour={retour} />
      <button className="btn" disabled={occupe}>Enregistrer mon bilan</button>
      {fait && choix && <div className="rounded-2xl bg-teinte px-4 py-3"><h3>Pour la semaine prochaine</h3><p>{CONSEILS[choix]}</p>
        {choix !== "juste" && objectifs.map((o) => <Link key={o.id} className="mt-2 block font-semibold underline underline-offset-4" href={`/objectifs/${o.id}/modifier`}>Changer le rythme : {o.nom}</Link>)}</div>}
    </form>
  );
}
