import type { Metadata } from "next";
import { Champ, Formulaire } from "@/components/Formulaire";
import { PageCompte } from "@/components/PageCompte";
import { changerMotDePasse } from "@/server/compte";
import { moi } from "@/server/supabase";

export const metadata: Metadata = { title: "Nouveau mot de passe" };

export default async function NouveauMotDePasse() {
  await moi();
  return (
    <PageCompte titre="Nouveau mot de passe" intro="Choisis un mot de passe que tu n'utilises nulle part ailleurs.">
      <Formulaire action={changerMotDePasse} bouton="Enregistrer">
        <Champ nom="mdp" label="Nouveau mot de passe" type="password" autoComplete="new-password" minLength={8} aide="8 caractères au minimum." required />
      </Formulaire>
    </PageCompte>
  );
}
