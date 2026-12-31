"use client";
import { useEffect, useRef, useState } from "react";
import { eveiller, preparerGong, sonner } from "@/app/seance/gong";

/** On garde des heures, pas un compteur : le temps reste juste même si le téléphone se met en veille. */
type Chrono = { cumul: number; depart: number | null };
const ZERO: Chrono = { cumul: 0, depart: null };

/** Minuteur gardé sur l'appareil. `cible` en secondes : un seul gong quand elle est atteinte. */
export function useChrono(cle: string, cible: number | null) {
  const [chrono, setChrono] = useState<Chrono>(ZERO), [maintenant, setMaintenant] = useState(0), [son, setSon] = useState(true), avant = useRef<number | null>(null);
  useEffect(() => { try { const s = localStorage.getItem(cle); if (s) setChrono(JSON.parse(s)); setSon(localStorage.getItem("gong") !== "non"); } catch {} setMaintenant(Date.now()); }, [cle]);
  useEffect(() => {
    if (!chrono.depart) return;
    const t = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(t);
  }, [chrono.depart]);
  const ecoule = chrono.cumul + (chrono.depart ? Math.max(0, maintenant - chrono.depart) : 0), s = Math.floor(ecoule / 1000);
  // L'écran reste allumé pendant l'effort.
  useEffect(() => (chrono.depart ? eveiller() : undefined), [chrono.depart]);
  useEffect(() => {
    if (cible && chrono.depart && avant.current !== null && avant.current < cible && s >= cible) sonner(son);
    avant.current = chrono.depart ? s : null;
  }, [s, chrono.depart, cible, son]);

  const regler = (c: Chrono) => { setChrono(c); setMaintenant(Date.now()); try { localStorage.setItem(cle, JSON.stringify(c)); } catch {} };
  return {
    s, ecoule, enMarche: !!chrono.depart, son,
    basculer: () => { preparerGong(); regler({ cumul: ecoule, depart: chrono.depart ? null : Date.now() }); },
    arreter: () => regler({ cumul: ecoule, depart: null }),
    /** Reprend un temps déjà travaillé ailleurs, en pause. */
    poser: (ms: number) => regler({ cumul: ms, depart: null }),
    effacer: () => { try { localStorage.removeItem(cle); } catch {} setChrono(ZERO); },
    changerSon: () => { const v = !son; setSon(v); try { localStorage.setItem("gong", v ? "oui" : "non"); } catch {} },
  };
}
export const afficherTemps = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
