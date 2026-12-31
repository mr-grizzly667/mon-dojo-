import type { Metadata } from "next";
import Link from "next/link";
import { ChoixFuseau } from "@/components/ChoixFuseau";
import { Champ, Formulaire } from "@/components/Formulaire";
import { PageCompte } from "@/components/PageCompte";
import { inscrire } from "@/server/compte";

export const metadata: Metadata = { title: "Créer un compte" };

export default function Inscription() {
  return (
    <PageCompte titre="Entre dans le dojo" intro="Un compte garde tes objectifs et ta progression en sécurité.">
      <Formulaire action={inscrire} bouton="Créer mon compte">
        <Champ nom="prenom" label="Prénom ou surnom" autoComplete="given-name" maxLength={40} required />
        <Champ nom="email" label="Adresse e-mail" type="email" autoComplete="email" required />
        <Champ nom="mdp" label="Mot de passe" type="password" autoComplete="new-password" minLength={8} aide="8 caractères au minimum." required />
        <ChoixFuseau />
      </Formulaire>
      <p className="text-sm text-doux">En créant un compte, tu acceptes les <Link className="font-semibold underline" href="/conditions">conditions d'utilisation</Link>. Ce que l'app garde et qui le voit : <Link className="font-semibold underline" href="/confidentialite">Confidentialité</Link>.</p>
      <Link className="btn-texte" href="/connexion">J'ai déjà un compte</Link>
    </PageCompte>
  );
}
