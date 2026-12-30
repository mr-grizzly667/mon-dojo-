"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Anneau } from "@/components/Anneau";
import { terminerOuGarder, useAttente } from "@/components/attente";
import { Message } from "@/components/Message";
import { duree } from "@/domain/dates";
import { guider, tempsEnCours } from "@/domain/motivation/guide";
import { annulerMission, modifierMission } from "@/server/actions";
import type { Mission } from "@/server/types";
import { Bravo } from "../Bravo";
import { eveiller, preparerGong, sonner } from "../gong";

const NIVEAUX = ["Très facile", "Facile", "Moyen", "Difficile", "Très difficile"];

/** On garde des heures, pas un compteur : le temps reste juste même si le téléphone se met en veille. */
type Chrono = { cumul: number; depart: number | null };

export function Seance({ mission: m, unite, icone, modifier, note: noteInitiale, jour, faites, suivantes }: { mission: Mission; unite: string | null; icone: string; modifier: boolean; note: string; jour: string; faites: number; suivantes: { id: string; titre: string; minutes: number }[] }) {
  const cle = `minuteur-${m.id}`;
  const [bravo, setBravo] = useState<{ attente: boolean; faites: number; suivantes: typeof suivantes }>();
  const [son, setSon] = useState(true), avant = useRef<number | null>(null);
  const attente = useAttente().find((x) => x.id === m.id);
  const [chrono, setChrono] = useState<Chrono>({ cumul: 0, depart: null });
  const [maintenant, setMaintenant] = useState(0);
  const [fin, setFin] = useState(false);
  const [minutes, setMinutes] = useState(m.minutes);
  const [quantite, setQuantite] = useState(m.quantite);
  const [difficulte, setDifficulte] = useState<number | null>(null);
  const [note, setNote] = useState(noteInitiale);
  const [erreur, setErreur] = useState<string>();
  const [occupe, demarrer] = useTransition();

  useEffect(() => { try { const s = localStorage.getItem(cle); if (s) setChrono(JSON.parse(s)); } catch {} setMaintenant(Date.now()); }, [cle]);
  useEffect(() => {
    if (!chrono.depart) return;
    const t = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(t);
  }, [chrono.depart]);

  const regler = (c: Chrono) => { setChrono(c); setMaintenant(Date.now()); try { localStorage.setItem(cle, JSON.stringify(c)); } catch {} };
  const ecoule = chrono.cumul + (chrono.depart ? Math.max(0, maintenant - chrono.depart) : 0);
  const s = Math.floor(ecoule / 1000);

  const cible = m.minutes * 60;
  useEffect(() => { try { setSon(localStorage.getItem("gong") !== "non"); } catch {} }, []);
  // L'écran reste allumé pendant l'effort.
  useEffect(() => (chrono.depart ? eveiller() : undefined), [chrono.depart]);
  // Un seul gong, au moment où le temps prévu est atteint.
  useEffect(() => {
    if (chrono.depart && avant.current !== null && avant.current < cible && s >= cible) sonner(son);
    avant.current = chrono.depart ? s : null;
  }, [s, chrono.depart, cible, son]);

  if (bravo) return <Bravo points={m.minutes} {...bravo} />;

  if (attente && m.statut !== "faite") return <p className="rounded-2xl bg-teinte px-4 py-3 font-semibold">Mission terminée. Bravo ! Elle partira dès le retour du réseau.</p>;

  if (m.statut === "faite") return (
    <>
      <p className="rounded-2xl bg-teinte px-4 py-3 font-semibold">Mission terminée. Bravo !</p>
      {note && <section className="carte"><h2>Ce que j'ai appris</h2><p className="whitespace-pre-wrap">{note}</p></section>}
      <Message retour={{ erreur }} />
      {m.faite_date === jour && <button className="btn-bord mt-auto" disabled={occupe} onClick={() => demarrer(async () => setErreur((await annulerMission(m.id).catch(() => ({ erreur: "Pas de connexion. Réessaie dans un instant." }))).erreur))}>Je ne l'ai pas terminée</button>}
    </>
  );

  function terminer() {
    regler({ cumul: ecoule, depart: null });
    if (ecoule >= 60_000) setMinutes(Math.min(1440, Math.round(ecoule / 60_000)));
    setFin(true);
  }
  const enregistrer = () => demarrer(async () => {
    const r = await terminerOuGarder({ id: m.id, minutes, quantite: m.quantite ? quantite : null, difficulte, note });
    if (r.erreur) return setErreur(r.erreur);
    try { localStorage.removeItem(cle); } catch {}
    setBravo({ attente: !!r.attente, faites, suivantes });
  });

  const temps = guider(m.titre, m.minutes, icone), ici = tempsEnCours(temps, s);

  if (fin) return (
    <>
      <label><span className="etiquette">Temps passé, en minutes</span><input className="champ" type="number" inputMode="numeric" min={0} max={1440} value={minutes} onChange={(e) => setMinutes(Math.round(Number(e.target.value)))} /></label>
      {m.quantite && <label><span className="etiquette">Quantité faite ({unite})</span><input className="champ" type="number" inputMode="decimal" min={0} value={quantite ?? ""} onChange={(e) => setQuantite(e.target.value === "" ? null : Number(e.target.value))} /></label>}
      <fieldset><legend className="etiquette">C'était comment ?</legend>
        <div className="grid grid-cols-5 gap-2">{NIVEAUX.map((n, i) => <label key={n} className="choix min-h-14 text-lg"><input type="radio" name="difficulte" className="sr-only" aria-label={n} checked={difficulte === i + 1} onChange={() => setDifficulte(i + 1)} />{i + 1}</label>)}</div>
        <p className="mt-1.5 flex justify-between text-sm text-doux" aria-hidden="true">{difficulte ? <span className="mx-auto font-semibold text-encre">{NIVEAUX[difficulte - 1]}</span> : <><span>{NIVEAUX[0]}</span><span>{NIVEAUX[4]}</span></>}</p></fieldset>
      <label><span className="etiquette">Ce que j'ai appris (facultatif)</span><textarea className="champ" rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <Message retour={{ erreur }} />
      <button className="btn" disabled={occupe} onClick={enregistrer}>{occupe ? "Un instant…" : "Enregistrer"}</button>
      <button className="btn-texte" onClick={() => setFin(false)}>Revenir au minuteur</button>
    </>
  );

  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-3">
        <Anneau part={s / cible} graduations className={`w-full max-w-60 ${chrono.depart ? "" : "opacity-95"}`}>
        <p role="timer" aria-label="Temps écoulé" className="text-5xl font-bold tracking-tight tabular-nums">{String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}</p>
        <p className="text-doux">{s / 60 >= m.minutes ? "Temps atteint !" : `sur ${duree(m.minutes)}`}</p></Anneau>
        <p className="text-center text-doux">{s >= cible ? "Tu peux terminer, ou continuer si l'élan est là." : chrono.depart ? "Une seule chose à la fois. L'écran reste allumé." : s ? "En pause. Respire, puis reprends." : "Voici comment t'y prendre."}</p>
        <ol className="carte flex w-full flex-col gap-1 p-3" aria-label="Déroulé de la séance">{temps.map((t, i) => {
          const actif = i === ici && s > 0 && s < cible, passe = s >= cible || i < ici;
          return <li key={i} aria-current={actif ? "step" : undefined} className={`flex items-baseline gap-3 rounded-2xl px-3 py-1.5 ${actif ? "bg-teinte font-bold" : passe ? "text-doux" : ""}`}>
            <span className="w-14 shrink-0 text-sm font-bold whitespace-nowrap">{passe ? <>✓<span className="sr-only"> passé</span></> : duree(t.minutes)}</span><span>{t.texte}</span></li>;
        })}</ol>
        <button className="btn-texte" aria-pressed={son} onClick={() => { const v = !son; setSon(v); try { localStorage.setItem("gong", v ? "oui" : "non"); } catch {} }}>Gong à la fin : {son ? "oui" : "non"}</button>
      </div>
      {/* Le bouton utile reste toujours sous le pouce. */}
      <button className={s >= cible ? "btn-bord" : "btn sticky bottom-4 z-10 min-h-16 text-lg"} onClick={() => { preparerGong(); regler(chrono.depart ? { cumul: ecoule, depart: null } : { cumul: ecoule, depart: Date.now() }); }}>{chrono.depart ? "Faire une pause" : s ? "Reprendre" : "Lancer le minuteur"}</button>
      <button className={s >= cible ? "btn sticky bottom-4 z-10 min-h-16 text-lg" : "btn-bord"} onClick={terminer}>J'ai terminé</button>
      {!chrono.depart && <ModifierMission mission={m} jour={jour} ouvert={modifier} />}
    </>
  );
}

function ModifierMission({ mission: m, jour, ouvert }: { mission: Mission; jour: string; ouvert: boolean }) {
  const vu = useRef(false);
  const [d, setD] = useState({ titre: m.titre, minutes: m.minutes, date: m.date < jour ? jour : m.date });
  const [retour, setRetour] = useState<{ erreur?: string; ok?: string }>({});
  const [occupe, demarrer] = useTransition();
  return (
    <details open={ouvert} ref={(d) => { if (ouvert && !vu.current) { vu.current = true; d?.scrollIntoView({ block: "center" }); } }}>
      <summary className="btn-texte w-full">Modifier cette mission</summary>
      <div className="carte mt-2 flex flex-col gap-3">
        <label><span className="etiquette">Titre</span><textarea className="champ" rows={2} maxLength={500} value={d.titre} onChange={(e) => setD({ ...d, titre: e.target.value })} /></label>
        <label><span className="etiquette">Durée, en minutes</span><input className="champ" type="number" inputMode="numeric" min={1} max={600} value={d.minutes || ""} onChange={(e) => setD({ ...d, minutes: Math.round(Number(e.target.value)) })} /></label>
        <label><span className="etiquette">Jour</span><input className="champ" type="date" min={jour} value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} /></label>
        <Message retour={retour} />
        <button className="btn-bord" disabled={occupe} onClick={() => demarrer(async () => { const r = await modifierMission(m.id, d).catch(() => ({ erreur: "Pas de connexion. Réessaie dans un instant." })); setRetour(r.erreur ? r : { ok: "Mission modifiée." }); })}>Enregistrer la modification</button>
      </div>
    </details>
  );
}
