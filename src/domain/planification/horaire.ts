import { ajouterJours, jourSemaine, type Jour } from "../dates";

/** Un jour de la semaine absent de l'horaire est un jour de repos. */
export type Horaire = { jour: number; minutes: number }[];

export const minutesDuJour = (h: Horaire, date: Jour) =>
  h.find((x) => x.jour === jourSemaine(date))?.minutes ?? 0;

/** Premier jour travaillé à partir de `date`, inclus. */
export function jourOuvre(h: Horaire, date: Jour): Jour {
  if (!h.length) throw new Error("Horaire vide");
  let d = date;
  while (!minutesDuJour(h, d)) d = ajouterJours(d, 1);
  return d;
}
