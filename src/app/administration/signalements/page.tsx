import type { Metadata } from "next";
import Link from "next/link";
import { traiterSignalement } from "@/server/administration";
import { admin, signalementsAdmin } from "@/server/lecture-administration";
import { Confirmer } from "../../(dojo)/projets/Actions";
import { quand } from "../Commun";

export const metadata: Metadata = { title: "Signalements" };
export default async function Signalements() {
  const { profil } = await admin(), liste = await signalementsAdmin();
  const personne = (id: string | null, nom: string | null) => (id ? <Link className="font-semibold text-vent underline underline-offset-4 wrap-anywhere" href={`/administration/personnes/${id}`}>{nom}</Link> : "un compte supprimé");
  return (
    <>
      <h1>Signalements</h1>
      {!liste.length && <section className="carte"><p>Aucun signalement.</p></section>}
      {liste.map((s) => (
        <section key={s.id} className="carte flex flex-col gap-3"><h2>{s.traite_le ? "Traité" : "À traiter"}</h2>
          <p>{personne(s.auteur_id, s.auteur)} signale {personne(s.vise_id, s.vise)}. <span className="text-sm text-doux">{quand(s.cree_le, profil.fuseau)}</span></p><p className="whitespace-pre-line rounded-2xl bg-teinte px-4 py-3 wrap-anywhere">{s.motif}</p>
          {s.messages?.length ? <details><summary className="font-semibold">Voir les messages joints ({s.messages.length})</summary><ul className="mt-2 flex flex-col gap-2">{s.messages.map((m, i) => <li key={i} className="wrap-anywhere"><strong>{m.vise ? "Personne signalée" : "Auteur du signalement"} :</strong> {m.texte} <span className="text-sm text-doux">{quand(m.le, profil.fuseau)}</span></li>)}</ul></details> : <p className="text-sm text-doux">Aucun message joint.</p>}
          <Confirmer bouton={s.traite_le ? "Rouvrir" : "Marquer comme traité"} oui="Oui" question={s.traite_le ? "Rouvrir ce signalement ?" : "Marquer ce signalement comme traité ? Il reste dans la liste."} action={traiterSignalement.bind(null, s.id, !s.traite_le)} /></section>))}
      <p className="text-sm text-doux">Pour agir sur un compte, ouvre la fiche de la personne. Les 100 plus récents sont affichés.</p>
    </>
  );
}
