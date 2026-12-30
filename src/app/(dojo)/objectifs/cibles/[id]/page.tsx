import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Champ, Formulaire } from "@/components/Formulaire";
import { dire } from "@/domain/dates";
import { PERIODES } from "@/domain/productivite/cibles";
import { cibles, saisies } from "@/server/lecture-productivite";
import { ajouterSaisie, modifierCible, supprimerCible, supprimerSaisie } from "@/server/productivite";
import { moi } from "@/server/supabase";
import { Ajout, Confirmer, Retirer } from "../../../projets/Actions";
import { direValeur, direPeriode } from "../afficher";
import { ChampsCible } from "../ChampsCible";
import { EtatCible } from "../Cible";

export const metadata: Metadata = { title: "Cible" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { jour }, liste] = await Promise.all([params, moi(), cibles()]), c = liste.find((x) => x.id === id);
  if (!c) notFound();
  const notes = c.source === "manuel" ? await saisies(id) : [], passees = [...c.etat.passees].reverse();
  return (
    <>
      <Link className="btn-texte self-start px-0" href="/objectifs/cibles">Retour aux cibles</Link>
      <header><h1 className="wrap-anywhere">{c.nom}</h1><p className="text-doux">{PERIODES[c.periode]}</p></header>
      <section className="carte"><EtatCible c={c} /></section>
      {c.source === "manuel" && <section className="carte flex flex-col gap-3"><h2>Noter une avancée</h2>
        <Ajout action={ajouterSaisie.bind(null, id)} bouton="Ajouter"><div className="grid grid-cols-2 gap-3"><Champ nom="valeur" label={c.unite ? `En plus (${c.unite})` : "En plus"} inputMode="decimal" required /><Champ nom="date" label="Jour" type="date" defaultValue={jour} max={jour} required /></div></Ajout>
        {notes.length > 0 && <details><summary className="min-h-11 content-center font-semibold">Mes dernières notes</summary><ul className="divide-y divide-trait">{notes.map((n) => (
          <li key={n.id} className="flex items-center gap-3"><span className="flex-1 text-doux">{dire(n.date, true)}</span><strong>{direValeur(c, n.valeur)}</strong><Retirer nom={`${direValeur(c, n.valeur)}, ${dire(n.date, true)}`} action={supprimerSaisie.bind(null, n.id)} /></li>))}</ul></details>}</section>}
      <section className="carte"><h2>Périodes passées</h2>
        {passees.length ? <ul className="divide-y divide-trait">{passees.map((p) => (
          <li key={p.debut} className="flex items-center justify-between gap-3 py-3"><span className="first-letter:uppercase">{direPeriode(c.periode, p.debut, p.fin)}</span><span className="text-right"><strong>{direValeur(c, p.valeur)}</strong><span className={`block text-sm ${p.atteinte ? "font-bold text-vent" : "text-doux"}`}>{p.atteinte ? "✓ Atteinte" : "Pas atteinte"}</span></span></li>))}</ul>
          : <p className="text-doux">Ta première période est en cours. Son résultat s'affichera ici.</p>}</section>
      <details className="carte"><summary className="font-bold">Modifier la cible</summary><div className="mt-4"><Formulaire action={modifierCible.bind(null, id)} bouton="Enregistrer"><ChampsCible cible={c} /></Formulaire></div>
        <p className="mt-3 text-sm text-doux">Les périodes passées seront comparées au nouveau nombre.</p></details>
      <Confirmer bouton="Supprimer la cible" question={`Supprimer « ${c.nom} » et tout son historique pour toujours ?`} action={supprimerCible.bind(null, id)} />
    </>
  );
}
