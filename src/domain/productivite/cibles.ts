import { ajouterJours, type Jour } from "../dates";
import { lundi } from "../progression/evolution";

export const PERIODES = { jour: "Chaque jour", semaine: "Chaque semaine", mois: "Chaque mois", trimestre: "Chaque trimestre", annee: "Chaque année" } as const;
export const SOURCES = {
  manuel: "Je note moi-même", temps: "Mon temps de travail total", concentration: "Mon temps de concentration libre", missions: "Mes missions terminées", taches: "Mes tâches terminées",
} as const;
export type Periode = keyof typeof PERIODES;
export type Source = keyof typeof SOURCES;
/** Les minutes se saisissent en heures. */
export const enTemps = (s: Source) => s === "temps" || s === "concentration";

export type JourActif = { jour: Jour; travail: number; concentration: number; seances: number; missions: number; taches: number; prevues: number; tenues: number };
export type Cible = { id: string; nom: string; periode: Periode; source: Source; unite: string; cible: number; cree: Jour };
export type Saisie = { target_id: string; date: Jour; valeur: number };

/** Premier jour de la période qui contient ce jour. */
export function debutPeriode(p: Periode, j: Jour): Jour {
  if (p === "jour") return j;
  if (p === "semaine") return lundi(j);
  if (p === "mois") return `${j.slice(0, 7)}-01`;
  if (p === "annee") return `${j.slice(0, 4)}-01-01`;
  return `${j.slice(0, 5)}${String(Math.floor((Number(j.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`;
}
/** Premier jour de la période suivante. On avance toujours assez loin pour en sortir, jamais assez pour en sauter une. */
export const periodeSuivante = (p: Periode, debut: Jour) => debutPeriode(p, ajouterJours(debut, { jour: 1, semaine: 7, mois: 31, trimestre: 92, annee: 366 }[p]));
export const periodePrecedente = (p: Periode, debut: Jour) => debutPeriode(p, ajouterJours(debut, -1));

/** Les `n` dernières périodes, de la plus ancienne à celle en cours. */
export function dernieresPeriodes(p: Periode, jour: Jour, n: number) {
  const l = [debutPeriode(p, jour)];
  while (l.length < n) l.unshift(periodePrecedente(p, l[0]));
  return l.map((debut) => ({ debut, fin: ajouterJours(periodeSuivante(p, debut), -1) }));
}

const PASSE = 6;
/** Du premier jour utile à aujourd'hui, pour ne lire que le nécessaire. */
export const debutUtile = (cibles: Cible[], jour: Jour) => cibles.map((c) => dernieresPeriodes(c.periode, jour, PASSE)[0].debut).sort()[0] ?? jour;

export function calculerCible(c: Cible, jours: JourActif[], saisies: Saisie[], jour: Jour) {
  const apports = c.source === "manuel" ? saisies.filter((s) => s.target_id === c.id).map((s) => ({ jour: s.date, v: s.valeur }))
    : jours.map((j) => ({ jour: j.jour, v: c.source === "temps" ? j.travail + j.concentration : j[c.source as "concentration" | "missions" | "taches"] }));
  const periodes = dernieresPeriodes(c.periode, jour, PASSE).map((p) => {
    // Les sommes de nombres à virgule gardent sinon des restes comme 0,30000000000000004.
    const valeur = Math.round(apports.filter((a) => a.jour >= p.debut && a.jour <= p.fin).reduce((t, a) => t + a.v, 0) * 1000) / 1000;
    return { ...p, valeur, atteinte: valeur >= c.cible };
  });
  const ici = periodes.at(-1)!;
  // Avant sa création, la cible n'existait pas : on ne la compte pas comme manquée. Une avancée notée à une date plus ancienne la fait commencer là.
  const depuis = c.source === "manuel" ? apports.reduce((d, a) => (a.jour < d ? a.jour : d), c.cree) : c.cree;
  return { ...ici, part: Math.min(1, ici.valeur / c.cible), reste: Math.max(0, Math.round((c.cible - ici.valeur) * 1000) / 1000), passees: periodes.slice(0, -1).filter((p) => p.fin >= depuis) };
}
export type EtatCible = ReturnType<typeof calculerCible>;
