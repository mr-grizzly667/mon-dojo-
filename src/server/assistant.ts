"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { preparerContexte, preparerMessages } from "@/domain/assistant/contexte";
import { MAX_PROPOSITIONS, verifier } from "@/domain/assistant/propositions";
import { requis } from "@/domain/projet/schema";
import { ABSENT, bilan, champs, finir, uuid } from "./ecriture";
import { appelerIA, iaBranchee, type ReponseIA } from "./ia";
import { donneesAssistant, echanges } from "./lecture-assistant";
import { moi } from "./supabase";
import type { Retour } from "./types";

const PANNES = {
  refus: "Sensei Kaze ne peut pas répondre à cette demande. Essaie avec d'autres mots.", longue: "La réponse était trop longue. Pose une question plus précise.",
  occupee: "L'IA est très demandée en ce moment. Réessaie dans quelques minutes.", reglage: "L'IA est en pause pour le moment. Les conseils du site marchent toujours.", autre: "Sensei Kaze n'a pas pu répondre. Réessaie dans un instant.",
};
const RENDUE = " Cette demande n'est pas comptée.";
const REFUS: [string, string][] = [
  ["ACCORD_IA", "Active d'abord l'IA."], ["QUOTA_IA", "Tu as utilisé toutes tes demandes de ce mois-ci. Elles reviennent le 1er du mois. Les conseils du site marchent toujours."],
  ["PLAFOND_IA", "L'IA est en pause jusqu'au mois prochain. Les conseils du site marchent toujours."], ["IA_COUPEE", PANNES.reglage], ["TROP_DE_REQUETES", "Tu as fait beaucoup de demandes. Réessaie dans une heure."],
];

export async function accorderIA(oui: boolean): Promise<Retour> {
  const { error } = await (await moi()).sb.rpc("accorder_ia", { p_oui: oui === true });
  if (error?.message.includes("TROP_DE_REQUETES")) return { erreur: "Tu as changé ce réglage plusieurs fois. Réessaie dans une heure." };
  return finir({ data: null, error });
}

const schemaDemande = z.object({ question: requis(1000, "Écris ta question."), conversation: uuid.optional().catch(undefined), tache: uuid.optional().catch(undefined) });

export async function demander(_: Retour, f: FormData): Promise<Retour> {
  const r = schemaDemande.safeParse(champs(f));
  if (!r.success) return { erreur: r.error.issues[0].message };
  if (!iaBranchee()) return { erreur: PANNES.reglage };
  const { sb } = await moi(), { question, conversation, tache } = r.data;
  // On lit d'abord : si la lecture échoue, aucune demande n'est comptée.
  const [d, avant] = await Promise.all([donneesAssistant(), conversation ? echanges(conversation) : []]);
  const { texte, reperes } = preparerContexte(d, tache), messages = preparerMessages(avant, texte, question);
  const { data, error } = await sb.rpc("reserver_ia");
  if (error) return { erreur: REFUS.find(([c]) => error.message.includes(c))?.[1] ?? PANNES.autre };
  const { id, modele } = data as { id: string; modele: string };
  const rep = await appelerIA(modele, messages).catch((): ReponseIA => ({ panne: "autre", jetons: null }));
  const conclure = (reponse: string | null, propositions: unknown[] = []) => sb.rpc("conclure_ia", {
    p_id: id, p_entree: rep.jetons?.entree ?? null, p_sortie: rep.jetons?.sortie ?? null, p_conversation: conversation ?? null, p_question: question, p_reponse: reponse, p_propositions: propositions,
  });
  if ("panne" in rep) {
    const fin = await conclure(null);
    return { erreur: PANNES[rep.panne] + (fin.error ? "" : RENDUE) };
  }
  const { gardees, retirees } = verifier(rep.propositions, d, reperes);
  const note = retirees ? `\n\n${retirees > 1 ? `${retirees} propositions n'étaient pas possibles : le site les a retirées.` : "1 proposition n'était pas possible : le site l'a retirée."}` : "";
  const fin = await conclure(rep.texte + note, gardees);
  if (fin.error) return { erreur: PANNES.autre };
  revalidatePath("/assistant");
  // Pas de conversation : l'accord a été retiré pendant la réponse.
  redirect(fin.data ? `/assistant?c=${fin.data as string}` : "/assistant");
}

const schemaChoix = z.array(z.number().int().min(0).max(MAX_PROPOSITIONS - 1)).max(MAX_PROPOSITIONS);
/** Applique seulement ce que la personne a coché, tel que la base l'a gardé. Une liste vide veut dire « non merci ». */
export async function confirmerPropositions(message: number, choix: number[]): Promise<Retour> {
  const r = schemaChoix.safeParse(choix);
  if (!r.success || !Number.isSafeInteger(message)) return { erreur: ABSENT };
  const { error } = await (await moi()).sb.rpc("appliquer_propositions", { p_message: message, p_choix: [...new Set(r.data)] });
  if (!error) { revalidatePath("/", "layout"); return { ok: r.data.length ? "C'est enregistré." : "D'accord, rien ne change." }; }
  const m = error.message, change = m.match(/A_CHANGE:(.*)/)?.[1];
  if (change) return { erreur: `« ${change} » a changé depuis cette proposition. Rien n'a été modifié : décoche cette ligne ou pose à nouveau ta question.` };
  if (m.includes("DEJA_FAIT")) return { erreur: "Ces propositions ont déjà reçu une réponse. Recharge la page." };
  if (m.includes("TROP_VIEUX")) return { erreur: "Ces propositions sont trop anciennes. Rien n'a été modifié : pose à nouveau ta question." };
  if (error.code === "23514") return { erreur: "Un de ces changements n'est pas possible. Rien n'a été modifié." };
  return { erreur: `${bilan({ data: null, error })} Rien n'a été modifié.` };
}

export async function supprimerConversation(id: string): Promise<Retour> {
  if (!uuid.safeParse(id).success) return { erreur: ABSENT };
  const fin = finir(await (await moi()).sb.from("ai_conversations").delete().eq("id", id).select("id"));
  if (fin.erreur) return fin;
  redirect("/assistant");
}
