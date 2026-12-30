import { ajouterJours, type Jour } from "../dates";
import { lundi, type EtatJour } from "./evolution";

type Suivi = { etat: (d: Jour) => EtatJour };

/** Résume la journée d'une personne sur tous ses objectifs partagés. */
export function etatDuJour(objectifs: Suivi[], d: Jour): EtatJour {
  const e = objectifs.map((o) => o.etat(d));
  return (["manque", "prevu", "fait"] as const).find((x) => e.includes(x) && (x !== "manque" || !e.includes("fait"))) ?? "repos";
}

/**
 * Jours où au moins un des deux a avancé sans que l'autre ait manqué son programme.
 * Un repos, une pause ou un joker ne casse rien. Aujourd'hui compte seulement quand tout le monde a fini.
 */
export function serieCommune(a: Suivi[], b: Suivi[], depuis: Jour, jour: Jour) {
  if (!a.length || !b.length) return 0;
  let n = 0;
  for (let d = jour; d >= depuis; d = ajouterJours(d, -1)) {
    const e = [etatDuJour(a, d), etatDuJour(b, d)];
    if (e.includes("manque")) break;
    if (e.includes("fait") && !e.includes("prevu")) n++;
  }
  return n;
}

type Partage = { statut: string; horaire: { minutes: number }[]; seances: { date: Jour; minutes: number }[] };

/** Défi de la semaine : atteindre à deux 80 % du temps prévu. L'effort de l'un compte pour les deux. */
export function defiSemaine(a: Partage[], b: Partage[], jour: Jour) {
  const debut = lundi(jour), fin = ajouterJours(debut, 7);
  const temps = (l: Partage[]) => l.flatMap((o) => o.seances).reduce((t, s) => t + (s.date >= debut && s.date < fin ? s.minutes : 0), 0);
  const prevu = [...a, ...b].filter((o) => o.statut === "actif").flatMap((o) => o.horaire).reduce((t, h) => t + h.minutes, 0);
  const cible = Math.round((prevu * 0.8) / 5) * 5, moi = temps(a), lui = temps(b);
  return { cible, moi, lui, reste: Math.max(0, cible - moi - lui), reussi: cible > 0 && moi + lui >= cible };
}
