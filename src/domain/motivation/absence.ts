import { ecartJours, type Jour } from "../dates";

type M = { date: Jour; statut: "a_faire" | "faite"; faite_date: Jour | null };
export const ABSENCE_JOURS = 3;

/** Dernier jour travaillé ; pour un objectif jamais commencé, le premier jour prévu. */
const repere = (missions: M[]) => missions.flatMap((m) => m.faite_date ?? []).sort().at(-1) ?? missions.map((m) => m.date).sort()[0];
/** Trois jours sans séance alors qu'une mission attend. */
export const absent = (missions: M[], jour: Jour) => missions.some((m) => m.statut === "a_faire" && m.date < jour) && ecartJours(repere(missions), jour) >= ABSENCE_JOURS;

/**
 * La personne revient-elle après une vraie pause ? Il faut qu'aucun objectif n'ait avancé récemment.
 * Rend les objectifs à reprendre, le plus récemment travaillé d'abord ; une liste vide sinon.
 */
export function aReprendre<T extends { missions: M[] }>(objectifs: T[], jour: Jour): T[] {
  const recent = objectifs.some((o) => o.missions.some((m) => m.faite_date && ecartJours(m.faite_date, jour) < ABSENCE_JOURS));
  return recent ? [] : objectifs.filter((o) => absent(o.missions, jour)).sort((a, b) => repere(b.missions).localeCompare(repere(a.missions)));
}
