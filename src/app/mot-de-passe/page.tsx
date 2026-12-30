import type { Metadata } from "next";
import Link from "next/link";
import { Champ, Formulaire } from "@/components/Formulaire";
import { PageCompte } from "@/components/PageCompte";
import { demanderLien } from "@/server/compte";

export const metadata: Metadata = { title: "Mot de passe oublié" };

export default function MotDePasse() {
  return (
    <PageCompte titre="Mot de passe oublié" intro="Écris ton adresse e-mail. Tu recevras un lien pour en choisir un nouveau.">
      <Formulaire action={demanderLien} bouton="Recevoir le lien">
        <Champ nom="email" label="Adresse e-mail" type="email" autoComplete="email" required />
      </Formulaire>
      <Link className="btn-texte" href="/connexion">Retour à la connexion</Link>
    </PageCompte>
  );
}
