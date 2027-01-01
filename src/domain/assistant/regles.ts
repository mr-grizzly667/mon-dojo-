/** Les conseils calculés par le site, sans IA. L'IA reçoit ces résultats et les explique : elle ne refait pas les comptes. */
import { ajouterJours, dire, ecartJours, type Jour } from "../dates";
import type { JourActif } from "../productivite/cibles";
import type { Donnees } from "./donnees";

const jours = (n: number) => (n > 1 ? `${n} jours` : "1 jour");
const taches = (n: number) => (n > 1 ? `${n} tâches` : "1 tâche");

export type Conseil = { type: "mission" | "tache"; id: string; titre: string; dans: string; href: string; raisons: string[] };

/** Quand faut-il s'en occuper ? Le nombre sert à classer, la phrase s'affiche. */
function presse(date: Jour | null, jour: Jour): [number, string?] {
  if (!date) return [0];
  const n = ecartJours(jour, date);
  if (n < 0) return [100 + Math.min(-n, 20), `En retard de ${jours(-n)}`];
  if (n === 0) return [90, "Prévu aujourd'hui"];
  if (n === 1) return [70, "À finir demain"];
  return n <= 7 ? [60 - n * 5, `À finir dans ${jours(n)}`] : [0];
}
const POIDS = { urgente: 45, haute: 20, normale: 0, basse: -20 };

/** Les choses à faire en premier. Une seule mission par objectif : la plus ancienne. */
export function priorites(d: Donnees, combien = 3): Conseil[] {
  const noms = new Map([...d.projets, ...d.objectifs].map((x) => [x.id, x.nom])), vus = new Set<string>();
  const missions = [...d.missions].sort((a, b) => a.date.localeCompare(b.date)).filter((m) => m.date <= d.jour && !vus.has(m.goal_id) && vus.add(m.goal_id)).map((m) => {
    const [poids, quand] = presse(m.date, d.jour);
    return { poids, type: "mission" as const, id: m.id, titre: m.titre, dans: noms.get(m.goal_id) ?? "", href: `/seance/${m.id}`, // Une mission en retard se présente par sa date : compter les jours ressemblerait à un reproche.
      raisons: [m.date < d.jour ? `Prévue le ${dire(m.date)}` : quand!] };
  });
  const lesMiennes = d.taches.filter((t) => t.aMoi && (!t.debut || t.debut <= d.jour)).map((t) => {
    const [p, quand] = presse(t.echeance, d.jour);
    const raisons = [quand, t.priorite === "urgente" ? "Priorité urgente" : t.priorite === "haute" ? "Priorité haute" : null, t.statut !== "a_faire" && "Déjà commencée"].filter((x) => typeof x === "string");
    return { poids: p + POIDS[t.priorite] + (t.statut === "a_faire" ? 0 : 10), type: "tache" as const, id: t.id, titre: t.titre, dans: noms.get(t.project_id) ?? "", href: `/projets/${t.project_id}/taches/${t.id}`, raisons };
  });
  return [...missions, ...lesMiennes].filter((x) => x.poids > 0).sort((a, b) => b.poids - a.poids).slice(0, combien).map(({ poids: _, ...x }) => x);
}

export type Risque = { type: "projet" | "jalon"; id: string; titre: string; dans: string | null; href: string; niveau: "retard" | "danger"; raisons: string[] };
const RECUL = 14;

/** Compare ce qui reste à faire au rythme des 14 derniers jours. Chaque alerte donne ses chiffres. */
export function risques(d: Donnees): Risque[] {
  const debut = ajouterJours(d.jour, 1 - RECUL);
  const juger = (date: Jour | null, reste: number, projet: string): Pick<Risque, "niveau" | "raisons"> | null => {
    if (!date || !reste) return null;
    const n = ecartJours(d.jour, date), aFaire = `Il reste ${taches(reste)}`;
    if (n < 0) return { niveau: "retard", raisons: [`La date est passée depuis ${jours(-n)}`, aFaire] };
    const faites = d.finies.filter((f) => f.project_id === projet && f.terminee_le >= debut && f.terminee_le <= d.jour).length;
    const delai = n ? `${aFaire} et ${jours(n)}` : `${aFaire}, à finir aujourd'hui`;
    if (!faites) return n <= 7 ? { niveau: "danger", raisons: [delai, `Aucune tâche terminée depuis ${RECUL} jours`] } : null;
    const besoin = Math.ceil((reste * RECUL) / faites);
    return besoin > n + 1 ? { niveau: "danger", raisons: [delai, `${faites > 1 ? `${faites} tâches terminées` : "1 tâche terminée"} en ${RECUL} jours : à ce rythme, il faut environ ${jours(besoin)}`] } : null;
  };
  const projets = d.projets.flatMap((p): Risque[] => { const r = juger(p.echeance, p.total - p.terminees, p.id); return r ? [{ type: "projet", id: p.id, titre: p.nom, dans: null, href: `/projets/${p.id}`, ...r }] : []; });
  const jalons = d.jalons.flatMap((j): Risque[] => {
    const p = d.projets.find((x) => x.id === j.project_id), r = p && juger(j.date, d.taches.filter((t) => t.milestone_id === j.id).length, j.project_id);
    return r ? [{ type: "jalon", id: j.id, titre: j.titre, dans: p.nom, href: `/projets/${p.id}?vue=jalons`, ...r }] : [];
  });
  return [...projets, ...jalons].sort((a, b) => Number(b.niveau === "retard") - Number(a.niveau === "retard"));
}

export const DUREES = { semaine: { jours: 7, nom: "7 derniers jours" }, mois: { jours: 30, nom: "30 derniers jours" } } as const;
export type Duree = keyof typeof DUREES;

/** Les derniers jours, comparés aux jours juste avant. Aujourd'hui compte dans le travail, pas encore dans ce qui était prévu. */
export function bilanDe(activite: JourActif[], quoi: Duree, jour: Jour) {
  const n = DUREES[quoi].jours;
  const compter = (fin: Jour) => {
    const de = ajouterJours(fin, 1 - n), l = activite.filter((j) => j.jour >= de && j.jour <= fin), passes = l.filter((j) => j.jour < jour);
    const somme = (x: JourActif[], c: Exclude<keyof JourActif, "jour">) => x.reduce((t, j) => t + j[c], 0);
    return {
      minutes: somme(l, "travail") + somme(l, "concentration"), missions: somme(l, "missions"), taches: somme(l, "taches"), prevues: somme(passes, "prevues"), tenues: somme(passes, "tenues"),
      actifs: l.filter((j) => j.travail + j.concentration + j.missions + j.taches > 0).length,
    };
  };
  return { ...compter(jour), avant: compter(ajouterJours(jour, -n)) };
}
export type Bilan = ReturnType<typeof bilanDe>;
