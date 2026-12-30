import type { COULEURS, SUIVIS } from "@/domain/objectif/schema";

export type Statut = "actif" | "pause" | "atteint" | "abandonne";
export type Objectif = {
  id: string; nom: string; icone: string; couleur: keyof typeof COULEURS; resultat: string; date_cible: string | null;
  suivi: keyof typeof SUIVIS; unite: string | null; quantite_seance: number | null; statut: Statut; termine_le: string | null;
};
export type Etape = { id: string; position: number; titre: string; critere: string; taches: string[]; validee_le: string | null };
export type Mission = {
  id: string; goal_id: string; step_id: string | null; date: string; position: number; titre: string; minutes: number;
  quantite: number | null; statut: "a_faire" | "faite"; faite_date: string | null; origine: "generee" | "modifiee" | "import";
};
export type Modele = {
  id: string; nom: string; description: string; icone: string; couleur: keyof typeof COULEURS; mots_cles: string[];
  suivi: keyof typeof SUIVIS; unite: string | null; quantite_seance: number | null; heures_indicatives: number | null;
  premiere_mission: string; etapes: { titre: string; critere: string; taches: string[] }[];
};
export type Ceinture = { niveau: number; obtenue_le: string; fetee: boolean };
export type Retour = { erreur?: string; ok?: string };
/** Vue limitée de l'autre : ni raison, ni notes, ni titres de missions. */
export type ObjectifPartage = {
  id: string; nom: string; icone: string; statut: Statut; programme: boolean; niveau: number;
  horaire: { jour: number; minutes: number }[]; etapes: { id: string; titre: string; validee_le: string | null }[];
  missions: { step_id: string | null; date: string; minutes: number; statut: "a_faire" | "faite"; faite_date: string | null }[];
  seances: { date: string; minutes: number }[]; manques: string[]; pauses: { debut: string; fin: string | null }[];
};
export type Binome = {
  depuis: string; prenom: string; jour: string; partages: { goal_id: string; programme: boolean }[]; objectifs: ObjectifPartage[];
  messages: { id: string; moi: boolean; type: "encouragement" | "message"; texte: string; cree_le: string }[];
};
