"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Anneau } from "@/components/Anneau";
import { Message } from "@/components/Message";
import { afficherTemps } from "@/components/useChrono";
import { duree } from "@/domain/dates";
import { ABSENCE, DEFIS_PAR_JOUR, MAINTIEN, lireDefi, resteDefi, tropAbsent, type Defi } from "@/domain/motivation/defi";
import { abandonnerDefi, commencerDefi, gagnerDefi } from "@/server/actions";
import { eveiller, preparerGong, sonner } from "../gong";

const CLE = "minuteur-defi"; // le préfixe « minuteur- » est effacé à la déconnexion
const ecrire = (d: Defi | null) => { try { if (d) localStorage.setItem(CLE, JSON.stringify(d)); else localStorage.removeItem(CLE); } catch {} };
const pleinEcran = () => { try { document.documentElement.requestFullscreen?.({ navigationUI: "hide" })?.catch(() => {}); } catch {} };
const quitterPleinEcran = () => { try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch {} };

/** Le défi en cours sur cet appareil. Un départ de plus de 10 secondes, même par fermeture de l'app, le fait perdre. */
export function useDefi(mission: string) {
  const [defi, setDefi] = useState<Defi>(), [perdu, setPerdu] = useState(false);
  useEffect(() => {
    let d: Defi | null = null; try { d = lireDefi(localStorage.getItem(CLE)); } catch {}
    if (!d) return;
    if (d.mission === mission && !tropAbsent(d.vu, Date.now())) return setDefi(d);
    ecrire(null); abandonnerDefi(d.id).catch(() => {});
    if (d.mission === mission) setPerdu(true);
  }, [mission]);
  return { defi, perdu, lancer: (d: Defi) => { ecrire(d); setPerdu(false); setDefi(d); }, finir: (rate: boolean) => { ecrire(null); setPerdu(rate); setDefi(undefined); } };
}

/** L'engagement : les règles sont dites avant, jamais découvertes après. */
export function ProposerDefi({ mission, minutes, restants, lancer }: { mission: string; minutes: number; restants: number; lancer: (d: Defi) => void }) {
  const [ouvert, setOuvert] = useState(false), [erreur, setErreur] = useState<string>(), [occupe, demarrer] = useTransition(), titre = useRef<HTMLHeadingElement>(null);
  const [veille, setVeille] = useState(false);
  useEffect(() => { if (ouvert) titre.current?.focus(); }, [ouvert]);
  if (!ouvert) return <button className="btn-bord flex-col" onClick={() => { setVeille(!("wakeLock" in navigator)); setOuvert(true); }}>🔥 Mode Extrême<span className="text-sm font-normal">Sans quitter l'écran, points doublés</span></button>;
  const partir = () => {
    preparerGong(); pleinEcran(); // le téléphone ne l'accepte que juste après un toucher
    demarrer(async () => {
      const r = await commencerDefi(mission).catch(() => ({ erreur: "Le Mode Extrême a besoin d'une connexion pour démarrer. Réessaie.", id: undefined }));
      if (!r.id) { quitterPleinEcran(); return setErreur(r.erreur); }
      const t = Date.now(); lancer({ id: r.id, mission, minutes, depart: t, vu: t });
    });
  };
  return (
    <section className="carte flex flex-col gap-3" aria-labelledby="extreme">
      <h2 id="extreme" ref={titre} tabIndex={-1} className="outline-none">🔥 {duree(minutes)} sans quitter</h2>
      <ul className="flex list-disc flex-col gap-1.5 pl-5">
        <li>Si tu tiens jusqu'au bout, tes points sont <strong>doublés</strong> : {minutes * 2} au lieu de {minutes}.</li>
        <li>Pas de pause. Si tu quittes l'écran, tu as {ABSENCE} secondes pour revenir.</li>
        <li>N'éteins pas l'écran : ce serait comme partir.{veille && " Ton appareil peut l'éteindre seul : règle d'abord sa mise en veille."}</li>
        <li>Si ta mission se fait sur cet appareil, dans une autre app, choisis plutôt le minuteur.</li>
        <li>En cas d'urgence, tu peux toujours sortir. Tu ne perds ni point ni série.</li>
      </ul>
      <p className="text-sm text-doux">{restants ? `Il te reste ${restants} ${restants > 1 ? "défis" : "défi"} à gagner aujourd'hui.` : `Tu as déjà gagné tes ${DEFIS_PAR_JOUR} défis du jour. Reviens demain !`}</p>
      <Message retour={{ erreur }} />
      {restants > 0 && <button className="btn" disabled={occupe} onClick={partir}>{occupe ? "Un instant…" : "Je m'engage"}</button>}
      <button className="btn-texte" disabled={occupe} onClick={() => setOuvert(false)}>Pas maintenant</button>
    </section>
  );
}

/** L'écran fermé : le temps, la mission, et une seule sortie qui demande un effort. */
export function EcranDefi({ defi, titre, son, gagner, perdre }: { defi: Defi; titre: string; son: boolean; gagner: (bonus: number) => void; perdre: (ecoule: number) => void }) {
  const [maintenant, setMaintenant] = useState(() => Date.now()), [plein, setPlein] = useState(true), [peutPlein, setPeutPlein] = useState(false);
  const [rappel, setRappel] = useState(""), [erreur, setErreur] = useState<string>(), [envoi, setEnvoi] = useState(false);
  const parti = useRef<number | null>(null), clos = useRef(false), cadre = useRef<HTMLDivElement>(null), reste = resteDefi(defi, maintenant), fini = reste === 0;

  const arreter = useCallback(() => {
    if (clos.current) return;
    clos.current = true; quitterPleinEcran(); abandonnerDefi(defi.id).catch(() => {});
    perdre(Math.min(defi.minutes * 60_000, Date.now() - defi.depart));
  }, [defi, perdre]);

  // L'heure avance, et l'appareil retient qu'on est toujours là.
  useEffect(() => {
    let vu = Date.now();
    const battre = () => {
      if (clos.current || parti.current !== null || document.visibilityState !== "visible") return;
      const t = Date.now();
      if (!fini && tropAbsent(vu, t)) return arreter(); // ordinateur refermé : aucun autre signal n'arrive
      vu = t; setMaintenant(t); ecrire({ ...defi, vu: t });
    };
    battre(); const i = setInterval(battre, 500);
    return () => clearInterval(i);
  }, [defi, fini, arreter]);

  useEffect(() => {
    if (fini) return;
    const voir = () => {
      if (document.visibilityState === "hidden") { parti.current ??= Date.now(); ecrire({ ...defi, vu: parti.current }); return; }
      if (parti.current === null) return;
      const absence = parti.current; parti.current = null;
      if (tropAbsent(absence, Date.now())) return arreter();
      setRappel(`Te revoilà. Absence de ${Math.max(1, Math.round((Date.now() - absence) / 1000))} s : reste ici jusqu'à la fin.`);
    };
    document.addEventListener("visibilitychange", voir);
    return () => document.removeEventListener("visibilitychange", voir);
  }, [defi, fini, arreter]);

  // Écran allumé, reste de la page inaccessible, touche « retour » et fermeture retenues.
  useEffect(() => {
    const dehors = [...(cadre.current?.parentElement?.children ?? [])].filter((x) => x !== cadre.current);
    dehors.forEach((x) => x.setAttribute("inert", "")); cadre.current?.focus();
    const suivre = () => setPlein(!!document.fullscreenElement), avertir = (e: BeforeUnloadEvent) => e.preventDefault();
    const retour = () => { history.pushState(null, "", location.href); setRappel("Le bouton retour est bloqué. Pour sortir, garde « Abandonner » appuyé."); };
    setPeutPlein(!!document.documentElement.requestFullscreen); suivre();
    history.pushState(null, "", location.href);
    document.addEventListener("fullscreenchange", suivre); addEventListener("popstate", retour); addEventListener("beforeunload", avertir);
    const endormir = eveiller(), corps = document.documentElement.style.overflow; document.documentElement.style.overflow = "hidden";
    return () => {
      dehors.forEach((x) => x.removeAttribute("inert")); document.documentElement.style.overflow = corps; endormir();
      document.removeEventListener("fullscreenchange", suivre); removeEventListener("popstate", retour); removeEventListener("beforeunload", avertir);
    };
  }, []);

  const valider = useCallback(async () => {
    setEnvoi(true); setErreur(undefined);
    const r = await gagnerDefi(defi.id).catch(() => null);
    setEnvoi(false);
    if (!r) return setErreur("Pas de connexion. Ton défi est tenu : garde cet écran ouvert et réessaie.");
    if (r.bonus === undefined) return setErreur(r.erreur);
    clos.current = true; quitterPleinEcran(); gagner(r.bonus);
  }, [defi.id, gagner]);
  const valide = useRef(valider); useEffect(() => { valide.current = valider; }, [valider]);
  useEffect(() => { if (fini) { sonner(son); valide.current(); } // une seule fois, à la fin du temps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fini]);

  return (
    <div ref={cadre} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="defi-titre" className="fixed inset-0 z-50 flex flex-col items-center gap-4 overflow-y-auto bg-[#0b1a18] [--encre:#f2f7f5] [--trait:rgb(255_255_255/.18)] [--vent:#75e8c7] p-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-[#eef6f2] outline-none">
      <p className="font-semibold text-[#ffc36b]">🔥 Mode Extrême</p>
      <h2 id="defi-titre" className="line-clamp-3 max-w-md wrap-anywhere">{titre}</h2>
      <div className="my-auto flex w-full flex-col items-center gap-4">
        <Anneau part={1 - reste / (defi.minutes * 60)} graduations className="w-full max-w-64">
          <p role="timer" aria-label="Temps restant" className="text-5xl font-bold tracking-tight tabular-nums">{afficherTemps(reste)}</p>
          <p className="text-[#b9cbc5]">{fini ? "Tu as tenu !" : "avant la fin"}</p></Anneau>
        <p className="min-h-12 max-w-sm text-[#d6e4df]" aria-live="polite">{fini ? (envoi ? "J'enregistre ta victoire…" : "") : rappel || "Ta mission, et rien d'autre. Tu n'as pas à regarder l'écran."}</p>
        {erreur && <p role="alert" className="max-w-sm rounded-2xl bg-white/10 px-4 py-3 font-semibold">{erreur}</p>}
      </div>
      {fini ? erreur && !envoi && <><button className="btn w-full max-w-sm" onClick={valider}>Réessayer</button><button className="min-h-12 px-3 font-semibold underline" onClick={arreter}>Continuer sans le bonus</button></>
        : <>{peutPlein && !plein && <button className="min-h-12 px-3 font-semibold underline" onClick={pleinEcran}>Revenir en plein écran</button>}<Abandonner sortir={arreter} /></>}
    </div>
  );
}

/** Cinq secondes d'appui. Un lecteur d'écran ne peut pas garder appuyé : un simple clic lance le même compte, un second l'arrête. */
function Abandonner({ sortir }: { sortir: () => void }) {
  const [debut, setDebut] = useState<number | null>(null), [s, setS] = useState(MAINTIEN), appui = useRef(0);
  useEffect(() => {
    if (debut === null) return setS(MAINTIEN);
    const t = setInterval(() => { const r = MAINTIEN - (Date.now() - debut) / 1000; if (r <= 0) { clearInterval(t); sortir(); } else setS(Math.ceil(r)); }, 100);
    return () => clearInterval(t);
  }, [debut, sortir]);
  const presser = () => { appui.current = Date.now(); setDebut(Date.now()); }, lacher = () => setDebut(null), touche = (e: React.KeyboardEvent) => e.key === " " || e.key === "Enter";
  return (
    <button type="button" className="relative min-h-14 w-full max-w-sm touch-none overflow-hidden rounded-full border border-[#8fa8a0] px-6 font-semibold select-none [-webkit-touch-callout:none]"
      onPointerDown={presser} onPointerUp={lacher} onPointerLeave={lacher} onPointerCancel={lacher} onBlur={lacher} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (touche(e)) { e.preventDefault(); if (!e.repeat) presser(); } }} onKeyUp={(e) => { if (touche(e)) { e.preventDefault(); lacher(); } }}
      onClick={() => { if (Date.now() - appui.current > (MAINTIEN + 1) * 1000) setDebut((d) => (d === null ? Date.now() : null)); }}>
      <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-white/20" style={{ width: debut === null ? 0 : "100%", transition: debut === null ? "none" : `width ${MAINTIEN}s linear` }} />
      <span className="relative">{debut === null ? `Garder appuyé ${MAINTIEN} s pour abandonner` : `Encore ${s} s…`}</span>
    </button>
  );
}
