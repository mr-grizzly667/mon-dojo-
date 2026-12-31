import type { Metadata } from "next";
import Link from "next/link";
import { Champ, Formulaire } from "@/components/Formulaire";
import { SupprimerCompte } from "@/components/SupprimerCompte";
import { changerMotDePasse } from "@/server/compte";
import { journal } from "@/server/lecture";
import { moi } from "@/server/supabase";

export const metadata: Metadata = { title: "Sécurité" };

const ACTIONS = { mot_de_passe_change: "Mot de passe changé", donnees_exportees: "Données téléchargées", signalement_envoye: "Signalement envoyé", compte_supprime: "Compte supprimé", projet_supprime: "Projet supprimé",
  projet_deplace: "Projet déplacé", equipe_supprimee: "Équipe supprimée", membre_invite: "Invitation d'équipe créée", membre_retire: "Membre retiré d'une équipe", role_change: "Rôle changé dans une équipe",
  ia_activee: "IA activée", ia_desactivee: "IA désactivée", ia_changements: "Propositions de l'IA acceptées" } as const;

export default async function Securite() {
  const [{ profil }, lignes] = await Promise.all([moi(), journal()]);
  const date = new Intl.DateTimeFormat("fr", { dateStyle: "long", timeStyle: "short", timeZone: profil.fuseau });
  return (
    <>
      <Link className="btn-texte self-start px-0" href="/profil">Retour au profil</Link>
      <h1>Sécurité du compte</h1>
      <section className="carte flex flex-col gap-4"><h2>Changer mon mot de passe</h2>
        <Formulaire action={changerMotDePasse} bouton="Changer le mot de passe">
          <input type="hidden" name="retour" value="securite" />
          <Champ nom="actuel" label="Mot de passe actuel" type="password" autoComplete="current-password" required />
          <Champ nom="mdp" label="Nouveau mot de passe" type="password" autoComplete="new-password" minLength={8} aide="8 caractères au minimum." required />
        </Formulaire>
        <Link className="btn-texte" href="/mot-de-passe">Mot de passe oublié</Link>
      </section>
      <section className="carte flex flex-col gap-3"><h2>Activité récente</h2>
        {lignes.length ? <ul className="divide-y divide-trait">{lignes.map((l) =>
          <li key={l.id} className="py-3"><p className="font-semibold">{ACTIONS[l.action]}</p><p className="text-sm text-doux">{date.format(new Date(l.cree_le))}</p></li>)}</ul>
          : <p className="text-doux">Rien pour le moment. Les changements de mot de passe et les téléchargements de données apparaîtront ici.</p>}
        <p className="text-sm text-doux">Une action que tu ne reconnais pas ? Change ton mot de passe.</p>
      </section>
      <SupprimerCompte />
    </>
  );
}
