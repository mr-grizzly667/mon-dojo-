import { ajouterJours, jourSemaine, type Jour } from "../dates";
import { lundi } from "./evolution";

type Seance = { goal_id: string; date: Jour; minutes: number };

/** Le dimanche, on regarde la semaine qui se termine ; les autres jours, la précédente. */
export const semaineDuBilan = (jour: Jour) => (jourSemaine(jour) === 7 ? lundi(jour) : ajouterJours(lundi(jour), -7));

export function calculerBilan(seances: Seance[], semaine: Jour) {
  const entre = (de: Jour) => seances.filter((s) => s.date >= de && s.date < ajouterJours(de, 7));
  const somme = (l: Seance[]) => l.reduce((t, s) => t + s.minutes, 0);
  const ici = entre(semaine), avant = somme(entre(ajouterJours(semaine, -7))), minutes = somme(ici);
  const parObjectif = [...new Set(ici.map((s) => s.goal_id))].map((id) => { const l = ici.filter((s) => s.goal_id === id); return { id, minutes: somme(l), missions: l.length }; }).sort((a, b) => b.minutes - a.minutes);
  return { minutes, avant, missions: ici.length, jours: new Set(ici.map((s) => s.date)).size, parObjectif };
}
