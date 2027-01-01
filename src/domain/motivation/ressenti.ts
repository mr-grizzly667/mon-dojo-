import { ajouterJours, jourSemaine, type Jour } from "../dates";

/** Ce que la personne répond après une séance. La base garde une note de 1 à 5. */
export const RESSENTIS = [{ note: 2, nom: "Facile" }, { note: 3, nom: "Juste bien" }, { note: 4, nom: "Difficile" }] as const;

const arrondir = (n: number) => Math.round(n / 5) * 5, dureeEcrite = (titre: string) => /\d+\s*(h\b|heures?|min)/i.test(titre);
const moins = (n: number) => Math.min(n, Math.max(5, arrondir(n * (2 / 3)))), plus = (n: number) => Math.max(n, Math.min(120, arrondir(n * (4 / 3))));
type M = { id: string; titre: string; date: Jour; minutes: number; statut: "a_faire" | "faite"; position: number };

/**
 * La réponse sert à régler la prochaine mission du même objectif : un tiers de moins si c'était difficile, un tiers de plus si c'était facile.
 * Rien n'est proposé quand le titre contient déjà une durée (« Courir 30 minutes ») : il ne dirait plus vrai.
 */
export function proposerDuree(note: number | null, missions: M[], jour: Jour) {
  if (!note || note === 3) return null;
  const m = missions.filter((x) => x.statut === "a_faire" && x.date > jour).sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position)[0];
  if (!m || dureeEcrite(m.titre)) return null;
  const minutes = (note > 3 ? moins : plus)(m.minutes);
  return minutes !== m.minutes ? { id: m.id, titre: m.titre, date: m.date, avant: m.minutes, minutes, sens: note > 3 ? "moins" as const : "plus" as const } : null;
}
export type Ajustement = NonNullable<ReturnType<typeof proposerDuree>>;

export type RessentiSemaine = "facile" | "juste" | "dur";
/**
 * La même idée pour les 7 jours qui viennent, après le bilan de la semaine.
 * On compare chaque jour au rythme choisi pour l'objectif : une journée déjà réglée n'est pas proposée une deuxième fois.
 */
export function proposerSemaine(ressenti: RessentiSemaine, missions: M[], horaire: { jour: number; minutes: number }[], jour: Jour) {
  const habituel = Math.max(0, ...horaire.map((h) => h.minutes)), fin = ajouterJours(jour, 6);
  if (ressenti === "juste" || !habituel) return null;
  const aVenir = missions.filter((m) => m.statut === "a_faire" && m.date >= jour && m.date <= fin), total = (l: { minutes: number }[]) => l.reduce((t, m) => t + m.minutes, 0);
  const changements = [...new Set(aVenir.map((m) => m.date))].flatMap((d) => {
    const duJour = aVenir.filter((m) => m.date === d), libres = duJour.filter((m) => !dureeEcrite(m.titre));
    const rythme = (horaire.find((h) => h.jour === jourSemaine(d))?.minutes ?? habituel) - total(duJour.filter((m) => dureeEcrite(m.titre)));
    if (ressenti === "dur" ? total(libres) <= rythme * 0.85 : total(libres) >= rythme * 1.15) return [];
    return libres.map((m) => ({ id: m.id, avant: m.minutes, minutes: (ressenti === "dur" ? moins : plus)(m.minutes) })).filter((m) => m.minutes !== m.avant);
  });
  if (!changements.length) return null;
  const avant = total(aVenir);
  return { changements, avant, apres: avant + changements.reduce((t, c) => t + c.minutes - c.avant, 0) };
}
