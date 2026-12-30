import type { Metadata } from "next";
import Link from "next/link";
import { ChoixFuseau } from "@/components/ChoixFuseau";
import { Deconnexion } from "@/components/Deconnexion";
import { Installer } from "@/components/Installer";
import { Champ, Formulaire } from "@/components/Formulaire";
import { enregistrerProfil } from "@/server/compte";
import { moi } from "@/server/supabase";

export const metadata: Metadata = { title: "Profil" };

export default async function Profil() {
  const { profil } = await moi();
  return (
    <>
      <h1>Profil</h1>
      <Formulaire action={enregistrerProfil} bouton="Enregistrer">
        <Champ nom="prenom" label="Prénom ou surnom" defaultValue={profil.prenom} maxLength={40} required />
        <ChoixFuseau valeur={profil.fuseau} />
        <fieldset><legend className="etiquette">Apparence</legend>
          <div className="grid grid-cols-3 gap-2">{[["auto", "Comme le téléphone"], ["clair", "Clair"], ["sombre", "Sombre"]].map(([v, n]) =>
            <label key={v} className="choix"><input type="radio" name="theme" value={v} className="sr-only" defaultChecked={profil.theme === v} />{n}</label>)}</div>
        </fieldset>
      </Formulaire>
      <Link className="btn-bord" href="/rappels">Régler mes rappels</Link>
      <Link className="btn-bord" href="/securite">Sécurité du compte</Link>
      <Installer />
      <section className="carte flex flex-col gap-3"><h2>Mes données</h2>
        <p>Tes objectifs, missions, notes, bilans, projets, événements et cibles dans un seul fichier.</p>
        <a className="btn-bord" href="/api/export" download>Télécharger mes données</a>
        <Link className="btn-texte" href="/confidentialite">Lire la page Confidentialité</Link></section>
      <Deconnexion />
    </>
  );
}
