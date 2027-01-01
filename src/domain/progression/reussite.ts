import { ajouterJours, type Jour } from "../dates";
import { calculerCeinture } from "./ceintures";
import { serieDeTous, type Pause, type Suivi } from "./evolution";

type Mission = { id: string; step_id: string | null; date: Jour; faite_date: Jour | null; minutes: number; statut: "a_faire" | "faite" };

/** Ce que cette mission a changé : on compare le programme avec et sans elle. La série compte aussi les `autres` objectifs de la personne. */
export function calculerReussite(o: { etapes: Parameters<typeof calculerCeinture>[0]; missions: Mission[]; manques: Jour[]; pauses: Pause[]; acquis: number; mission: string; jour: Jour; autres?: Suivi[] }) {
  const sans = o.missions.map((m) => (m.id === o.mission ? { ...m, statut: "a_faire" as const, faite_date: null } : m));
  const serie = (l: Mission[]) => serieDeTous([{ missions: l, manques: o.manques, pauses: o.pauses }, ...(o.autres ?? [])], o.jour).serie;
  const apres = calculerCeinture(o.etapes, o.missions, o.acquis), avant = calculerCeinture(o.etapes, sans), p = apres.prochaine;
  return {
    serie: { avant: serie(sans), apres: serie(o.missions) },
    niveau: apres.niveau,
    nouvelle: apres.calcule > avant.calcule && apres.calcule === apres.niveau,
    vers: p && { niveau: p.niveau, barrette: p.niveau === apres.niveau, titre: p.titre, manque: p.manque, avant: avant.lignes.find((l) => l.id === p.id)!.part, apres: p.part },
  };
}
export type Reussite = ReturnType<typeof calculerReussite>;

/** « Demain », ou la date si la prochaine mission est plus loin. */
export const estDemain = (date: Jour, jour: Jour) => date === ajouterJours(jour, 1);
