import type { Organisation, TacheLue } from "../analyse/types";
import { ajouterJours, ecartJours, jourSemaine, type Jour } from "../dates";
import { minutesDisponibles } from "./faisabilite";
import { jourOuvre, minutesDuJour, type Horaire } from "./horaire";

export type TacheAPlacer = Omit<TacheLue, "minutes" | "deduite"> & { minutes: number; estimee: boolean };
export type MissionPlan = {
  cle: string; date: Jour; titre: string; minutes: number; estimee: boolean; type: "normale" | "revision";
  /** Tâche d'origine, pour retrouver l'étape. */
  tache: number;
};
export type Options = {
  taches: TacheAPlacer[]; organisation: Organisation; horaire: Horaire; debut: Jour; fin?: Jour | null; revision: boolean;
  /** Programme déjà organisé par jour : garder ses journées, même plus longues que le temps choisi. */
  garderJournees: boolean;
};

const COURTE = 10, REGROUPEMENT = 20, REVISION = 45, HORIZON = 3650;
const lundi = (d: Jour) => ajouterJours(d, 1 - jourSemaine(d));
type Bloc = { titre: string; minutes: number; estimee: boolean; tache: number };

/** Réunit les tâches de moins de 10 min qui se suivent dans la même partie. */
function regrouper(taches: TacheAPlacer[], limite: number): Bloc[] {
  const blocs: (Bloc & { section: string | null; courte: boolean })[] = [];
  for (const t of taches) {
    const b = blocs.at(-1), courte = t.minutes < COURTE;
    if (b && courte && b.courte && b.section === t.section && b.minutes + t.minutes <= Math.min(REGROUPEMENT, limite) && b.titre.length + t.titre.length < 200) {
      b.titre += ` + ${t.titre}`; b.minutes += t.minutes; b.estimee ||= t.estimee;
    } else blocs.push({ titre: t.titre, minutes: t.minutes, estimee: t.estimee, tache: t.id, section: t.section, courte });
  }
  return blocs;
}

/** « Chapitre 2 » de 1 h 40 avec 45 min par jour → trois parties de 35, 35 et 30 min. */
export function diviserBloc<T extends { titre: string; minutes: number }>(b: T, limite: number): T[] {
  const n = Math.ceil(b.minutes / limite);
  if (n <= 1) return [b];
  const part = Math.min(limite, Math.ceil(b.minutes / n / 5) * 5);
  let reste = b.minutes;
  return Array.from({ length: n }, (_, i) => {
    const minutes = i === n - 1 ? reste : Math.min(part, reste - (n - 1 - i));
    reste -= minutes;
    return { ...b, titre: `${b.titre}, partie ${i + 1}/${n}`, minutes };
  });
}

/** Premier jour conseillé : celui du programme s'il est encore à venir. */
export function debutConseille(taches: Pick<TacheLue, "date" | "jourSemaine">[], aujourdhui: Jour): Jour {
  const premiere = taches.find((t) => t.date)?.date;
  if (premiere) return premiere >= aujourdhui ? premiere : aujourdhui;
  const j = taches[0]?.jourSemaine;
  return j ? ajouterJours(aujourdhui, (j - jourSemaine(aujourdhui) + 7) % 7) : aujourdhui;
}

/** Jours de la semaine utilisés par le programme, ou null s'il n'en cite pas. */
export function joursDuProgramme(taches: Pick<TacheLue, "date" | "jourSemaine">[]): number[] | null {
  const j = new Set(taches.map((t) => t.jourSemaine ?? (t.date ? jourSemaine(t.date) : null)).filter((x) => x !== null));
  return j.size ? [...j].sort() : null;
}

export function planifier(o: Options) {
  const { horaire, debut } = o;
  const limite = Math.min(...horaire.map((h) => h.minutes));
  const dernierJour = Math.max(...horaire.map((h) => h.jour));
  const pris: Record<Jour, number> = {}, semainesServies = new Set<Jour>(), butoir = ajouterJours(debut, HORIZON);
  const missions: MissionPlan[] = [];
  const revisions = o.revision && horaire.length >= 2;
  const parJour = o.organisation === "jour";
  // Le dernier jour prévu de la semaine est gardé pour réviser, s'il y a eu du travail avant.
  const reserve = (d: Jour) => revisions && !parJour && jourSemaine(d) === dernierJour && semainesServies.has(lundi(d));
  const suivant = (d: Jour) => { let x = jourOuvre(horaire, d); while (reserve(x)) x = jourOuvre(horaire, ajouterJours(x, 1)); return x; };
  let curseur = debut;
  const poser = (b: Bloc, date: Jour, type: MissionPlan["type"] = "normale") => {
    missions.push({ ...b, cle: `m${missions.length}`, date, type });
    pris[date] = (pris[date] ?? 0) + b.minutes;
    if (type === "normale") { semainesServies.add(lundi(date)); curseur = date; }
  };
  const couler = (blocs: Bloc[], plusTot: Jour, cible = Infinity) => {
    for (const b of blocs.flatMap((x) => diviserBloc(x, limite))) {
      let d = suivant(curseur > plusTot ? curseur : plusTot);
      while (pris[d] && (pris[d] >= cible || pris[d] + b.minutes > minutesDuJour(horaire, d))) d = suivant(ajouterJours(d, 1));
      if (d > butoir) return false;
      poser(b, d);
    }
    return true;
  };

  const premiereSemaine = o.taches.find((t) => t.semaine !== null)?.semaine ?? 1;
  const debutSemaine = (n: number | null) => (n === null ? debut : ajouterJours(debut, Math.max(0, n - premiereSemaine) * 7));
  // Réunit les tâches qui se suivent et partagent le même jour, ou la même semaine.
  const groupes: TacheAPlacer[][] = [];
  for (const t of o.taches) {
    const g = groupes.at(-1)?.[0];
    const meme = g && (parJour ? t.groupe === null || g.groupe === t.groupe : o.organisation !== "semaine" || g.semaine === t.semaine);
    if (meme) groupes.at(-1)!.push(t); else groupes.push([t]);
  }

  let complet = true, deplaces = 0;
  if (parJour) {
    // Les dates d'origine ne valent que si la personne garde la date de début du programme.
    const datesValables = o.taches.find((t) => t.date)?.date === debut;
    let libre = debut;
    for (const g of groupes) {
      const t = g[0], plusTot = debutSemaine(t.semaine) > libre ? debutSemaine(t.semaine) : libre;
      let voulu: Jour | null = null;
      if (t.date && datesValables) voulu = t.date;
      else if (t.jourSemaine) voulu = ajouterJours(plusTot, (t.jourSemaine - jourSemaine(plusTot) + 7) % 7);
      const possible = voulu !== null && voulu >= libre && minutesDuJour(horaire, voulu) > 0;
      if (voulu && !possible) deplaces++;
      const d = possible ? voulu! : jourOuvre(horaire, plusTot), blocs = regrouper(g, limite);
      if (d > butoir) { complet = false; break; }
      if (o.garderJournees) blocs.forEach((b) => poser(b, d));
      else if (!couler(blocs, d)) { complet = false; break; }
      libre = ajouterJours(curseur, 1);
    }
  } else {
    for (const g of groupes) {
      const plusTot = o.organisation === "semaine" ? debutSemaine(g[0].semaine) : debut;
      let cible = Infinity;
      if (o.organisation === "semaine") {
        // On étale le contenu de la semaine sur ses jours, au lieu de tout mettre au début.
        const de = curseur > plusTot ? curseur : plusTot, total = g.reduce((s, t) => s + t.minutes, 0);
        const jours = minutesDisponibles(horaire, de, ajouterJours(plusTot, 6)).jours - (revisions ? 1 : 0);
        if (jours > 0) cible = Math.ceil(total / jours);
      }
      if (!couler(regrouper(g, limite), plusTot, cible)) { complet = false; break; }
    }
  }

  const derniere = missions.reduce((m, x) => (x.date > m ? x.date : m), debut);
  if (revisions) for (const semaine of [...semainesServies].sort()) {
    let d = ajouterJours(semaine, dernierJour - 1);
    if (parJour) {
      // Le programme fixe ses journées : on ne révise que s'il reste de la place.
      const dernierTravail = missions.filter((m) => m.type === "normale" && lundi(m.date) === semaine).reduce((m, x) => (x.date > m ? x.date : m), semaine);
      d = ajouterJours(dernierTravail, 1);
      while (lundi(d) === semaine && !minutesDuJour(horaire, d)) d = ajouterJours(d, 1);
      if (lundi(d) !== semaine) d = dernierTravail;
    }
    const place = minutesDuJour(horaire, d) - (pris[d] ?? 0), avant = missions.filter((m) => m.type === "normale" && m.date <= d).at(-1);
    if (place >= 10 && avant && d >= debut && (!o.fin || d <= o.fin)) poser({ titre: "Révision de la semaine", minutes: Math.min(REVISION, place), estimee: false, tache: avant.tache }, d, "revision");
  }
  missions.sort((a, b) => a.date.localeCompare(b.date)); // tri stable : l'ordre du programme est gardé

  return {
    missions, fin: derniere, complet, deplaces,
    besoin: missions.reduce((s, m) => s + m.minutes, 0),
    joursTropLongs: Object.entries(pris).filter(([d, m]) => m > minutesDuJour(horaire, d)).length,
  };
}

/** Le programme tient-il avant la date de fin ? Sinon, chiffre chaque solution en la simulant. */
export function verifierProgramme(o: Options & { fin: Jour }) {
  const p = planifier(o);
  const disponible = minutesDisponibles(o.horaire, o.debut, o.fin).total;
  if (p.complet && p.fin <= o.fin) return { ok: true as const, plan: p, disponible };
  let minutesParJour: number | null = null;
  const actuel = Math.max(...o.horaire.map((h) => h.minutes));
  for (let m = Math.floor(actuel / 5) * 5 + 5; m <= 240 && !minutesParJour; m += 5) {
    const essai = planifier({ ...o, horaire: o.horaire.map((h) => ({ ...h, minutes: m })) });
    if (essai.complet && essai.fin <= o.fin) minutesParJour = m;
  }
  return {
    ok: false as const, plan: p, disponible, minutesParJour, dateProposee: p.complet ? p.fin : null,
    enTrop: p.missions.filter((m) => m.date > o.fin && m.type === "normale").reduce((s, m) => s + m.minutes, 0),
    jours: ecartJours(o.fin, p.fin),
  };
}

/** Propose des étapes à partir des chapitres ou des semaines du programme. 12 au maximum. */
export function etapesDuProgramme(taches: Pick<TacheLue, "id" | "section" | "semaine">[], resultat: string) {
  const noms: string[] = [], rang = new Map<number, number>();
  for (const t of taches) {
    const nom = t.section ?? (t.semaine !== null ? `Semaine ${t.semaine}` : noms.at(-1) ?? "Mon programme");
    if (!noms.includes(nom)) noms.push(nom);
    rang.set(t.id, noms.indexOf(nom));
  }
  const n = noms.length <= 12 ? noms.length : 6;
  const paquet = (i: number) => Math.floor((i * n) / noms.length);
  const etapes = Array.from({ length: n }, (_, k) => {
    const g = noms.filter((_, i) => paquet(i) === k), bref = (s: string) => s.slice(0, 50);
    const titre = g.length === 1 ? g[0].slice(0, 120) : `${bref(g[0])} à ${bref(g.at(-1)!)}`;
    return { titre, critere: k === n - 1 && resultat ? resultat : `J'ai terminé et compris : ${titre}`, taches: [] as string[] };
  });
  return { etapes, etapeDe: (tache: number) => paquet(rang.get(tache) ?? 0) };
}
