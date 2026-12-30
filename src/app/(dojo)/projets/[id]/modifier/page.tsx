import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Formulaire } from "@/components/Formulaire";
import { deplacerProjet } from "@/server/equipes";
import { vueProjet } from "@/server/lecture";
import { endroits } from "@/server/lecture-equipes";
import { modifierProjet, supprimerProjet } from "@/server/projets";
import { Confirmer } from "../../Actions";
import { ChampsProjet, Choix } from "../../Champs";

export const metadata: Metadata = { title: "Modifier le projet" };

export default async function Modifier({ params }: { params: Promise<{ id: string }> }) {
  const v = await vueProjet((await params).id);
  if (!v || v.role === "lecteur") notFound();
  const n = v.taches.length, { [v.projet.workspace_id]: ici, ...ailleurs } = await endroits();
  return (
    <>
      <Link className="btn-texte self-start px-0" href={`/projets/${v.projet.id}`}>Retour au projet</Link>
      <h1>Modifier le projet</h1>
      <section className="carte"><Formulaire action={modifierProjet.bind(null, v.projet.id)} bouton="Enregistrer"><ChampsProjet projet={v.projet} /></Formulaire></section>
      <p className="text-sm text-doux">Pour le ranger sans rien perdre, choisis le statut « Archivé ».</p>
      {Object.keys(ailleurs).length > 0 && <section className="carte flex flex-col gap-3"><h2>Déplacer le projet</h2>
        <p>Visible aujourd'hui par : <strong className="wrap-anywhere">{ici}</strong>. Après le déplacement, seules les personnes du nouvel endroit le verront, avec ses tâches et ses commentaires.</p>
        <Formulaire action={deplacerProjet.bind(null, v.projet.id)} bouton="Déplacer"><Choix nom="espace" label="Nouvel endroit" options={ailleurs} /></Formulaire></section>}
      <Confirmer bouton="Supprimer le projet" question={`Supprimer « ${v.projet.nom} »${n ? ` et ${n > 1 ? `ses ${n} tâches` : "sa tâche"}` : ""} pour toujours ?`} action={supprimerProjet.bind(null, v.projet.id)} />
    </>
  );
}
