import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Formulaire } from "@/components/Formulaire";
import { vueProjet } from "@/server/lecture";
import { modifierProjet, supprimerProjet } from "@/server/projets";
import { Confirmer } from "../../Actions";
import { ChampsProjet } from "../../Champs";

export const metadata: Metadata = { title: "Modifier le projet" };

export default async function Modifier({ params }: { params: Promise<{ id: string }> }) {
  const v = await vueProjet((await params).id);
  if (!v || v.role === "lecteur") notFound();
  const n = v.taches.length;
  return (
    <>
      <Link className="btn-texte self-start px-0" href={`/projets/${v.projet.id}`}>Retour au projet</Link>
      <h1>Modifier le projet</h1>
      <section className="carte"><Formulaire action={modifierProjet.bind(null, v.projet.id)} bouton="Enregistrer"><ChampsProjet projet={v.projet} /></Formulaire></section>
      <p className="text-sm text-doux">Pour le ranger sans rien perdre, choisis le statut « Archivé ».</p>
      <Confirmer bouton="Supprimer le projet" question={`Supprimer « ${v.projet.nom} »${n ? ` et ${n > 1 ? `ses ${n} tâches` : "sa tâche"}` : ""} pour toujours ?`} action={supprimerProjet.bind(null, v.projet.id)} />
    </>
  );
}
