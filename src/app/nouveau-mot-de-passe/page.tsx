import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Champ, Formulaire } from "@/components/Formulaire";
import { PageCompte } from "@/components/PageCompte";
import { changerMotDePasse } from "@/server/compte";
import { lienRecent } from "@/domain/session";
import { moi } from "@/server/supabase";

export const metadata: Metadata = { title: "Nouveau mot de passe" };

export default async function NouveauMotDePasse() {
  const { sb } = await moi();
  const { data } = await sb.auth.getClaims();
  // Sans lien récent, le changement se fait avec le mot de passe actuel.
  if (!lienRecent(data?.claims.amr, Date.now())) redirect("/securite");
  return (
    <PageCompte titre="Nouveau mot de passe" intro="Choisis un mot de passe que tu n'utilises nulle part ailleurs.">
      <Formulaire action={changerMotDePasse} bouton="Enregistrer">
        <Champ nom="mdp" label="Nouveau mot de passe" type="password" autoComplete="new-password" minLength={8} aide="8 caractères au minimum." required />
      </Formulaire>
    </PageCompte>
  );
}
