import { duree, ecartJours, type Jour } from "../dates";
import { motDuSensei } from "./messages";

type M = { objectif: string; titre: string; minutes: number };
const couper = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/** Un seul rappel pour plusieurs objectifs : court, et lisible sur un écran verrouillé. */
export function composerRappel(jour: Jour, missions: M[], retour = false) {
  // Après une absence, on propose la petite mission de l'écran de retour, pas la journée entière.
  if (retour) return { titre: "12 minutes pour reprendre", texte: `${couper(missions[0].objectif, 60)} : ${motDuSensei("rappel_retour", ecartJours("2026-01-01", jour))}`.replace(" : ", "\u00a0: "), url: "/" };
  const total = missions.reduce((t, m) => t + m.minutes, 0);
  const quoi = missions.length === 1 ? couper(missions[0].titre, 80) : missions.map((m) => `${couper(m.objectif, 30)} (${duree(m.minutes)})`).join(", ");
  return { titre: `${duree(total)} pour avancer`, texte: `${quoi}. ${motDuSensei("rappel", ecartJours("2026-01-01", jour))}`.replace(/([.!?…])\. /, "$1 "), url: "/" };
}
