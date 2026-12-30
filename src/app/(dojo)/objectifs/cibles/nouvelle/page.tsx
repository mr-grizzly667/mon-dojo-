import type { Metadata } from "next";
import Link from "next/link";
import { Formulaire } from "@/components/Formulaire";
import { creerCible } from "@/server/productivite";
import { ChampsCible } from "../ChampsCible";

export const metadata: Metadata = { title: "Nouvelle cible" };

export default function Nouvelle() {
  return (
    <>
      <Link className="btn-texte self-start px-0" href="/objectifs/cibles">Retour aux cibles</Link>
      <h1>Nouvelle cible</h1>
      <section className="carte"><Formulaire action={creerCible} bouton="Créer la cible"><ChampsCible /></Formulaire></section>
    </>
  );
}
