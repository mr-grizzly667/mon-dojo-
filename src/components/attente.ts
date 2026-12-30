"use client";
import { useSyncExternalStore } from "react";
import { aujourdhui } from "@/domain/dates";
import { terminerMission } from "@/server/actions";

/** Missions terminées sans réseau, gardées sur l'appareil jusqu'à leur envoi. */
export type EnAttente = { qui: string; id: string; date: string; minutes: number; quantite: number | null; difficulte: number | null; note: string };
const CLE = "a-envoyer", VIDE: EnAttente[] = [];
let brut: string | null = null, liste = VIDE;

export const quiEstLa = () => { try { return localStorage.getItem("qui"); } catch { return null; } };
export function lireAttente(): EnAttente[] {
  try {
    const s = localStorage.getItem(CLE);
    if (s !== brut) { brut = s; liste = s ? JSON.parse(s) : VIDE; }
  } catch { liste = VIDE; }
  return liste;
}
function ecrire(l: EnAttente[]) { localStorage.setItem(CLE, JSON.stringify(l)); dispatchEvent(new Event("attente")); }
export function retirerAttente(ids: string[]) { try { ecrire(lireAttente().filter((x) => !ids.includes(x.id))); } catch {} }

const suivre = (f: () => void) => { addEventListener("attente", f); addEventListener("storage", f); return () => { removeEventListener("attente", f); removeEventListener("storage", f); }; };
/** Seulement les missions de la personne connectée. */
export function useAttente() { const l = useSyncExternalStore(suivre, lireAttente, () => VIDE), qui = quiSur(l); return qui; }
function quiSur(l: EnAttente[]) { if (!l.length) return VIDE; const q = quiEstLa(); return l.every((x) => x.qui === q) ? l : l.filter((x) => x.qui === q); }

/** Enregistre la séance, ou la met en attente s'il n'y a pas de réseau. */
export async function terminerOuGarder(s: Omit<EnAttente, "qui" | "date">): Promise<{ erreur?: string; attente?: boolean }> {
  if (navigator.onLine) {
    try { return await terminerMission(s); } catch {} // coupure pendant l'envoi : on garde la séance
  }
  const qui = quiEstLa();
  if (!qui) return { erreur: "Ce n'est pas enregistré. Vérifie ta connexion et réessaie." };
  try {
    ecrire([...lireAttente().filter((x) => x.id !== s.id), { ...s, qui, date: aujourdhui(Intl.DateTimeFormat().resolvedOptions().timeZone) }]);
    return { attente: true };
  } catch { return { erreur: "Ton appareil n'a plus de place pour garder cette séance. Réessaie avec du réseau." }; }
}

/** Efface de l'appareil les pages gardées : la personne suivante ne doit rien voir. */
export async function viderAppareil() {
  try { await Promise.all((await caches.keys()).filter((k) => k.startsWith("pages")).map((k) => caches.delete(k))); } catch {}
  try { localStorage.removeItem("qui"); Object.keys(localStorage).filter((k) => k.startsWith("minuteur-")).forEach((k) => localStorage.removeItem(k)); sessionStorage.clear(); } catch {}
}
