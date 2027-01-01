import type { Jour } from "../dates";

export type NoteCarnet = { id: string; note: string; titre: string; objectif: string; date: Jour };
type Faite = { id: string; goal_id: string; titre: string; faite_date: Jour | null; position: number };

/** Les notes des missions faites, de la plus récente à la plus ancienne. */
export function assemblerCarnet(missions: Faite[], notes: { mission_id: string; note: string }[]): NoteCarnet[] {
  const textes = new Map(notes.map((n) => [n.mission_id, n.note]));
  return missions.flatMap((m) => (m.faite_date && textes.has(m.id) ? [{ id: m.id, note: textes.get(m.id)!, titre: m.titre, objectif: m.goal_id, date: m.faite_date, position: m.position }] : []))
    .sort((a, b) => b.date.localeCompare(a.date) || b.position - a.position).map(({ position: _, ...n }) => n);
}

const simple = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Chaque mot doit se trouver dans la note ou dans le titre de la mission. Les accents et les majuscules ne comptent pas. */
export function filtrerNotes(notes: NoteCarnet[], texte: string, objectif: string) {
  const mots = simple(texte).split(/\s+/).filter(Boolean);
  return notes.filter((n) => { if (objectif && n.objectif !== objectif) return false; const t = simple(`${n.note} ${n.titre}`); return mots.every((m) => t.includes(m)); });
}
