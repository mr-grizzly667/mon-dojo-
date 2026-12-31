import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EnvoyerLien } from "@/components/EnvoyerLien";
import { Champ, Formulaire } from "@/components/Formulaire";
import { aujourdhui, dire } from "@/domain/dates";
import { AIDE_ROLES, peutGerer, ROLES, rolesADonner } from "@/domain/equipe/schema";
import { annulerInvitationEquipe, inviterMembre, renommerEquipe, retirerMembre, supprimerEquipe } from "@/server/equipes";
import { equipe, equipes } from "@/server/lecture-equipes";
import { droitsEquipe } from "@/server/lecture-offre";
import { moi } from "@/server/supabase";
import { Confirmer } from "../../projets/Actions";
import { Choix } from "../../projets/Champs";
import { Avancement } from "../../projets/Etiquettes";
import { RoleMembre } from "../Actions";

type Params = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  return { title: (await equipes()).find((e) => e.id === id)?.nom ?? "Équipe" };
}

export default async function PageEquipe({ params }: Params) {
  const [{ id }, { profil }] = await Promise.all([params, moi()]), e = await equipe(id);
  if (!e) notFound();
  const droits = await droitsEquipe(e.id);
  const aDonner = rolesADonner(e.role), gere = aDonner.length > 0, seul = e.membres.length === 1;
  const seulProprietaire = e.role === "proprietaire" && e.membres.filter((m) => m.role === "proprietaire").length === 1;
  const libres = e.suivi.get(null)?.ouvertes ?? 0, n = e.projets.length;
  const travail = (m: string) => {
    if (!droits.suivi) return null;
    const s = e.suivi.get(m), t = [s?.ouvertes && `${s.ouvertes} à faire`, s?.terminees && `${s.terminees} ${s.terminees > 1 ? "terminées" : "terminée"} cette semaine`].filter(Boolean).join(" · ");
    return <span className="block text-sm text-doux">{t || "Aucune tâche en cours"}{!!s?.en_retard && <span className="font-bold text-alerte"> · {s.en_retard} en retard</span>}</span>;
  };
  return (
    <div className="large flex flex-col gap-4">
      <Link className="btn-texte self-start px-0" href="/equipes">Retour aux équipes</Link>
      <header><h1 className="wrap-anywhere">{e.nom}</h1><p className="text-doux">Ton rôle : {ROLES[e.role]}. {AIDE_ROLES[e.role]}</p></header>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1.3fr_1fr] lg:items-start lg:gap-6">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="carte flex flex-col gap-3"><h2>Projets</h2>
            {n > 0 ? <ul className="divide-y divide-trait">{e.projets.map((p) => (
              <li key={p.id}><Link href={`/projets/${p.id}`} className="block py-3"><span className="block font-semibold wrap-anywhere">{p.icone} {p.nom}</span><Avancement part={p.resume?.progression ?? 0} nom={p.nom} /></Link></li>))}</ul> : <p className="text-doux">Aucun projet pour le moment.</p>}
            {libres > 0 && <p className="text-sm text-doux">{libres > 1 ? `${libres} tâches n'ont pas encore de responsable.` : "Une tâche n'a pas encore de responsable."}</p>}
            {e.role !== "lecteur" && <Link className="btn-bord self-start" href={`/projets/nouveau?equipe=${e.id}`}>Créer un projet d'équipe</Link>}
          </section>
          <section className="carte flex flex-col gap-1"><h2>{seul ? "Membres" : `${e.membres.length} membres`}</h2><p className="text-sm text-doux">Offre {droits.offre} : {droits.membres_max} {droits.membres_max > 1 ? "personnes" : "personne"} au plus.{e.role === "proprietaire" && !droits.suivi && <> Pour voir le travail de chaque membre, <Link className="font-semibold text-vent underline underline-offset-4" href="/offre">change d'offre</Link>.</>}</p>
            <ul className="divide-y divide-trait">{e.membres.map((m) => {
              const cible = m.id !== profil.id && peutGerer(e.role, m.role);
              return <li key={m.id} className="flex flex-col gap-2 py-3">
                <div><span className="font-semibold wrap-anywhere">{m.prenom}{m.id === profil.id && " (toi)"}</span>{!cible && <span className="text-sm text-doux"> · {ROLES[m.role]}</span>}{travail(m.id)}</div>
                {cible && <div className="flex flex-wrap items-center gap-2"><RoleMembre equipe={e.id} membre={m.id} prenom={m.prenom} role={m.role} choix={aDonner} />
                  <Confirmer bouton="Retirer" oui="Oui, retirer" question={`Retirer ${m.prenom} de l'équipe ? Ses tâches à finir n'auront plus de responsable. Son travail reste.`} action={retirerMembre.bind(null, e.id, m.id)} /></div>}
              </li>;
            })}</ul>
          </section>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {gere && <section className="carte flex flex-col gap-4"><h2>Inviter quelqu'un</h2>
            <p className="text-sm text-doux">Chaque lien sert à une seule personne, pendant 7 jours. Envoie-le seulement à la personne que tu veux inviter.</p>
            {!droits.place ? <p className="rounded-2xl bg-teinte px-4 py-3 font-semibold">L'équipe est complète avec l'offre {droits.offre}. {e.role === "proprietaire" ? <Link className="underline underline-offset-4" href="/offre">Voir mon offre</Link> : "Un propriétaire peut changer d'offre."}</p>
              : <Formulaire action={inviterMembre.bind(null, e.id)} bouton="Créer un lien"><Choix nom="role" label="Rôle" options={Object.fromEntries(aDonner.filter((r) => r !== "proprietaire").map((r) => [r, ROLES[r]]))} defaultValue="membre" />
              <ul className="flex flex-col gap-1 text-sm text-doux">{aDonner.filter((r) => r !== "proprietaire").map((r) => <li key={r}><strong>{ROLES[r]}.</strong> {AIDE_ROLES[r]}</li>)}</ul></Formulaire>}
            {e.invitations.length > 0 && <div className="flex flex-col gap-2"><h3>Liens en attente</h3>
              <ul className="divide-y divide-trait">{e.invitations.map((i) => (
                <li key={i.id} className="flex flex-col gap-2 py-3"><p><strong>{ROLES[i.role]}</strong><span className="text-sm text-doux"> · jusqu'au {dire(aujourdhui(profil.fuseau, new Date(i.expire_le)))}</span></p>
                  <EnvoyerLien chemin={`/invitation/${i.code}`} texte={`Rejoins l'équipe ${e.nom} sur Mon Dojo.`} />
                  <Confirmer bouton="Annuler ce lien" oui="Oui, annuler" question="Annuler ce lien ? Il ne marchera plus." action={annulerInvitationEquipe.bind(null, i.id)} /></li>))}</ul></div>}
          </section>}
          <details className="carte"><summary className="font-bold">Gérer l'équipe</summary><div className="mt-4 flex flex-col gap-4">
            {gere && <Formulaire action={renommerEquipe.bind(null, e.id)} bouton="Changer le nom"><Champ key={e.nom} nom="nom" label="Nom de l'équipe" defaultValue={e.nom} maxLength={60} required /></Formulaire>}
            {seulProprietaire ? !seul && <p className="text-sm text-doux">Pour quitter l'équipe, donne d'abord le rôle Propriétaire à quelqu'un d'autre.</p>
              : <Confirmer bouton="Quitter l'équipe" oui="Oui, quitter" question="Quitter l'équipe ? Tu n'auras plus accès à ses projets. Ton travail y reste." action={retirerMembre.bind(null, e.id, profil.id)} />}
            {e.role === "proprietaire" && <Confirmer bouton="Supprimer l'équipe" question={`Supprimer « ${e.nom} »${n ? ` et ${n > 1 ? `ses ${n} projets` : "son projet"}` : ""} pour toujours, pour tout le monde ?`} action={supprimerEquipe.bind(null, e.id)} />}
          </div></details>
        </div>
      </div>
    </div>
  );
}
