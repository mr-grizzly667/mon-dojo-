export const CEINTURES = [
  { nom: "blanche", couleur: "#f4f1e6" }, { nom: "jaune", couleur: "#ffc61a" }, { nom: "orange", couleur: "#f28522" }, { nom: "verte", couleur: "#2f9e5b" },
  { nom: "bleue", couleur: "#2f6fd6" }, { nom: "marron", couleur: "#7a4a2b" }, { nom: "noire", couleur: "#1b1b22" },
] as const;

/** Part des minutes d'une étape à terminer pour obtenir sa ceinture. */
export const PART_MINIMUM = 0.6;

type Etape = { id: string; titre: string; validee_le: string | null };
type Mission = { step_id: string | null; minutes: number; statut: "a_faire" | "faite" };

/** La dernière étape donne toujours la noire ; avec peu d'étapes, on saute des couleurs. */
export const niveauEtape = (rang: number, total: number) => Math.round((rang * 6) / total);

/**
 * Une ceinture demande deux choses : le critère de l'étape validé et 60 % de ses minutes terminées.
 * `acquis` : plus haute ceinture déjà obtenue. Elle ne se perd pas si le programme change.
 */
export function calculerCeinture(etapes: Etape[], missions: Mission[], acquis = 0) {
  const lignes = etapes.map((e, i) => {
    const siennes = missions.filter((m) => m.step_id === e.id), total = siennes.reduce((t, m) => t + m.minutes, 0);
    const faites = siennes.reduce((t, m) => t + (m.statut === "faite" ? m.minutes : 0), 0);
    const requis = Math.ceil(total * PART_MINIMUM), manque = Math.max(0, requis - faites);
    return { id: e.id, titre: e.titre, niveau: niveauEtape(i + 1, etapes.length), validee: !!e.validee_le, faites, requis, part: requis ? Math.min(1, faites / requis) : 1, manque, gagnee: !!e.validee_le && !manque };
  });
  const calcule = Math.max(0, ...lignes.filter((l) => l.gagnee).map((l) => l.niveau)), niveau = Math.max(acquis, calcule);
  return {
    calcule, niveau, lignes,
    // Plus de 6 étapes : la même couleur sert deux fois, la seconde fois avec une barrette.
    barrettes: Math.max(0, lignes.filter((l) => l.gagnee && l.niveau === niveau).length - 1),
    // La prochaine étape qui apporte une couleur ou une barrette.
    prochaine: lignes.find((l) => !l.gagnee && l.niveau >= niveau) ?? null,
  };
}
export type EtatCeinture = ReturnType<typeof calculerCeinture>;
export type LigneCeinture = EtatCeinture["lignes"][number];

/** Combien de missions du programme couvrent ce qui manque, et la date de la dernière. Sans date si le programme n'en a pas assez. */
export function prevoir(ligne: Pick<LigneCeinture, "id" | "manque">, missions: (Mission & { date: string; position?: number })[]) {
  let reste = ligne.manque, nombre = 0;
  if (reste) for (const m of missions.filter((x) => x.step_id === ligne.id && x.statut === "a_faire").sort((a, b) => a.date.localeCompare(b.date) || (a.position ?? 0) - (b.position ?? 0))) {
    nombre++; reste -= m.minutes;
    if (reste <= 0) return { nombre, date: m.date as string | null };
  }
  return { nombre, date: null };
}

/** Pour chaque couleur de l'objectif : ce qu'il faut faire pour la gagner. Rien n'est inventé, tout vient du programme. */
export function detaillerCeintures(etat: EtatCeinture, etapes: { id: string; critere: string }[], missions: (Mission & { id: string; date: string; position: number; titre: string })[], obtenues: { niveau: number; obtenue_le: string }[]) {
  const niveaux = [...new Set([0, etat.niveau, ...etat.lignes.map((l) => l.niveau)])].sort((a, b) => a - b);
  return niveaux.map((niveau) => {
    const siennes = etat.lignes.filter((l) => l.niveau === niveau), rang = siennes.length ? etat.lignes.indexOf(siennes[0]) : 0;
    return {
      niveau, acquise: niveau <= etat.niveau, ici: niveau === etat.niveau, obtenue: obtenues.find((o) => o.niveau === niveau)?.obtenue_le ?? null,
      // Le chemin se fait dans l'ordre : on dit combien d'étapes viennent d'abord.
      avant: etat.lignes.slice(0, rang).filter((l) => !l.gagnee).length,
      etapes: siennes.map((l) => ({
        ...l, critere: etapes.find((e) => e.id === l.id)?.critere ?? "", ...prevoir(l, missions),
        missions: l.manque ? missions.filter((m) => m.step_id === l.id && m.statut === "a_faire").sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position).slice(0, 3).map(({ id, titre, minutes }) => ({ id, titre, minutes })) : [],
      })),
    };
  });
}
export type FicheCeinture = ReturnType<typeof detaillerCeintures>[number];
