import type { Metadata } from "next";
import Link from "next/link";
import { ChoixFuseau } from "@/components/ChoixFuseau";
import { Champ, Formulaire } from "@/components/Formulaire";
import { Kaze } from "@/components/Kaze";
import { PageCompte } from "@/components/PageCompte";
import { inscrire } from "@/server/compte";
import dojo from "../bienvenue/dojo.webp";
import "./accueil.css";

export const metadata: Metadata = { title: "Créer un compte" };

/** Le message reçu quand on vient de passer la porte, depuis la page de bienvenue. */
function Accueil() {
  return (
    <header className="accueil">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={dojo.src} width={dojo.width} height={dojo.height} alt="" />
      <Kaze className="size-20" />
      <h1>Bienvenue dans le dojo</h1>
      <p>Ici, on avance un pas à la fois, à son rythme. Votre place est prête sur le tatami.</p>
      <p className="font-bold">Pour commencer, veuillez vous inscrire.</p>
    </header>
  );
}

export default async function Inscription({ searchParams }: { searchParams: Promise<{ depuis?: string | string[] }> }) {
  const arrive = (await searchParams).depuis === "dojo";
  return (
    <PageCompte titre="Entre dans le dojo" intro="Un compte garde tes objectifs et ta progression en sécurité." accueil={arrive ? <Accueil /> : undefined}>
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
