import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Champ, Formulaire } from "@/components/Formulaire";
import { dire } from "@/domain/dates";
import { PRIORITES, STATUTS_TACHE } from "@/domain/projet/schema";
import { tache } from "@/server/lecture";
import { creerSousTache, modifierTache, supprimerTache } from "@/server/projets";
import { Ajout, Confirmer, SousTaches } from "../../../Actions";
import { Choix, Zone } from "../../../Champs";

export const metadata: Metadata = { title: "Tâche" };

export default async function Tache({ params }: { params: Promise<{ id: string; tache: string }> }) {
  const { id, tache: idTache } = await params, t = await tache(idTache, id);
  if (!t) notFound();
  return (
    <>
      <Link className="btn-texte self-start px-0 text-left" href={`/projets/${id}`}>{t.projet.icone} {t.projet.nom}</Link>
      <header><h1 className="wrap-anywhere">{t.titre}</h1>{t.terminee_le && <p className="text-doux">Terminée le {dire(t.terminee_le, true)}</p>}</header>
      {t.modifiable && t.statut !== "terminee" && <Link className="btn-bord" href={`/concentration?tache=${t.id}`}>Me concentrer sur cette tâche</Link>}
      <section className="carte flex flex-col gap-3"><h2>Sous-tâches</h2>
        {t.sous.length ? <SousTaches liste={t.sous} modifiable={t.modifiable} /> : <p className="text-doux">Découpe une grosse tâche en petits morceaux. Le projet avance à chaque case cochée.</p>}
        {t.modifiable && <Ajout action={creerSousTache.bind(null, t.id)} bouton="Ajouter la sous-tâche"><div><label className="sr-only" htmlFor="sous">Nouvelle sous-tâche</label><input id="sous" name="titre" className="champ" placeholder="Nouvelle sous-tâche" maxLength={200} required /></div></Ajout>}
      </section>
      {t.modifiable ? <>
        <section className="carte"><h2 className="mb-4">Détails</h2>
          <Formulaire action={modifierTache.bind(null, t.id)} bouton="Enregistrer">
            <Champ nom="titre" label="Quoi faire ?" defaultValue={t.titre} maxLength={200} required />
            <Zone nom="description" label="Notes utiles (facultatif)" defaultValue={t.description} maxLength={5000} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Choix nom="statut" label="Statut" options={STATUTS_TACHE} defaultValue={t.statut} />
              <Choix nom="priorite" label="Priorité" options={PRIORITES} defaultValue={t.priorite} />
              <Champ nom="debut" label="Début" type="date" defaultValue={t.debut ?? ""} />
              <Champ nom="echeance" label="Échéance" type="date" defaultValue={t.echeance ?? ""} />
              <Champ nom="minutes_estimees" label="Temps prévu (minutes)" type="number" inputMode="numeric" min={1} max={60000} defaultValue={t.minutes_estimees ?? ""} />
              <Champ nom="minutes_passees" label="Temps passé (minutes)" type="number" inputMode="numeric" min={0} max={60000} defaultValue={t.minutes_passees} />
            </div>
            {t.jalons.length > 0 && <Choix nom="milestone_id" label="Jalon" options={{ "": "Aucun", ...Object.fromEntries(t.jalons.map((j) => [j.id, j.titre])) }} defaultValue={t.milestone_id ?? ""} />}
          </Formulaire></section>
        <Confirmer bouton="Supprimer la tâche" question="Supprimer cette tâche et ses sous-tâches pour toujours ?" action={supprimerTache.bind(null, t.id)} />
      </> : t.description && <section className="carte"><p className="whitespace-pre-line wrap-anywhere">{t.description}</p></section>}
    </>
  );
}
