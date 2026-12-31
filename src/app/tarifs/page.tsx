import type { Metadata } from "next";
import Link from "next/link";
import { CarteOffre } from "@/components/CarteOffre";
import { PiedPublic } from "@/components/PagePublique";
import { offres } from "@/server/lecture-offre";
import { creerClient } from "@/server/supabase";

export const metadata: Metadata = { title: "Tarifs", description: "Les offres de Mon Dojo : gratuite, seul ou en équipe." };

export default async function Tarifs() {
  const [liste, { data }] = await Promise.all([offres(), creerClient().then((sb) => sb.auth.getClaims())]), connecte = !!data?.claims;
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 p-5 pb-12">
      <header className="flex flex-col gap-2"><Link className="btn-texte self-start px-0" href={connecte ? "/offre" : "/bienvenue"}>{connecte ? "Retour à mon offre" : "Mon Dojo"}</Link>
        <h1>Commence gratuitement</h1><p className="max-w-xl">Les objectifs, les missions, les ceintures, les rappels et le binôme sont dans toutes les offres.</p></header>
      <ul className="grid gap-4 md:grid-cols-3">{liste.map((o) => (
        <li key={o.code}><CarteOffre offre={o}>{!connecte ? <Link className={o.code === "gratuit" ? "btn" : "btn-bord"} href="/inscription">Créer mon compte</Link>
          : o.code !== "gratuit" && <Link className="btn-bord" href={`/offre?choix=${o.code}#demande`}>Demander cette offre</Link>}</CarteOffre></li>))}</ul>
      <section className="carte flex max-w-2xl flex-col gap-3"><h2>Bon à savoir</h2><ul className="flex list-disc flex-col gap-2 pl-5">
        <li>Aucun paiement ne se fait sur ce site. Tu envoies une demande depuis ton compte, puis tu reçois une réponse avec la façon de payer.</li>
        <li>Rien ne se renouvelle tout seul. À la fin, tu reviens à l'offre gratuite.</li>
        <li>Si tu dépasses alors une limite, rien n'est effacé. Tu peux tout lire, modifier, télécharger et supprimer. Tu ne peux seulement plus en ajouter.</li>
        {!process.env.ANTHROPIC_API_KEY && <li>L'IA n'est pas encore ouverte. En attendant, Sensei Kaze donne des conseils calculés à partir de tes données.</li>}</ul></section>
      <PiedPublic />
    </main>
  );
}
