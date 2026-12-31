import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Champ, Formulaire } from "@/components/Formulaire";
import { ajouterJours, dire } from "@/domain/dates";
import { fcfa, total } from "@/domain/offre";
import { donnerOffre, refuserDemande, retablir, suspendre } from "@/server/administration";
import { admin, personneAdmin } from "@/server/lecture-administration";
import { offres } from "@/server/lecture-offre";
import { Confirmer } from "../../../(dojo)/projets/Actions";
import { Choix } from "../../../(dojo)/projets/Champs";
import { Journal, nomOffre, quand } from "../../Commun";

export const metadata: Metadata = { title: "Personne" };
export default async function Personne({ params }: { params: Promise<{ id: string }> }) {
  const [{ profil, jour }, { id }] = await Promise.all([admin(), params]), [p, liste] = await Promise.all([personneAdmin(id), offres()]);
  if (!p) notFound();
  const d = p.demande, voulue = d && liste.find((o) => o.code === d.plan), n = p.nombres;
  // Un renouvellement s'ajoute à la fin de l'offre en cours.
  const fin = ajouterJours(p.fin && p.fin > jour ? p.fin : jour, 30);
  const faits: [string, React.ReactNode][] = [["Compte créé", quand(p.cree_le, profil.fuseau, false)], ["Offre", <>{nomOffre(liste, p.offre)}{p.places && `, ${n.places_prises} places prises sur ${p.places}`}{p.offre !== "gratuit" && (p.fin ? `, jusqu'au ${dire(p.fin, true)} compris` : ", sans date de fin")}</>], ["Objectifs", n.objectifs], ["Projets personnels", n.projets], ["Équipes", n.equipes], ["Demandes à l'IA ce mois-ci", n.ia]];
  return (
    <>
      <Link className="btn-texte self-start px-0" href="/administration/personnes">Toutes les personnes</Link>
      <header><h1 className="wrap-anywhere">{p.prenom}</h1><p className="text-doux wrap-anywhere">{p.email}{p.admin && " · administration"}</p></header>
      {p.suspendu_le && <section className="carte flex flex-col gap-3 border-2 border-alerte"><h2>Compte suspendu</h2><p>Depuis le {quand(p.suspendu_le, profil.fuseau)}. {p.suspendu_motif && <span className="wrap-anywhere">Raison : {p.suspendu_motif}</span>}</p><Confirmer bouton="Rétablir le compte" oui="Oui, rétablir" question={`Rétablir le compte de ${p.prenom} ? Tout redevient comme avant.`} action={retablir.bind(null, p.id)} /></section>}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="carte"><h2>En bref</h2><dl className="divide-y divide-trait">{faits.map(([nom, v]) => <div key={nom} className="flex justify-between gap-4 py-2"><dt className="text-doux">{nom}</dt><dd className="text-right font-semibold">{v}</dd></div>)}</dl></section>
        <section className="carte flex flex-col gap-4"><h2>Offre</h2>
          {d && voulue && <div className="flex flex-col gap-2 rounded-2xl bg-teinte px-4 py-3"><p><strong>Demande : {voulue.nom}{d.places && `, ${d.places} personnes`}</strong>, {fcfa(total(voulue, d.places))} par mois. {quand(d.cree_le, profil.fuseau)}</p>{d.message && <p className="whitespace-pre-line wrap-anywhere">{d.message}</p>}<p className="text-sm">Vérifie que tu as reçu l'argent avant de donner l'offre.</p>
            <Confirmer bouton="Refuser la demande" oui="Oui, refuser" question={`Refuser la demande de ${p.prenom} ? Une notification le lui dira.`} action={refuserDemande.bind(null, d.id)} /></div>}
          <Formulaire key={`${p.offre}${p.fin}${p.places}${d?.id}`} action={donnerOffre.bind(null, p.id)} bouton="Enregistrer l'offre">
            <Choix nom="plan" label="Offre à donner" options={Object.fromEntries(liste.map((o) => [o.code, o.nom]))} defaultValue={d?.plan ?? p.offre} />
            <Champ nom="places" label="Nombre de personnes" type="number" inputMode="numeric" min={2} max={250} defaultValue={d?.places ?? p.places ?? ""} aide="Seulement pour une offre payée par personne." />
            <Champ nom="fin" label="Dernier jour" type="date" min={jour} defaultValue={fin} aide="30 jours de plus sont proposés. Vide : sans date de fin." />
          </Formulaire></section>
        {!p.admin && !p.suspendu_le && <details className="carte"><summary className="font-bold">Suspendre ce compte</summary><div className="mt-3 flex flex-col gap-3"><p className="text-sm text-doux">La personne ne pourra plus utiliser l'app. Elle pourra encore télécharger ses données et supprimer son compte. Rien n'est effacé.</p>
          <Formulaire action={suspendre.bind(null, p.id)} bouton="Suspendre le compte"><Champ nom="motif" label="Raison" maxLength={300} aide="La personne la lira." required /></Formulaire></div></details>}
        {p.journal.length > 0 && <section className="carte"><h2>Actions de l'administration</h2><Journal lignes={p.journal} fuseau={profil.fuseau} /></section>}
      </div>
    </>
  );
}
