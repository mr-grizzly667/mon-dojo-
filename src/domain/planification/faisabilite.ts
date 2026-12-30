import { ajouterJours, type Jour } from "../dates";
import { minutesDuJour, type Horaire } from "./horaire";

export function minutesDisponibles(h: Horaire, debut: Jour, fin: Jour) {
  let total = 0, jours = 0;
  for (let d = debut; d <= fin; d = ajouterJours(d, 1)) {
    const m = minutesDuJour(h, d);
    if (m) { total += m; jours++; }
  }
  return { total, jours };
}

/** Compare le temps nécessaire au temps disponible, et chiffre les solutions. */
export function faisabilite(o: { besoin: number; horaire: Horaire; debut: Jour; fin: Jour }) {
  const { total, jours } = minutesDisponibles(o.horaire, o.debut, o.fin);
  if (total >= o.besoin) return { ok: true as const, besoin: o.besoin, disponible: total };
  const parJour = jours ? Math.ceil(o.besoin / jours / 5) * 5 : Infinity;
  let cumul = total, date: Jour | null = o.fin;
  for (let i = 0; cumul < o.besoin; i++) {
    if (i > 3650) { date = null; break; }
    date = ajouterJours(date!, 1);
    cumul += minutesDuJour(o.horaire, date);
  }
  return {
    ok: false as const, besoin: o.besoin, disponible: total, manque: o.besoin - total,
    minutesParJour: parJour <= 240 ? parJour : null, // au-delà de 4 h, ce n'est pas un conseil raisonnable
    dateProposee: date,
  };
}
