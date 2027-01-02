"use client";
import { useEffect, useRef, useState, useTransition, type PointerEvent, type ReactNode } from "react";
import { Message } from "@/components/Message";
import type { Retour } from "@/server/types";

const SEUIL = 88, ANNONCE = "dojo:efface";

/** Une carte qu'on glisse vers la gauche pour la supprimer. Le bouton fait la même chose à la souris, au clavier et au lecteur d'écran. Rien ne s'efface sans un « oui ». */
export function Effacable({ nom, question, perte, action, children }: { nom: string; question: string; perte: string; action: () => Promise<Retour>; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false), [erreur, setErreur] = useState<string>(), [occupe, demarrer] = useTransition();
  const boite = useRef<HTMLDivElement>(null), bouton = useRef<HTMLButtonElement>(null), retour = useRef(false);
  const geste = useRef<{ id: number; x: number; y: number; dx: number; pris: boolean } | null>(null), aGlisse = useRef(false);
  useEffect(() => { if (!ouvert && retour.current) { retour.current = false; bouton.current?.focus(); } }, [ouvert]);

  const placer = (dx: number, suit: boolean) => { const b = boite.current; if (!b) return; b.style.setProperty("--glisse", `${-dx}px`); b.dataset.suit = suit ? "1" : ""; b.dataset.pret = dx >= SEUIL ? "1" : ""; };
  const debut = (e: PointerEvent) => { aGlisse.current = false; if (e.pointerType !== "mouse" && e.isPrimary) geste.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, pris: false }; };
  const bouge = (e: PointerEvent) => {
    const g = geste.current; if (!g || g.id !== e.pointerId) return;
    const dx = g.x - e.clientX, dy = Math.abs(g.y - e.clientY);
    if (!g.pris) {
      if (dy > 10 && dy > Math.abs(dx)) { geste.current = null; return; }
      if (dx < 10 || dx < dy * 1.5) return;
      g.pris = aGlisse.current = true; e.currentTarget.setPointerCapture(e.pointerId);
    }
    g.dx = Math.max(0, dx < 150 ? dx : 150 + (dx - 150) / 4); placer(g.dx, true);
  };
  const fin = (lacher: boolean) => { const g = geste.current; geste.current = null; placer(0, false); if (lacher && g?.pris && g.dx >= SEUIL) setOuvert(true); };

  if (ouvert) return (
    <div className="carte flex h-full flex-col gap-3 border-2 border-alerte" role="group" aria-label={`Supprimer : ${nom}`}>
      <p className="font-bold wrap-anywhere">{question}</p><p className="text-sm">{perte}</p>
      <div className="flex flex-wrap gap-2">
        <button className="inline-flex min-h-12 items-center rounded-full border-2 border-alerte px-5 font-bold text-alerte" disabled={occupe}
          onClick={() => demarrer(async () => { const r = await action().catch((): Retour => ({ erreur: "Pas de connexion. Rien n'a été supprimé." })); if (r.erreur) setErreur(r.erreur); else dispatchEvent(new CustomEvent(ANNONCE, { detail: nom })); })}>{occupe ? "Un instant…" : "Oui, supprimer"}</button>
        <button className="btn-bord" autoFocus disabled={occupe} onClick={() => { setErreur(undefined); retour.current = true; setOuvert(false); }}>Garder</button>
      </div>
      <Message retour={{ erreur }} />
    </div>
  );
  return (
    <div ref={boite} className="glisse" onPointerDown={debut} onPointerMove={bouge} onPointerUp={() => fin(true)} onPointerCancel={() => fin(false)}
      onClickCapture={(e) => { if (aGlisse.current) { aGlisse.current = false; e.preventDefault(); e.stopPropagation(); } }}>
      <span className="glisse-fond" aria-hidden="true">Supprimer</span>
      <div className="glisse-carte">
        {children}
        <button ref={bouton} className="absolute right-2 top-2 grid size-12 place-items-center rounded-full text-doux" aria-label={`Supprimer : ${nom}`} onClick={() => setOuvert(true)}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></svg>
        </button>
      </div>
    </div>
  );
}

/** Le geste ne se devine pas : une ligne l'explique, sur écran tactile seulement. */
export const AideGlisser = () => <p className="hidden text-sm text-doux [@media(pointer:coarse)]:block">Glisse vers la gauche une carte finie ou en pause pour la supprimer.</p>;

/** Dit ce qui vient d'être supprimé, même quand la carte a disparu. */
export function AnnonceEffacement() {
  const [nom, setNom] = useState<string>(), p = useRef<HTMLParagraphElement>(null);
  useEffect(() => { const f = (e: Event) => setNom((e as CustomEvent<string>).detail); addEventListener(ANNONCE, f); return () => removeEventListener(ANNONCE, f); }, []);
  useEffect(() => { if (nom) p.current?.focus({ preventScroll: true }); }, [nom]);
  return <div role="status">{nom && <p ref={p} tabIndex={-1} className="rounded-2xl bg-teinte px-4 py-3 font-semibold outline-none wrap-anywhere">« {nom} » est supprimé.</p>}</div>;
}
