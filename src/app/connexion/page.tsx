import type { Metadata } from "next";
import Link from "next/link";
import { Champ, Formulaire } from "@/components/Formulaire";
import { PageCompte } from "@/components/PageCompte";
import { connecter } from "@/server/compte";

export const metadata: Metadata = { title: "Connexion" };

export default async function Connexion({ searchParams }: { searchParams: Promise<{ lien?: string; compte?: string }> }) {
  const { lien, compte } = await searchParams;
  return (
    <PageCompte titre="Content de te revoir" intro={compte === "supprime" ? "Ton compte et tes données sont effacés. Merci pour le chemin parcouru, et reviens quand tu veux." : lien ? "Ce lien a expiré ou a déjà servi. Essaie de te connecter, ou demande un nouveau lien." : "Connecte-toi pour voir tes missions du jour."}>
      <Formulaire action={connecter} bouton="Me connecter">
        <Champ nom="email" label="Adresse e-mail" type="email" autoComplete="email" required />
        <Champ nom="mdp" label="Mot de passe" type="password" autoComplete="current-password" required />
      </Formulaire>
      <div className="flex flex-col">
        <Link className="btn-bord" href="/inscription">Créer un compte</Link>
        <Link className="btn-texte" href="/mot-de-passe">Mot de passe oublié</Link>
      </div>
    </PageCompte>
  );
}
