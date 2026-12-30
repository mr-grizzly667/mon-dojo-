import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { objectif } from "@/server/lecture";
import { Modifier } from "./Modifier";

export const metadata: Metadata = { title: "Modifier l'objectif" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const o = await objectif((await params).id);
  if (!o || o.statut === "atteint" || o.statut === "abandonne") notFound();
  return <Modifier id={o.id} importe={o.missions.some((m) => m.origine === "import")} depart={{
    nom: o.nom, icone: o.icone, couleur: o.couleur, raison: o.raison, resultat: o.resultat, date_cible: o.date_cible,
    jours: o.horaire.map((h) => h.jour), minutes: o.horaire[0]?.minutes ?? 30,
    etapes: o.etapes.map((e) => ({ id: e.id, titre: e.titre, critere: e.critere, taches: e.taches, validee: !!e.validee_le })),
  }} />;
}
