import type { Metadata } from "next";
import Link from "next/link";
import { Champ, Formulaire } from "@/components/Formulaire";
import { ROLES } from "@/domain/equipe/schema";
import { creerEquipe } from "@/server/equipes";
import { equipes } from "@/server/lecture-equipes";
import { OngletsProjets } from "../projets/Onglets";
import { OuvrirInvitation } from "./Actions";

export const metadata: Metadata = { title: "Équipes" };

export default async function Equipes() {
  const liste = await equipes();
  return (
    <div className="large flex flex-col gap-5">
      <h1>Mes équipes</h1>
      <OngletsProjets actif="equipes" />
      {liste.length > 0 ? <ul className="grid gap-3 lg:grid-cols-2">{liste.map((e) => (
        <li key={e.id}><Link href={`/equipes/${e.id}`} className="carte flex h-full items-center gap-3">
          <span className="min-w-0 flex-1"><strong className="block wrap-anywhere">{e.nom}</strong><span className="block text-sm text-doux">{e.membres.length > 1 ? `${e.membres.length} personnes` : "Toi seulement"} · {ROLES[e.role]}</span></span><span aria-hidden="true" className="text-doux">→</span></Link></li>))}</ul>
        : <section className="carte flex flex-col gap-2"><h2>Une équipe partage ses projets</h2><p>Chacun voit les mêmes tâches, peut en prendre une et laisser un commentaire. Tes objectifs et tes projets personnels restent à toi.</p></section>}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="carte flex flex-col gap-4"><h2>Créer une équipe</h2><Formulaire action={creerEquipe} bouton="Créer l'équipe"><Champ nom="nom" label="Nom de l'équipe" placeholder="Boutique du quartier" maxLength={60} required /></Formulaire></section>
        <section className="carte flex flex-col gap-4"><h2>J'ai reçu une invitation</h2><OuvrirInvitation /></section>
      </div>
    </div>
  );
}
