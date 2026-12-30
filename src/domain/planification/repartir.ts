import { ajouterJours, type Jour } from "../dates";
import { minutesDuJour, type Horaire } from "./horaire";

type M = { id: string; date: Jour; minutes: number };

/**
 * Glisse les missions en retard dans les places libres des jours à venir, sans bouger les autres.
 * Renvoie null si le temps quotidien ne suffit pas avant `fin`.
 */
export function repartir(retard: M[], suite: M[], horaire: Horaire, debut: Jour, fin: Jour, occupe: Record<Jour, number> = {}) {
  const pris: Record<Jour, number> = { ...occupe };
  for (const m of suite) pris[m.date] = (pris[m.date] ?? 0) + m.minutes;
  const changements: { id: string; date: Jour }[] = [];
  let d = debut;
  for (const m of retard) {
    while (d <= fin && (pris[d] ?? 0) + m.minutes > minutesDuJour(horaire, d)) d = ajouterJours(d, 1);
    if (d > fin) return null;
    pris[d] = (pris[d] ?? 0) + m.minutes;
    changements.push({ id: m.id, date: d });
  }
  return changements;
}
