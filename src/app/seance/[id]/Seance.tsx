"use client";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Anneau } from "@/components/Anneau";
import { terminerOuGarder, useAttente } from "@/components/attente";
import { Message } from "@/components/Message";
import { afficherTemps, useChrono } from "@/components/useChrono";
import { dire, duree } from "@/domain/dates";
import { defiPossible } from "@/domain/motivation/defi";
import { guider, tempsEnCours } from "@/domain/motivation/guide";
import { RESSENTIS } from "@/domain/motivation/ressenti";
import { annulerMission, modifierMission } from "@/server/actions";
import type { Mission } from "@/server/types";
import { Bravo } from "../Bravo";
import { EcranDefi, ProposerDefi, useDefi } from "./ModeExtreme";

export function Seance({ mission: m, titre, defi: d, unite, icone, modifier, note: noteInitiale, derniere, jour, faites, suivantes }: { mission: Mission; titre: string; defi: { bonus: number; restants: number }; unite: string | null; icone: string; modifier: boolean; note: string; derniere: { note: string; date: string } | null; jour: string; faites: number; suivantes: { id: string; titre: string; minutes: number }[] }) {
  const cible = m.minutes * 60, { s, ecoule, enMarche, son, basculer, arreter, poser, effacer, changerSon } = useChrono(`minuteur-${m.id}`, cible);
  const extreme = useDefi(m.id), [bonus, setBonus] = useState(d.bonus);
  const [bravo, setBravo] = useState<{ attente: boolean; faites: number; suivantes: typeof suivantes }>();
  const attente = useAttente().find((x) => x.id === m.id);
  const [fin, setFin] = useState(false);
  const [minutes, setMinutes] = useState(m.minutes);
  const [quantite, setQuantite] = useState(m.quantite);
  const [difficulte, setDifficulte] = useState<number | null>(null);
  const [note, setNote] = useState(noteInitiale);
  const [erreur, setErreur] = useState<string>();
  const [occupe, demarrer] = useTransition();

  if (bravo) return <Bravo mission={m.id} points={m.minutes + bonus} extreme={bonus > 0} note={difficulte} {...bravo} />;

  if (attente && m.statut !== "faite") return <p className="rounded-2xl bg-teinte px-4 py-3 font-semibold">Mission terminée. Bravo ! Elle partira dès le retour du réseau.</p>;

  if (m.statut === "faite") return (
    <>
      <p className="rounded-2xl bg-teinte px-4 py-3 font-semibold">Mission terminée. Bravo !</p>
      {note && <section className="carte"><h2>Ce que j'ai appris</h2><p className="whitespace-pre-wrap">{note}</p></section>}
      <Message retour={{ erreur }} />
      {m.faite_date === jour && <button className="btn-bord mt-auto" disabled={occupe} onClick={() => demarrer(async () => setErreur((await annulerMission(m.id).catch(() => ({ erreur: "Pas de connexion. Réessaie dans un instant." }))).erreur))}>Je ne l'ai pas terminée</button>}
    </>
  );

  if (extreme.defi) return <EcranDefi defi={extreme.defi} titre={titre} son={son}
    gagner={(b) => { extreme.finir(false); setBonus(b); effacer(); setMinutes(extreme.defi!.minutes + Math.floor(ecoule / 60_000)); setFin(true); scrollTo(0, 0); }}
    perdre={(ms) => { extreme.finir(true); poser(ecoule + ms); }} />;

  function terminer() {
    arreter();
    if (ecoule >= 60_000) setMinutes(Math.min(1440, Math.round(ecoule / 60_000)));
    setFin(true);
  }
  const enregistrer = () => demarrer(async () => {
    const r = await terminerOuGarder({ id: m.id, minutes, quantite: m.quantite ? quantite : null, difficulte, note });
    if (r.erreur) return setErreur(r.erreur);
    effacer();
    setBravo({ attente: !!r.attente, faites, suivantes });
  });

  const temps = guider(m.titre, m.minutes, icone), ici = tempsEnCours(temps, s);

  if (fin) return (
    <>
      {bonus > 0 && <p role="status" className="rounded-2xl bg-teinte px-4 py-3 font-semibold">🔥 Défi réussi ! Enregistre ta mission pour recevoir tes points doublés.</p>}
      <label><span className="etiquette">Temps passé, en minutes</span><input className="champ" type="number" inputMode="numeric" min={0} max={1440} value={minutes} onChange={(e) => setMinutes(Math.round(Number(e.target.value)))} /></label>
      {m.quantite && <label><span className="etiquette">Quantité faite ({unite})</span><input className="champ" type="number" inputMode="decimal" min={0} value={quantite ?? ""} onChange={(e) => setQuantite(e.target.value === "" ? null : Number(e.target.value))} /></label>}
      <fieldset><legend className="etiquette">C'était comment ?</legend>
        <div className="grid grid-cols-3 gap-2">{RESSENTIS.map((x) => <label key={x.note} className="choix min-h-14 px-1"><input type="radio" name="difficulte" className="sr-only" checked={difficulte === x.note} onChange={() => setDifficulte(x.note)} />{x.nom}</label>)}</div>
        <p className="mt-1.5 text-sm text-doux">Ta réponse sert à régler la prochaine mission.</p></fieldset>
      <label><span className="etiquette">Ce que j'ai appris (facultatif)</span><textarea className="champ" rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <Message retour={{ erreur }} />
      <button className="btn" disabled={occupe} onClick={enregistrer}>{occupe ? "Un instant…" : "Enregistrer"}</button>
      <button className="btn-texte" onClick={() => setFin(false)}>Revenir au minuteur</button>
    </>
  );

  return (
    <>
      {extreme.perdu && <p role="status" className="rounded-2xl bg-teinte px-4 py-3"><strong>Le défi s'arrête là.</strong> Ta mission compte toujours : continue avec le minuteur, à ton rythme.</p>}
      {bonus > 0 && <p className="rounded-2xl bg-teinte px-4 py-3 font-semibold">🔥 Défi réussi ! Touche « J'ai terminé » pour recevoir tes points doublés.</p>}
      {derniere && !s && <Reprise {...derniere} />}
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-3">
        <Anneau part={s / cible} graduations className={`w-full max-w-60 ${enMarche ? "" : "opacity-95"}`}>
        <p role="timer" aria-label="Temps écoulé" className="text-5xl font-bold tracking-tight tabular-nums">{afficherTemps(s)}</p>
        <p className="text-doux">{s / 60 >= m.minutes ? "Temps atteint !" : `sur ${duree(m.minutes)}`}</p></Anneau>
        <p className="text-center text-doux">{s >= cible ? "Tu peux terminer, ou continuer si l'élan est là." : enMarche ? "Une seule chose à la fois. L'écran reste allumé." : s ? "En pause. Respire, puis reprends." : "Voici comment t'y prendre."}</p>
        <ol className="carte flex w-full flex-col gap-1 p-3" aria-label="Déroulé de la séance">{temps.map((t, i) => {
          const actif = i === ici && s > 0 && s < cible, passe = s >= cible || i < ici;
          return <li key={i} aria-current={actif ? "step" : undefined} className={`flex items-baseline gap-3 rounded-2xl px-3 py-1.5 ${actif ? "bg-teinte font-bold" : passe ? "text-doux" : ""}`}>
            <span className="w-14 shrink-0 text-sm font-bold whitespace-nowrap">{passe ? <>✓<span className="sr-only"> passé</span></> : duree(t.minutes)}</span><span>{t.texte}</span></li>;
        })}</ol>
      </div>
      {/* Le bouton utile reste toujours sous le pouce. */}
      <button className={s >= cible ? "btn-bord" : "btn sticky bottom-4 z-10 min-h-16 text-lg"} onClick={basculer}>{enMarche ? "Faire une pause" : s ? "Reprendre" : "Lancer le minuteur"}</button>
      <button className={s >= cible ? "btn sticky bottom-4 z-10 min-h-16 text-lg" : "btn-bord"} onClick={terminer}>J'ai terminé</button>
      <button className="btn-texte" aria-pressed={son} onClick={changerSon}>Gong à la fin : {son ? "oui" : "non"}</button>
      {!enMarche && s < cible && !bonus && defiPossible(m.minutes) && <ProposerDefi mission={m.id} minutes={m.minutes} restants={d.restants} lancer={(x) => { arreter(); extreme.lancer(x); }} />}
      {!enMarche && <ModifierMission mission={m} jour={jour} ouvert={modifier} />}
    </>
  );
}

/** Reprendre le fil : ce que la personne a écrit la dernière fois, avant que le minuteur démarre. */
function Reprise({ note, date }: { note: string; date: string }) {
  const longue = note.length > 180 || note.split("\n").length > 3, [tout, setTout] = useState(false);
  return (
    <section className="rounded-2xl bg-teinte px-4 py-3" aria-labelledby="reprise"><h2 id="reprise" className="text-base">La dernière fois, tu as noté</h2>
      <p className={`whitespace-pre-wrap wrap-anywhere ${longue && !tout ? "line-clamp-3" : ""}`}>{note}</p>
      <div className="flex flex-wrap items-center gap-x-4 text-sm"><span className="text-doux first-letter:uppercase">{dire(date)}</span>
        {longue && <button className="min-h-11 font-semibold underline underline-offset-4" aria-expanded={tout} onClick={() => setTout(!tout)}>{tout ? "Réduire" : "Lire la suite"}</button>}
        <Link className="flex min-h-11 items-center font-semibold underline underline-offset-4" href="/carnet">Mon carnet</Link></div></section>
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
