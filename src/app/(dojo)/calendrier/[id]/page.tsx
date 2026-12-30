import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Formulaire } from "@/components/Formulaire";
import { dire } from "@/domain/dates";
import { heure } from "@/domain/productivite/calendrier";
import { avisSur, espaces } from "@/server/lecture-equipes";
import { choixTaches, evenement } from "@/server/lecture-productivite";
import { modifierEvenement, supprimerEvenement } from "@/server/productivite";
import { LuIci } from "../../notifications/Actions";
import { Confirmer } from "../../projets/Actions";
import { ChampsEvenement } from "../ChampsEvenement";

export const metadata: Metadata = { title: "Événement" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const e = await evenement((await params).id);
  if (!e) notFound();
  const [mesEspaces, nouveau] = await Promise.all([espaces(), avisSur("event_id", e.id)]), equipe = mesEspaces.find((x) => x.id === e.workspace_id && !x.personnel);
  const choix = e.modifiable ? (await choixTaches(e.task_id)).filter((p) => p.workspace_id === e.workspace_id) : [];
  const projet = choix.find((p) => p.taches.some((t) => t.id === e.task_id));
  return (
    <>
      <Link className="btn-texte self-start px-0" href={`/calendrier?vue=jour&jour=${e.date}`}>Retour au calendrier</Link>
      {nouveau && <LuIci event_id={e.id} />}
      <header><h1 className="wrap-anywhere">{e.titre}</h1><p className="text-doux first-letter:uppercase">{dire(e.date)}{e.debut && e.fin && `, ${heure(e.debut)} à ${heure(e.fin)}`}</p>{equipe && <p className="text-doux wrap-anywhere">Vu par l'équipe {equipe.nom}</p>}</header>
      {projet && <Link className="btn-bord" href={`/projets/${projet.id}/taches/${e.task_id}`}>Ouvrir la tâche liée</Link>}
      {e.modifiable ? <>
        <section className="carte"><Formulaire action={modifierEvenement.bind(null, e.id)} bouton="Enregistrer"><ChampsEvenement e={e} choix={choix} /></Formulaire></section>
        <Confirmer bouton="Supprimer l'événement" question={`Supprimer « ${e.titre} » pour toujours ?`} action={supprimerEvenement.bind(null, e.id)} />
      </> : e.description && <section className="carte"><p className="whitespace-pre-line wrap-anywhere">{e.description}</p></section>}
    </>
  );
}
