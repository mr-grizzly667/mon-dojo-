import type { Jour } from "../dates";
import { dernieresPeriodes, type JourActif } from "./cibles";

export const FENETRES = { semaines: { periode: "semaine", n: 8, nom: "8 semaines" }, mois: { periode: "mois", n: 12, nom: "12 mois" } } as const;
export type Fenetre = keyof typeof FENETRES;
export const debutFenetre = (f: Fenetre, jour: Jour) => dernieresPeriodes(FENETRES[f].periode, jour, FENETRES[f].n)[0].debut;

const VIDE = { travail: 0, concentration: 0, seances: 0, missions: 0, taches: 0, prevues: 0, tenues: 0 };
const ajouter = (t: typeof VIDE, j: typeof VIDE) => Object.fromEntries(Object.keys(VIDE).map((c) => [c, t[c as keyof typeof VIDE] + j[c as keyof typeof VIDE]])) as typeof VIDE;

/** Part des missions et tâches prévues qui sont faites. Aujourd'hui n'est pas fini : il ne compte pas encore. */
const taux = (jours: JourActif[], jour: Jour) => {
  const l = jours.filter((j) => j.jour < jour).reduce(ajouter, VIDE);
  return { prevues: l.prevues, tenues: l.tenues, taux: l.prevues ? Math.floor((l.tenues / l.prevues) * 100) : null };
};

export function calculerStatistiques(jours: JourActif[], f: Fenetre, jour: Jour) {
  const barres = dernieresPeriodes(FENETRES[f].periode, jour, FENETRES[f].n).map((p) => {
    const l = jours.filter((j) => j.jour >= p.debut && j.jour <= p.fin);
    return { ...p, ...l.reduce(ajouter, VIDE), ...taux(l, jour) };
  });
  const total = barres.reduce(ajouter, VIDE);
  const actifs = jours.filter((j) => j.jour >= barres[0].debut && j.jour <= jour && j.travail + j.concentration + j.missions + j.taches > 0).length;
  return { barres, ...total, actifs, realisation: total.prevues ? Math.floor((total.tenues / total.prevues) * 100) : null };
}
export type Statistiques = ReturnType<typeof calculerStatistiques>;
