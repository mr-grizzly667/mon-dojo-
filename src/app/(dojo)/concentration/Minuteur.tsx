"use client";
import { useEffect, useState, useTransition } from "react";
import { Anneau } from "@/components/Anneau";
import { Message } from "@/components/Message";
import { afficherTemps, useChrono } from "@/components/useChrono";
import { duree } from "@/domain/dates";
import type { ChoixTaches } from "@/server/lecture-productivite";
import { noterConcentration } from "@/server/productivite";
import type { Retour } from "@/server/types";

const CLE = "minuteur-libre", DUREES = [15, 30, 45, 60];
/** `id` reste le même si l'envoi échoue : réessayer ne crée pas de doublon. `minutes: null` = chronomètre sans fin. `lien` : « p:projet » ou « t:tâche ». */
type Reglage = { minutes: number | null; lien: string; sujet: string; id?: string };

export function Minuteur({ choix, tache }: { choix: ChoixTaches; tache: string | null }) {
  const [r, setR] = useState<Reglage>({ minutes: 30, lien: tache ? `t:${tache}` : "", sujet: "" }), [perso, setPerso] = useState(false);
  const c = useChrono(CLE, r.minutes && r.minutes * 60), [fin, setFin] = useState(false), [faites, setFaites] = useState(1);
  const [retour, setRetour] = useState<Retour>({}), [occupe, demarrer] = useTransition();

  // Une séance commencée garde ses réglages, même si l'on quitte la page.
  useEffect(() => { try { const x = JSON.parse(localStorage.getItem(`${CLE}-reglage`) ?? "null"); if (x && localStorage.getItem(CLE)) { setR(x); setPerso(x.minutes !== null && !DUREES.includes(x.minutes)); } } catch {} }, []);
  const regler = (x: Partial<Reglage>) => { const n = { ...r, ...x }; setR(n); try { localStorage.setItem(`${CLE}-reglage`, JSON.stringify(n)); } catch {} };
  const connu = (l: string) => choix.some((p) => l === `p:${p.id}` || p.taches.some((t) => l === `t:${t.id}`));
  const lien = connu(r.lien) ? r.lien : "", commence = c.s > 0 || c.enMarche, atteint = r.minutes !== null && c.s >= r.minutes * 60;

  function terminer() { c.arreter(); setFaites(Math.min(1440, Math.max(1, Math.round(c.ecoule / 60_000)))); regler({ id: r.id ?? crypto.randomUUID() }); setRetour({}); setFin(true); }
  function oublier() { c.effacer(); setFin(false); setR({ ...r, id: undefined }); try { localStorage.removeItem(`${CLE}-reglage`); } catch {} }
  const enregistrer = () => demarrer(async () => {
    const x = await noterConcentration({ id: r.id!, minutes: faites, sujet: r.sujet, projet: lien.startsWith("p:") ? lien.slice(2) : null, tache: lien.startsWith("t:") ? lien.slice(2) : null })
      .catch(() => ({ erreur: "Pas de connexion. Ton temps est gardé ici : réessaie avec du réseau." }) as Retour);
    if (!x.erreur) { oublier(); setR({ ...r, sujet: "", id: undefined }); }
    setRetour(x.erreur ? x : { ok: `${duree(faites)} de concentration enregistrées. Bravo !` });
  });

  const reglages = (
    <>
      {choix.length > 0 && <div><label className="etiquette" htmlFor="lien">Pour quel travail ? (facultatif)</label>
        <select id="lien" className="champ" value={lien} onChange={(e) => regler({ lien: e.target.value })}><option value="">Rien de précis</option>
          {choix.map((p) => <optgroup key={p.id} label={p.nom}><option value={`p:${p.id}`}>Tout le projet</option>{p.taches.map((t) => <option key={t.id} value={`t:${t.id}`}>{t.titre}</option>)}</optgroup>)}</select></div>}
      <div><label className="etiquette" htmlFor="sujet">Sur quoi ? (facultatif)</label><input id="sujet" className="champ" maxLength={120} placeholder="Lire le chapitre 3" value={r.sujet} onChange={(e) => regler({ sujet: e.target.value })} /></div>
    </>
  );

  if (fin) return (
    <section className="carte flex flex-col gap-4"><h2>Séance terminée</h2>
      <div><label className="etiquette" htmlFor="faites">Temps passé, en minutes</label><input id="faites" className="champ" type="number" inputMode="numeric" min={1} max={1440} value={faites || ""} onChange={(e) => setFaites(Math.round(Number(e.target.value)))} /></div>
      {reglages}
      <Message retour={retour} />
      <button className="btn" disabled={occupe} onClick={enregistrer}>{occupe ? "Un instant…" : "Enregistrer"}</button>
      <button className="btn-texte" disabled={occupe} onClick={() => setFin(false)}>Revenir au minuteur</button>
    </section>
  );

  return (
    <section className="carte flex flex-col gap-4">
      <Message retour={retour} />
      {!commence && <fieldset><legend className="etiquette">Combien de temps ?</legend>
        <div className="grid grid-cols-3 gap-2">{DUREES.map((m) => <label key={m} className="choix px-1"><input type="radio" name="duree" className="sr-only" checked={!perso && r.minutes === m} onChange={() => { setPerso(false); regler({ minutes: m }); }} />{duree(m)}</label>)}
          <label className="choix px-1"><input type="radio" name="duree" className="sr-only" checked={perso} onChange={() => { setPerso(true); regler({ minutes: r.minutes ?? 30 }); }} />Autre</label>
          <label className="choix px-1 text-sm"><input type="radio" name="duree" className="sr-only" checked={!perso && r.minutes === null} onChange={() => { setPerso(false); regler({ minutes: null }); }} />Sans limite</label></div>
        {perso && <div className="mt-3"><label className="etiquette" htmlFor="perso">Durée, en minutes</label><input id="perso" className="champ" type="number" inputMode="numeric" min={1} max={600} value={r.minutes || ""} onChange={(e) => regler({ minutes: Math.min(600, Math.max(0, Math.round(Number(e.target.value)))) })} /></div>}</fieldset>}
      <div className="flex flex-col items-center gap-2">
        <Anneau part={r.minutes ? c.s / (r.minutes * 60) : 0} graduations className="w-full max-w-60">
          <p role="timer" aria-label="Temps écoulé" className="text-5xl font-bold tracking-tight tabular-nums">{afficherTemps(c.s)}</p>
          <p className="text-doux">{r.minutes === null ? "sans limite" : atteint ? "Temps atteint !" : `sur ${duree(r.minutes)}`}</p></Anneau>
        {commence && <p className="text-center text-doux">{atteint ? "Tu peux terminer, ou continuer si l'élan est là." : c.enMarche ? "Une seule chose à la fois. L'écran reste allumé." : "En pause. Respire, puis reprends."}</p>}
        <button className="btn-texte" aria-pressed={c.son} onClick={c.changerSon}>Gong à la fin : {c.son ? "oui" : "non"}</button>
      </div>
      {!commence && reglages}
      <button className={atteint ? "btn-bord" : "btn min-h-16 text-lg"} disabled={r.minutes === 0} onClick={() => { setRetour({}); if (!commence) regler({}); c.basculer(); }}>{c.enMarche ? "Faire une pause" : commence ? "Reprendre" : "Commencer"}</button>
      {commence && <><button className={atteint ? "btn min-h-16 text-lg" : "btn-bord"} onClick={terminer}>J'ai terminé</button>
        {!c.enMarche && <button className="btn-texte text-alerte" onClick={oublier}>Abandonner sans enregistrer</button>}</>}
    </section>
  );
}
