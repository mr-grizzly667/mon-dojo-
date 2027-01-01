import { createClient } from "@supabase/supabase-js";
import { regrouper, type Avis } from "@/domain/equipe/avis";
import { composerRappel } from "@/domain/motivation/rappel";
import { envoyer, etatCle, type Appareil } from "@/server/push";

export const maxDuration = 30;

type Envoi = { jour: string; retour?: boolean; missions: { objectif: string; titre: string; minutes: number }[]; appareils: Appareil[] };

/** Appelée toutes les 5 minutes par la base, avec un laissez-passer à usage unique. */
export async function POST(req: Request) {
  const corps = await req.json().catch(() => null) as { jeton?: unknown } | null;
  if (typeof corps?.jeton !== "string" || !/^[0-9a-f-]{72}$/.test(corps.jeton)) return Response.json({ erreur: "refusé" }, { status: 403 });
  // Sans clé, on ne prend pas les rappels : ils partiront quand elle sera en place.
  const cle = etatCle();
  if (cle !== "ok") return Response.json({ erreur: cle }, { status: 503 });
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc("prendre_rappels", { p_jeton: corps.jeton });
  if (error || !data) return Response.json({ erreur: "refusé" }, { status: error ? 502 : 403 });
  // Une panne des notifications ne doit pas bloquer les rappels de missions.
  const suite = await sb.rpc("prendre_avis", { p_jeton: corps.jeton });
  if (suite.error) console.error("Notifications non lues", suite.error.message);
  const envois = [
    ...(data as Envoi[]).flatMap((e) => (e.appareils ?? []).map((a) => ({ a, n: composerRappel(e.jour, e.missions, e.retour) }))),
    ...((suite.data ?? []) as { avis: Avis[]; appareils: Appareil[] | null }[]).flatMap((e) => regrouper(e.avis).flatMap((n) => (e.appareils ?? []).map((a) => ({ a, n })))),
  ];
  const perdus = new Set<string>();
  let envoyes = 0;
  for (let i = 0; i < envois.length; i += 50) {
    await Promise.all(envois.slice(i, i + 50).map(async ({ a, n }) => { const r = await envoyer(a, n); if (r === "ok") envoyes++; if (r === "perdu") perdus.add(a.endpoint); }));
  }
  if (perdus.size) await sb.rpc("oublier_appareils", { p_jeton: corps.jeton, p_endpoints: [...perdus] });
  return Response.json({ envoyes, perdus: perdus.size });
}
