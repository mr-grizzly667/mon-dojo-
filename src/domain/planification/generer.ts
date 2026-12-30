import { ajouterJours, type Jour } from "../dates";
import { jourOuvre, minutesDuJour, type Horaire } from "./horaire";

export type EtapePlan = { titre: string; taches: string[] };
export type MissionPrevue = {
  etape: number; date: Jour; position: number; titre: string; minutes: number; quantite?: number;
};

const SEMAINES_SANS_DATE = 12;
const MAX_SEANCES = 366;

/** Une mission par jour travaillé, étapes réparties également et dans l'ordre. */
export function genererMissions(o: {
  etapes: EtapePlan[]; horaire: Horaire; debut: Jour; fin?: Jour | null;
  premiere?: { titre: string; minutes: number }; quantite?: number | null; position?: number;
}): MissionPrevue[] {
  const fin = o.fin ?? ajouterJours(o.debut, SEMAINES_SANS_DATE * 7 - 1);
  const dates: Jour[] = [];
  for (let d = jourOuvre(o.horaire, o.debut); d <= fin && dates.length < MAX_SEANCES; d = jourOuvre(o.horaire, ajouterJours(d, 1)))
    dates.push(d);

  const n = o.etapes.length, total = dates.length, depart = o.position ?? 1;
  const missions: MissionPrevue[] = [];
  o.etapes.forEach((e, i) => {
    const a = Math.floor((i * total) / n), b = Math.floor(((i + 1) * total) / n);
    for (let k = a; k < b; k++) missions.push({
      etape: i, date: dates[k], position: depart + k,
      titre: e.taches.length ? e.taches[(k - a) % e.taches.length] : `Avancer sur : ${e.titre}`,
      minutes: minutesDuJour(o.horaire, dates[k]),
      ...(o.quantite ? { quantite: o.quantite } : {}),
    });
  });
  if (o.premiere && missions[0]) {
    const { quantite: _, ...m } = missions[0];
    missions[0] = { ...m, ...o.premiere };
  }
  return missions;
}
