import { ajouterJours, type Jour } from "../dates";
import { lundi } from "./evolution";

type Mission = { id: string; titre: string; minutes: number; date: Jour; faite_date: Jour | null; statut: "a_faire" | "faite" };
export type JourSemaine = {
  jour: Jour; etat: "fait" | "encours" | "prevu" | "passe" | "libre"; faites: number;
  missions: { id: string; titre: string; minutes: number; faite: boolean }[];
};

/** Les 7 jours de la semaine. Une mission faite compte le jour où elle a été faite, pas le jour prévu. */
export function calculerSemaine(missions: Mission[], jour: Jour): JourSemaine[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = ajouterJours(lundi(jour), i);
    const l = missions.filter((m) => (m.statut === "faite" ? m.faite_date : m.date) === d)
      .map((m) => ({ id: m.id, titre: m.titre, minutes: m.minutes, faite: m.statut === "faite" }));
    const faites = l.filter((m) => m.faite).length;
    // Un jour passé où l'on a travaillé est un jour réussi, même s'il reste une mission.
    const etat = !l.length ? "libre" : faites && (faites === l.length || d < jour) ? "fait" : faites ? "encours" : d < jour ? "passe" : "prevu";
    return { jour: d, etat, faites, missions: l };
  });
}
