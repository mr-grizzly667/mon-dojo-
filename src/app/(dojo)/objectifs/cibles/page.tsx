import type { Metadata } from "next";
import Link from "next/link";
import { Champ } from "@/components/Formulaire";
import { PERIODES } from "@/domain/productivite/cibles";
import { cibles } from "@/server/lecture-productivite";
import { ajouterSaisie } from "@/server/productivite";
import { Ajout } from "../../projets/Actions";
import { OngletsObjectifs } from "../Onglets";
import { EtatCible } from "./Cible";

export const metadata: Metadata = { title: "Cibles chiffrées" };

export default async function Cibles() {
  const liste = await cibles();
  return (
    <div className="large flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3"><h1>Mes objectifs</h1>{liste.length > 0 && <Link className="btn" href="/objectifs/cibles/nouvelle">Nouvelle cible</Link>}</header>
      <OngletsObjectifs ici="cibles" />
      {!liste.length && <section className="carte flex flex-col gap-3"><h2>Un nombre à atteindre, chaque semaine ou chaque mois</h2>
        <p>Par exemple : lire 100 pages par semaine, ou travailler 20 heures par mois. Le compteur repart de zéro à chaque période, et l'app garde les résultats passés.</p>
        <Link className="btn self-start" href="/objectifs/cibles/nouvelle">Créer ma première cible</Link></section>}
      <ul className="grid gap-3 lg:grid-cols-2">{liste.map((c) => (
        <li key={c.id} className="carte flex flex-col gap-3">
          <div className="flex items-start justify-between gap-3"><h2 className="min-w-0 wrap-anywhere">{c.nom}</h2><span className="shrink-0 text-sm text-doux">{PERIODES[c.periode]}</span></div>
          <EtatCible c={c} />
          {c.source === "manuel" && <details><summary className="min-h-11 content-center font-semibold text-vent">Noter une avancée</summary>
            <Ajout action={ajouterSaisie.bind(null, c.id)} bouton="Ajouter"><Champ nom="valeur" id={`v-${c.id}`} label={`Combien en plus${c.unite ? ` (${c.unite})` : ""} ?`} inputMode="decimal" required /></Ajout></details>}
          <Link className="btn-texte self-start px-0" href={`/objectifs/cibles/${c.id}`} aria-label={`Historique et réglages : ${c.nom}`}>Historique et réglages</Link>
        </li>))}</ul>
    </div>
  );
}
