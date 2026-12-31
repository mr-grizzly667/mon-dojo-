import type { Metadata } from "next";
import Link from "next/link";
import { PagePublique } from "@/components/PagePublique";

export const metadata: Metadata = { title: "Contact", description: "Comment joindre la personne qui gère Mon Dojo." };

export default function Contact() {
  const adresse = process.env.CONTACT_EMAIL;
  return (
    <PagePublique titre="Contact" intro="Une question, un problème ou une idée ?">
      <section className="carte flex flex-col gap-3"><h2>Écrire un e-mail</h2>
        {adresse ? <><p>Explique ce que tu voulais faire et ce qui s'est affiché. N'envoie jamais ton mot de passe.</p><a className="btn-bord wrap-anywhere" href={`mailto:${adresse}`}>{adresse}</a></>
          : <p>L'adresse de contact n'est pas encore ouverte. Elle s'affichera ici.</p>}</section>
      <section className="carte flex flex-col gap-3"><h2>Souvent plus rapide</h2><ul className="flex list-disc flex-col gap-2 pl-5">
        <li>Mot de passe oublié : <Link className="font-semibold underline" href="/mot-de-passe">reçois un lien pour le changer</Link>.</li>
        <li>Changer d'offre : ouvre <Link className="font-semibold underline" href="/offre">Mon offre</Link> et envoie une demande.</li>
        <li>Message blessant de ton binôme : sur la page <Link className="font-semibold underline" href="/binome">Binôme</Link>, touche «&nbsp;Signaler un problème&nbsp;».</li>
        <li>Télécharger tes données ou supprimer ton compte : c'est dans ton <Link className="font-semibold underline" href="/profil">profil</Link>.</li></ul></section>
    </PagePublique>
  );
}
