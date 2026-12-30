import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { lireCodeEquipe } from "@/domain/equipe/schema";
import { PageCompte } from "@/components/PageCompte";
import { creerClient } from "@/server/supabase";
import { GarderInvitation } from "./Garder";

export const metadata: Metadata = { title: "Invitation", robots: { index: false } };

export default async function Invitation({ params }: { params: Promise<{ code: string }> }) {
  const recu = decodeURIComponent((await params).code).slice(0, 60), equipe = lireCodeEquipe(recu);
  const code = equipe ?? recu.toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, 10);
  const { data } = await (await creerClient()).auth.getClaims();
  if (data?.claims) redirect(`${equipe ? "/equipes/rejoindre" : "/binome"}?code=${code}`);
  return (
    <PageCompte titre="Une invitation t'attend" intro={equipe ? "Quelqu'un veut partager les projets de son équipe avec toi sur Mon Dojo. Crée ton compte ou connecte-toi pour voir de qui il s'agit." : "Mon Dojo t'aide à atteindre tes objectifs, une mission par jour. Quelqu'un veut avancer avec toi !"}>
      <GarderInvitation code={code} />
      <Link className="btn" href="/inscription">Créer mon compte</Link>
      <Link className="btn-bord" href="/connexion">J'ai déjà un compte</Link>
      <p className="text-sm text-doux">{equipe ? "Ce lien sert à une seule personne et il est valable 7 jours au plus." : `Garde ce code : ${code.slice(0, 5)}-${code.slice(5)}. Il est valable 7 jours au plus.`}</p>
    </PageCompte>
  );
}
