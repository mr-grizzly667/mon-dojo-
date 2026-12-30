import type { Metadata } from "next";
import Link from "next/link";
import { Formulaire } from "@/components/Formulaire";
import { endroits } from "@/server/lecture-equipes";
import { creerProjet } from "@/server/projets";
import { ChampsProjet, Choix } from "../Champs";

export const metadata: Metadata = { title: "Nouveau projet" };

export default async function Nouveau({ searchParams }: { searchParams: Promise<{ equipe?: string | string[] }> }) {
  const [q, ou] = await Promise.all([searchParams, endroits()]), choisi = typeof q.equipe === "string" && Object.hasOwn(ou, q.equipe) ? q.equipe : Object.keys(ou)[0];
  return (
    <>
      <Link className="btn-texte self-start px-0" href="/projets">Retour aux projets</Link>
      <h1>Nouveau projet</h1>
      <section className="carte"><Formulaire action={creerProjet} bouton="Créer le projet">{Object.keys(ou).length > 1 && <Choix nom="espace" label="Qui voit ce projet ?" options={ou} defaultValue={choisi} />}<ChampsProjet /></Formulaire></section>
    </>
  );
}
