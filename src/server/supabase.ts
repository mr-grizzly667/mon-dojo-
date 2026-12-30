import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { aujourdhui } from "@/domain/dates";

export async function creerClient() {
  const pot = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => pot.getAll(),
      setAll: (liste) => {
        // Un composant serveur ne peut pas écrire de cookie : proxy.ts s'en charge.
        try { liste.forEach(({ name, value, options }) => pot.set(name, value, options)); } catch {}
      },
    },
  });
}

export type Profil = { id: string; prenom: string; fuseau: string; theme: "auto" | "clair" | "sombre" };

/** Personne connectée, ou retour à la connexion. Une seule lecture par requête. */
export const moi = cache(async () => {
  const sb = await creerClient();
  const { data } = await sb.auth.getClaims();
  if (!data?.claims) redirect("/connexion");
  const { data: profil, error } = await sb.from("profiles").select("id,prenom,fuseau,theme").eq("id", data.claims.sub).maybeSingle();
  if (error) throw new Error(error.message);
  if (!profil) redirect("/connexion");
  const p = profil as Profil;
  return { sb, profil: p, jour: aujourdhui(p.fuseau) };
});
