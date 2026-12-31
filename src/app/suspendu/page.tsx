import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Deconnexion } from "@/components/Deconnexion";
import { PageCompte } from "@/components/PageCompte";
import { SupprimerCompte } from "@/components/SupprimerCompte";
import { connecte } from "@/server/supabase";

export const metadata: Metadata = { title: "Compte suspendu" };

export default async function Suspendu() {
  const { profil } = await connecte(), contact = process.env.CONTACT_EMAIL;
  if (!profil.suspendu_le) redirect("/");
  return (
    <PageCompte titre="Ton compte est suspendu" intro="Tu ne peux plus utiliser l'app pour le moment. Tes données sont toujours là, et elles restent à toi.">
      {profil.suspendu_motif && <p className="wrap-anywhere"><strong>Raison : </strong>{profil.suspendu_motif}</p>}
      {contact && <p>Tu penses que c'est une erreur ? Écris à <a className="font-semibold text-vent underline underline-offset-4 wrap-anywhere" href={`mailto:${contact}`}>{contact}</a>.</p>}
      <a className="btn-bord" href="/api/export" download>Télécharger mes données</a>
      <Deconnexion />
      <SupprimerCompte />
    </PageCompte>
  );
}
