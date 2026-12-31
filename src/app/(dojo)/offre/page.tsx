import type { Metadata } from "next";
import Link from "next/link";
import { aujourdhui, dire } from "@/domain/dates";
import { avantages, direFin, direPrix, fcfa, total } from "@/domain/offre";
import { monOffre, offres } from "@/server/lecture-offre";
import { annulerDemande } from "@/server/offre";
import { moi } from "@/server/supabase";
import { Confirmer } from "../projets/Actions";
import { DemandeOffre } from "./Demande";

export const metadata: Metadata = { title: "Mon offre" };

export default async function MonOffrePage({ searchParams }: { searchParams: Promise<{ choix?: string | string[] }> }) {
  const [{ profil, jour }, m, liste, { choix }] = await Promise.all([moi(), monOffre(), offres(), searchParams]);
  const o = m.offre, perso = liste.find((x) => x.code === m.perso)!, fin = direFin(m.fin, jour), payantes = liste.filter((x) => x.code !== "gratuit"), voulue = liste.find((x) => x.code === m.demande?.plan);
  const usage: [string, number, number][] = [["Projets actifs dans ton espace", m.projets, o.projets_max], ["Équipes dont tu es propriétaire", m.equipes, m.equipes_max], ["Demandes à l'IA ce mois-ci", m.ia, o.ia_mois],
    ...(m.places !== null ? [["Personnes dans tes équipes", m.places_prises ?? 0, m.places] as [string, number, number]] : [])];
  const depasse = usage.some(([, n, max]) => n > max);
  return (
    <>
      <h1>Mon offre</h1>
      <section className="carte flex flex-col gap-3">
        <div><h2 className="text-2xl wrap-anywhere">{o.nom}</h2>
          <p className="text-doux">{o.code !== m.perso ? "Grâce à une équipe dont tu fais partie. Elle s'arrête si tu quittes cette équipe." : m.perso === "gratuit" ? "Sans limite de temps." : m.fin ? <>Jusqu'au {dire(m.fin, true)} compris.</> : "Sans date de fin."}</p></div>
        {o.code !== m.perso && m.perso !== "gratuit" && <p className="text-sm">Ton offre à toi : <strong>{perso.nom}</strong>{m.fin && <>, jusqu'au {dire(m.fin, true)}</>}.</p>}
        {fin?.bientot && <p className="rounded-2xl bg-teinte px-4 py-3 font-semibold">{fin.reste > 1 ? `Elle se termine dans ${fin.reste} jours.` : fin.reste === 1 ? "Elle se termine demain." : "C'est le dernier jour."} Pour continuer, envoie une demande ci-dessous. Rien ne sera effacé.</p>}
        <dl className="divide-y divide-trait">{usage.map(([nom, n, max]) => <div key={nom} className="flex justify-between gap-4 py-2"><dt>{nom}</dt><dd className={`shrink-0 font-bold tabular-nums ${n > max ? "text-alerte" : ""}`}>{n} sur {max}</dd></div>)}</dl>
        {depasse && <p className="text-sm text-doux">Tu dépasses une limite. Tout reste lisible, modifiable et supprimable : tu ne peux seulement plus en ajouter.</p>}
        <details><summary className="font-bold">Ce que contient cette offre</summary><ul className="mt-2 flex list-disc flex-col gap-1 pl-5">{avantages({ ...o, equipes_max: m.equipes_max, membres_max: m.membres_max }).map((a) => <li key={a}>{a}</li>)}</ul></details>
      </section>
      <section id="demande" className="carte flex scroll-mt-5 flex-col gap-4">
        {m.demande && voulue ? <>
          <h2>Ta demande est envoyée</h2>
          <p><strong>{voulue.nom}</strong>, {m.demande.places ? `${m.demande.places} personnes, ${fcfa(total(voulue, m.demande.places))} par mois` : direPrix(voulue)}. Demandée le {dire(aujourdhui(profil.fuseau, new Date(m.demande.cree_le)), true)}.</p>
          {m.consignes ? <div className="rounded-2xl bg-teinte px-4 py-3"><h3>Comment payer</h3><p className="whitespace-pre-line wrap-anywhere">{m.consignes}</p></div> : <p>La personne qui gère le site te répondra par e-mail pour le paiement. Ne paie rien avant sa réponse.</p>}
          <p className="text-sm text-doux">Tu recevras une notification dès que ton offre sera active.</p>
          <Confirmer bouton="Annuler ma demande" oui="Oui, annuler" question="Annuler cette demande ? Ton offre actuelle ne change pas." action={annulerDemande} />
        </> : <>
          <h2>{m.perso === "gratuit" ? "Demander une autre offre" : "Prolonger ou changer"}</h2>
          <p className="text-sm text-doux">Envoyer une demande ne t'engage à rien. Aucun paiement ne se fait ici.</p>
          <DemandeOffre offres={payantes} depart={payantes.find((x) => x.code === choix)?.code ?? (m.perso === "gratuit" ? "premium" : m.perso)} />
        </>}
      </section>
      <Link className="btn-texte" href="/tarifs">Comparer les offres</Link>
    </>
  );
}
