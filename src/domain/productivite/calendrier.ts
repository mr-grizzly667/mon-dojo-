import { ajouterJours, type Jour } from "../dates";
import { joursDuMois, lundi, moisVoisin } from "../progression/evolution";

export const VUES = { jour: "Jour", semaine: "Semaine", mois: "Mois" } as const;
export type Vue = keyof typeof VUES;
export type TypeElement = "evenement" | "mission" | "tache" | "jalon" | "projet";
/** Une ligne du calendrier, quelle que soit son origine. */
export type Element = {
  type: TypeElement; id: string; titre: string; date: Jour; href: string; fait: boolean; detail: string;
  debut: string | null; fin: string | null; minutes: number | null; deplacable: boolean;
};

/** Les jours à lire et à montrer. Le mois déborde sur des semaines entières. */
export function joursDeLaVue(vue: Vue, j: Jour): Jour[] {
  if (vue === "jour") return [j];
  const debut = vue === "semaine" ? lundi(j) : lundi(`${j.slice(0, 7)}-01`);
  const n = vue === "semaine" ? 7 : Math.ceil(joursDuMois(j.slice(0, 7)).length / 7) * 7;
  return Array.from({ length: n }, (_, i) => ajouterJours(debut, i));
}

export function jourVoisin(vue: Vue, j: Jour, sens: 1 | -1): Jour {
  return vue === "mois" ? `${moisVoisin(j.slice(0, 7), sens)}-01` : ajouterJours(j, vue === "semaine" ? 7 * sens : sens);
}

const RANG: Record<TypeElement, number> = { projet: 0, jalon: 1, evenement: 2, mission: 3, tache: 4 };
/** Ce qui dure toute la journée d'abord, puis les heures dans l'ordre. */
export const trier = (l: Element[]) => [...l].sort((a, b) => (a.debut ?? "").localeCompare(b.debut ?? "") || RANG[a.type] - RANG[b.type] || Number(a.fait) - Number(b.fait) || a.titre.localeCompare(b.titre));

/** Pour chaque événement, les titres de ceux qui ont lieu en même temps. Se suivre n'est pas se chevaucher. */
export function conflits(l: Element[]): Map<string, string[]> {
  const heures = l.filter((e) => e.type === "evenement" && e.debut && e.fin), r = new Map<string, string[]>();
  for (const a of heures) {
    const avec = heures.filter((b) => b.id !== a.id && b.date === a.date && a.debut! < b.fin! && b.debut! < a.fin!);
    if (avec.length) r.set(a.id, avec.map((b) => b.titre));
  }
  return r;
}
/** « 09:30:00 » devient « 9 h 30 ». */
export const heure = (h: string) => `${Number(h.slice(0, 2))}\u00a0h${h.slice(3, 5) === "00" ? "" : `\u00a0${h.slice(3, 5)}`}`;
