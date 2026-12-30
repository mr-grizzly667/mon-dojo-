import "server-only";
import { calculerCeinture } from "@/domain/progression/ceintures";
import { objectif } from "./lecture";
import { moi } from "./supabase";

/** Note la ceinture méritée. La mission ou l'étape est déjà enregistrée : un échec ici ne doit pas la faire croire perdue. */
export async function mettreAJourCeinture(goalId: string, annulation = false) {
  try {
    const { sb, jour } = await moi(), o = await objectif(goalId);
    if (!o) return;
    const { calcule } = calculerCeinture(o.etapes, o.missions);
    if (!annulation && (!calcule || o.ceintures.some((c) => c.niveau === calcule))) return;
    const { error } = await sb.rpc("noter_ceinture", { p_goal: goalId, p_niveau: calcule, p_date: jour, p_retirer: annulation });
    if (error) throw new Error(error.message);
  } catch (e) { console.error("Ceinture non enregistrée", e); }
}
