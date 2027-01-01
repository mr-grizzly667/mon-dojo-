import { ajouterJours, jourSemaine, type Jour } from "../dates";

type Mission = { id?: string; date: Jour; faite_date: Jour | null; minutes: number; statut: "a_faire" | "faite" };
export type Pause = { debut: Jour; fin: Jour | null };
export type EtatJour = "fait" | "manque" | "joker" | "pause" | "prevu" | "repos";

/** Bonus de régularité : un jour actif qui prolonge la série. */
export const BONUS_SERIE = 5;
export const lundi = (j: Jour) => ajouterJours(j, 1 - jourSemaine(j));

const pauseLe = (pauses: Pause[], d: Jour) => pauses.some((p) => p.debut <= d && (!p.fin || d < p.fin));
/** Les jours prévus et non tenus d'un objectif, hors pauses. Un jour où la personne a avancé n'est jamais manqué. */
function joursManques({ missions, manques, pauses }: Suivi, faits: Set<Jour>, jour: Jour) {
  const enRetard = missions.filter((m) => m.date < jour && (!m.faite_date || m.faite_date > m.date)).map((m) => m.date);
  return [...manques, ...enRetard].filter((d) => d < jour && !faits.has(d) && !pauseLe(pauses, d));
}

/**
 * Seuls les jours prévus comptent : un repos ou une pause ne casse rien.
 * Le joker est automatique : il protège le premier jour manqué de chaque semaine.
 */
export const calculerSerie = (missions: Mission[], manques: Jour[], pauses: Pause[], jour: Jour) => serieDeTous([{ missions, manques, pauses }], jour);

export type Suivi = { missions: Mission[]; manques: Jour[]; pauses: Pause[] };
/**
 * La même règle pour plusieurs objectifs ensemble : avancer sur un seul suffit pour que la journée compte.
 * Chaque objectif garde ses propres pauses.
 */
export function serieDeTous(suivis: Suivi[], jour: Jour) {
  const missions = suivis.flatMap((s) => s.missions), faits = new Set(missions.flatMap((m) => m.faite_date ?? []));
  const lus = suivis.map((s) => joursManques(s, faits, jour)), enPause = (d: Jour) => suivis.length > 0 && suivis.every((s) => pauseLe(s.pauses, d));
  const manques = [...new Set(lus.flat())].sort();
  const jokers = new Set<Jour>(), semaines = new Set<Jour>();
  for (const d of manques) if (!semaines.has(lundi(d))) { semaines.add(lundi(d)); jokers.add(d); }
  const ruptures = manques.filter((d) => !jokers.has(d));

  let serie = 0, record = 0, bonus = 0, r = 0;
  for (const d of [...faits].sort()) {
    while (r < ruptures.length && ruptures[r] < d) { serie = 0; r++; }
    if (++serie > 1) bonus += BONUS_SERIE;
    record = Math.max(record, serie);
  }
  if (r < ruptures.length) serie = 0;
  const prevus = new Set(suivis.flatMap((s) => s.missions.filter((m) => m.statut === "a_faire" && m.date >= jour && !pauseLe(s.pauses, m.date)).map((m) => m.date))), perdus = new Set(ruptures);
  const etat = (d: Jour): EtatJour => faits.has(d) ? "fait" : jokers.has(d) ? "joker" : perdus.has(d) ? "manque" : enPause(d) ? "pause" : prevus.has(d) ? "prevu" : "repos";
  return { serie, record, bonus, jokerUtilise: semaines.has(lundi(jour)), etat };
}

/** Positif : missions prises en avance. Négatif : missions en retard. En minutes. */
export function calculerEcart(missions: Mission[], jour: Jour) {
  return missions.reduce((t, m) => t + (m.statut === "faite" ? (m.date > jour ? m.minutes : 0) : m.date < jour ? -m.minutes : 0), 0);
}

export function calculerEvolution({ missions, seances, manques, pauses, defis = [], jour }: {
  missions: Mission[]; seances: { date: Jour; minutes: number }[]; manques: Jour[]; pauses: Pause[]; jour: Jour;
  /** Défis du Mode Extrême gagnés. */
  defis?: { mission_id: string; minutes: number }[];
}) {
  const somme = (l: { minutes: number }[]) => l.reduce((t, x) => t + x.minutes, 0);
  const faites = missions.filter((m) => m.statut === "faite"), prevu = somme(missions), fait = somme(faites);
  const s = calculerSerie(missions, manques, pauses, jour);
  // Le bonus ne compte que si la mission est bien terminée : annuler la mission le retire aussi.
  const ids = new Set(faites.map((m) => m.id)), extreme = somme(defis.filter((d) => ids.has(d.mission_id)));
  const semaines = Array.from({ length: 8 }, (_, i) => {
    const debut = ajouterJours(lundi(jour), (i - 7) * 7), fin = ajouterJours(debut, 7);
    return { debut, minutes: somme(seances.filter((x) => x.date >= debut && x.date < fin)) };
  });
  const reste = missions.filter((m) => m.statut === "a_faire").map((m) => m.date).sort();
  return {
    ...s, semaines, prevu, fait, travail: somme(seances), faites: faites.length, pct: prevu ? Math.floor((fait / prevu) * 100) : 0,
    // 1 XP par minute prévue et terminée. Laisser tourner le minuteur ne rapporte rien de plus.
    xp: fait + s.bonus + extreme, extreme, ecart: calculerEcart(missions, jour), finPrevue: reste.at(-1) ?? null,
  };
}

/** Semaines complètes, du lundi au dimanche, qui couvrent un mois « AAAA-MM ». */
export function joursDuMois(mois: string): (Jour | null)[] {
  const debut = `${mois}-01`, jours: (Jour | null)[] = Array(jourSemaine(debut) - 1).fill(null);
  for (let d = debut; d.startsWith(mois); d = ajouterJours(d, 1)) jours.push(d);
  return jours;
}
export const moisVoisin = (mois: string, n: 1 | -1) => ajouterJours(n < 0 ? `${mois}-01` : `${mois}-28`, n < 0 ? -1 : 4).slice(0, 7);
