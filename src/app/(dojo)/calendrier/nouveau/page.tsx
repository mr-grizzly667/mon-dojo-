import type { Metadata } from "next";
import Link from "next/link";
import { Formulaire } from "@/components/Formulaire";
import { estJour } from "@/domain/dates";
import { endroits } from "@/server/lecture-equipes";
import { choixTaches } from "@/server/lecture-productivite";
import { creerEvenement } from "@/server/productivite";
import { moi } from "@/server/supabase";
import { ChampsEvenement } from "../ChampsEvenement";

export const metadata: Metadata = { title: "Nouvel événement" };

export default async function Nouveau({ searchParams }: { searchParams: Promise<{ jour?: string | string[] }> }) {
  const [{ jour }, q, choix, ou] = await Promise.all([moi(), searchParams, choixTaches(), endroits()]);
  const date = typeof q.jour === "string" && estJour(q.jour) ? q.jour : jour;
  return (
    <>
      <Link className="btn-texte self-start px-0" href={`/calendrier?jour=${date}`}>Retour au calendrier</Link>
      <h1>Nouvel événement</h1>
      <section className="carte"><Formulaire action={creerEvenement} bouton="Ajouter au calendrier"><ChampsEvenement choix={choix} endroits={ou} e={{ titre: "", description: "", date, debut: null, fin: null, task_id: null, rappel: null }} /></Formulaire></section>
    </>
  );
}
