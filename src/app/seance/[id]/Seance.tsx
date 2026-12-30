"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { terminerOuGarder, useAttente } from "@/components/attente";
import { Message } from "@/components/Message";
import { duree } from "@/domain/dates";
import { annulerMission, modifierMission } from "@/server/actions";
import type { Mission } from "@/server/types";

const NIVEAUX = ["Très facile", "Facile", "Moyen", "Difficile", "Très difficile"];

/** On garde des heures, pas un compteur : le temps reste juste même si le téléphone se met en veille. */
type Chrono = { cumul: number; depart: number | null };

export function Seance({ mission: m, unite, note: noteInitiale, jour }: { mission: Mission; unite: string | null; note: string; jour: string }) {
  const cle = `minuteur-${m.id}`;
  const router = useRouter();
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

  if (attente && m.statut !== "faite") return <p className="rounded-xl bg-teinte px-4 py-3 font-semibold">Mission terminée. Bravo ! Elle partira dès le retour du réseau.</p>;

  if (m.statut === "faite") return (
    <>
      <p className="rounded-xl bg-teinte px-4 py-3 font-semibold">Mission terminée. Bravo !</p>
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
    router.push("/");
  });

  if (fin) return (
    <>
      <label><span className="etiquette">Temps passé, en minutes</span><input className="champ" type="number" inputMode="numeric" min={0} max={1440} value={minutes} onChange={(e) => setMinutes(Math.round(Number(e.target.value)))} /></label>
      {m.quantite && <label><span className="etiquette">Quantité faite ({unite})</span><input className="champ" type="number" inputMode="decimal" min={0} value={quantite ?? ""} onChange={(e) => setQuantite(e.target.value === "" ? null : Number(e.target.value))} /></label>}
      <fieldset><legend className="etiquette">C'était comment ?</legend>
        <div className="flex flex-col gap-2">{NIVEAUX.map((n, i) => <label key={n} className="choix"><input type="radio" name="difficulte" className="sr-only" checked={difficulte === i + 1} onChange={() => setDifficulte(i + 1)} />{i + 1}. {n}</label>)}</div></fieldset>
      <label><span className="etiquette">Ce que j'ai appris (facultatif)</span><textarea className="champ" rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <Message retour={{ erreur }} />
      <button className="btn" disabled={occupe} onClick={enregistrer}>{occupe ? "Un instant…" : "Enregistrer"}</button>
      <button className="btn-texte" onClick={() => setFin(false)}>Revenir au minuteur</button>
    </>
  );

  return (
    <>
      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8">
        <p role="timer" aria-label="Temps écoulé" className="text-7xl font-extrabold tracking-tight tabular-nums">{String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}</p>
        <p className="text-doux">{s / 60 >= m.minutes ? "Temps prévu atteint. Tu peux terminer !" : `sur ${duree(m.minutes)} prévues`}</p>
      </div>
      <button className="btn min-h-16 text-lg" onClick={() => regler(chrono.depart ? { cumul: ecoule, depart: null } : { cumul: ecoule, depart: Date.now() })}>{chrono.depart ? "Faire une pause" : s ? "Reprendre" : "Lancer le minuteur"}</button>
      <button className="btn-bord" onClick={terminer}>J'ai terminé</button>
      <ModifierMission mission={m} jour={jour} />
    </>
  );
}

function ModifierMission({ mission: m, jour }: { mission: Mission; jour: string }) {
  const [d, setD] = useState({ titre: m.titre, minutes: m.minutes, date: m.date < jour ? jour : m.date });
  const [retour, setRetour] = useState<{ erreur?: string; ok?: string }>({});
  const [occupe, demarrer] = useTransition();
  return (
    <details>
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
