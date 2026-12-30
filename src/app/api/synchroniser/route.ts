import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ajouterJours, estJour } from "@/domain/dates";
import { mettreAJourCeinture } from "@/server/ceintures";
import { moi } from "@/server/supabase";

const schema = z.object({ qui: z.uuid(), seances: z.array(z.object({
  id: z.uuid(), date: z.string().refine(estJour), minutes: z.number().int().min(0).max(1440), quantite: z.number().min(0).max(1e6).nullable(),
  difficulte: z.number().int().min(1).max(5).nullable(), note: z.string().max(2000),
})).max(50) });

/** Reçoit les missions terminées hors ligne. Renvoyer deux fois la même ne crée pas de doublon. */
export async function POST(req: Request) {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return Response.json({ erreur: "refusé" }, { status: 403 });
  const r = schema.safeParse(await req.json().catch(() => null));
  if (!r.success) return Response.json({ erreur: "invalide" }, { status: 400 });
  const { sb, profil, jour } = await moi();
  if (r.data.qui !== profil.id) return Response.json({ erreur: "autre compte" }, { status: 409 });
  const faites: string[] = [], refusees: string[] = [], objectifs = new Set<string>();
  for (const s of r.data.seances) {
    // L'horloge de l'appareil peut être fausse : la date reste entre il y a 30 jours et aujourd'hui.
    const plancher = ajouterJours(jour, -30), date = s.date > jour ? jour : s.date < plancher ? plancher : s.date;
    const { error } = await sb.rpc("terminer_mission", { p_mission: s.id, p_date: date, p_minutes: s.minutes, p_quantite: s.quantite, p_difficulte: s.difficulte, p_note: s.note });
    if (error?.message.includes("INTROUVABLE")) { refusees.push(s.id); continue; }
    if (error) continue; // panne passagère : l'appareil réessaiera
    faites.push(s.id);
    const { data } = await sb.from("missions").select("goal_id").eq("id", s.id).maybeSingle();
    if (data) objectifs.add(data.goal_id);
  }
  for (const g of objectifs) await mettreAJourCeinture(g);
  revalidatePath("/", "layout");
  return Response.json({ faites, refusees });
}
