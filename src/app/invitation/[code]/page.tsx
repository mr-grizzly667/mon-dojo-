import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageCompte } from "@/components/PageCompte";
import { creerClient } from "@/server/supabase";
import { GarderInvitation } from "./Garder";

export const metadata: Metadata = { title: "Invitation", robots: { index: false } };

export default async function Invitation({ params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, 10);
  const { data } = await (await creerClient()).auth.getClaims();
  if (data?.claims) redirect(`/binome?code=${code}`);
  return (
    <PageCompte titre="Une invitation t'attend" intro="Mon Dojo t'aide à atteindre tes objectifs, une mission par jour. Quelqu'un veut avancer avec toi !">
      <GarderInvitation code={code} />
      <Link className="btn" href="/inscription">Créer mon compte</Link>
      <Link className="btn-bord" href="/connexion">J'ai déjà un compte</Link>
      <p className="text-sm text-doux">Garde ce code : {code.slice(0, 5)}-{code.slice(5)}. Il est valable 7 jours au plus.</p>
    </PageCompte>
  );
}
