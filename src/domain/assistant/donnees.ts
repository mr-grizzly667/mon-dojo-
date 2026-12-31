import type { Jour } from "../dates";
import type { JourActif } from "../productivite/cibles";
import type { Priorite, StatutTache } from "../projet/schema";

export type ProjetVu = { id: string; nom: string; echeance: Jour | null; total: number; terminees: number; equipe: string | null; modifiable: boolean };
export type TacheVue = {
  id: string; project_id: string; milestone_id: string | null; titre: string; priorite: Priorite; statut: StatutTache; debut: Jour | null; echeance: Jour | null;
  minutes_estimees: number | null; aMoi: boolean; modifiable: boolean;
};
export type MissionVue = { id: string; goal_id: string; titre: string; date: Jour; minutes: number };
export type JalonVu = { id: string; project_id: string; titre: string; date: Jour | null };
export type EvenementVu = { id: string; titre: string; date: Jour; debut: string | null; fin: string | null };

/** Ce que l'assistant regarde : des projets et objectifs actifs, et rien que la personne ne voie déjà. */
export type Donnees = {
  jour: Jour; projets: ProjetVu[]; taches: TacheVue[]; jalons: JalonVu[]; missions: MissionVue[]; evenements: EvenementVu[];
  objectifs: { id: string; nom: string; date_cible: Jour | null }[]; finies: { project_id: string; terminee_le: Jour }[]; activite: JourActif[];
};
