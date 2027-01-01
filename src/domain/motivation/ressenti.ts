import type { Jour } from "../dates";

/** Ce que la personne répond après une séance. La base garde une note de 1 à 5. */
export const RESSENTIS = [{ note: 2, nom: "Facile" }, { note: 3, nom: "Juste bien" }, { note: 4, nom: "Difficile" }] as const;

const arrondir = (n: number) => Math.round(n / 5) * 5;
type M = { id: string; titre: string; date: Jour; minutes: number; statut: "a_faire" | "faite"; position: number };

/**
 * La réponse sert à régler la prochaine mission du même objectif : un tiers de moins si c'était difficile, un tiers de plus si c'était facile.
 * Rien n'est proposé quand le titre contient déjà une durée (« Courir 30 minutes ») : il ne dirait plus vrai.
 */
export function proposerDuree(note: number | null, missions: M[], jour: Jour) {
  if (!note || note === 3) return null;
  const m = missions.filter((x) => x.statut === "a_faire" && x.date > jour).sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position)[0];
  if (!m || /\d+\s*(h\b|heures?|min)/i.test(m.titre)) return null;
  const minutes = note > 3 ? Math.max(5, arrondir(m.minutes * (2 / 3))) : Math.min(120, arrondir(m.minutes * (4 / 3)));
  return (note > 3 ? minutes < m.minutes : minutes > m.minutes) ? { id: m.id, titre: m.titre, date: m.date, avant: m.minutes, minutes, sens: note > 3 ? "moins" as const : "plus" as const } : null;
}
export type Ajustement = NonNullable<ReturnType<typeof proposerDuree>>;
