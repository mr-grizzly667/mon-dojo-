import type { Metadata } from "next";
import Link from "next/link";
import { Formulaire } from "@/components/Formulaire";
import { creerProjet } from "@/server/projets";
import { ChampsProjet } from "../Champs";

export const metadata: Metadata = { title: "Nouveau projet" };

export default function Nouveau() {
  return (
    <>
      <Link className="btn-texte self-start px-0" href="/projets">Retour aux projets</Link>
      <h1>Nouveau projet</h1>
      <section className="carte"><Formulaire action={creerProjet} bouton="Créer le projet"><ChampsProjet /></Formulaire></section>
    </>
  );
}
