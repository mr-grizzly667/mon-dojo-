import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { CONSIGNES, type preparerMessages } from "@/domain/assistant/contexte";
import { schemaReponse, type Brute } from "@/domain/assistant/propositions";

/** Sans clé, le reste de l'app marche normalement. */
export const iaBranchee = () => !!process.env.ANTHROPIC_API_KEY;

type Jetons = { entree: number; sortie: number } | null;
export type ReponseIA = { jetons: Jetons } & ({ texte: string; propositions: Brute[] } | { panne: "refus" | "longue" | "occupee" | "reglage" | "autre" });

/** Un seul appel par demande. `jetons` vaut null quand on ne sait pas ce qui a été compté. */
export async function appelerIA(modele: string, messages: ReturnType<typeof preparerMessages>): Promise<ReponseIA> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 40_000, maxRetries: 1 });
  let r: Anthropic.Message;
  try {
    r = await client.messages.create({ model: modele, max_tokens: 6000, system: CONSIGNES, messages, output_config: { effort: "medium", format: zodOutputFormat(schemaReponse) } });
  } catch (e) {
    // Jamais le contenu de la demande dans le journal technique.
    const statut = e instanceof Anthropic.APIError ? e.status : undefined, rien = { entree: 0, sortie: 0 };
    console.error("Assistant :", e instanceof Error ? e.name : "erreur", statut ?? "");
    if (!statut) return { panne: "autre", jetons: null }; // délai dépassé ou réseau : l'appel a peut-être été compté
    if (statut === 429 || statut >= 500) return { panne: "occupee", jetons: rien };
    return { panne: "reglage", jetons: rien }; // clé refusée, crédit épuisé, plafond atteint ou modèle inconnu
  }
  const u = r.usage, jetons = { entree: u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0), sortie: u.output_tokens };
  if (r.stop_reason === "refusal") return { panne: "refus", jetons };
  if (r.stop_reason === "max_tokens") return { panne: "longue", jetons };
  if (r.stop_reason !== "end_turn") return { panne: "autre", jetons };
  const texte = r.content.findLast((b) => b.type === "text")?.text;
  try {
    const lue = schemaReponse.safeParse(JSON.parse(texte ?? ""));
    if (lue.success && lue.data.reponse.trim()) return { texte: lue.data.reponse.trim().slice(0, 6000), propositions: lue.data.propositions, jetons };
  } catch { /* réponse illisible : même traitement que ci-dessous */ }
  return { panne: "autre", jetons };
}
