import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Champ } from "@/components/Formulaire";
import { Onglets } from "@/components/Onglets";
import { duree } from "@/domain/dates";
import { PRIORITES, STATUTS_PROJET } from "@/domain/projet/schema";
import { vueProjet } from "@/server/lecture";
import { espaces, prenoms } from "@/server/lecture-equipes";
import { creerJalon, creerTache } from "@/server/projets";
import { moi } from "@/server/supabase";
import { Activites } from "../Activites";
import { Ajout, Kanban, LigneJalon, ListeTaches } from "../Actions";
import { Choix } from "../Champs";
import { Avancement, Echeance, Urgence } from "../Etiquettes";

const VUES = { taches: "Tâches", kanban: "Kanban", jalons: "Jalons", activite: "Activité" } as const;
type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ vue?: string | string[] }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  return { title: (await vueProjet((await params).id))?.projet.nom ?? "Projet" };
}

export default async function Detail({ params, searchParams }: Params) {
  const [{ id }, q, { jour, profil }] = await Promise.all([params, searchParams, moi()]);
  const [v, mesEspaces, tousNoms] = await Promise.all([vueProjet(id), espaces(), prenoms()]);
  if (!v) notFound();
  const { projet: p, taches, jalons, resume } = v, modifiable = v.role !== "lecteur";
  const equipe = mesEspaces.find((e) => e.id === p.workspace_id && !e.personnel), noms = equipe && tousNoms;
  const vue = typeof q.vue === "string" && Object.hasOwn(VUES, q.vue) ? (q.vue as keyof typeof VUES) : "taches";
  const ouvertes = taches.filter((t) => t.statut !== "terminee"), finies = taches.filter((t) => t.statut === "terminee");
  const reste = ouvertes.reduce((s, t) => s + Math.max(0, (t.minutes_estimees ?? 0) - t.minutes_passees), 0), passe = taches.reduce((s, t) => s + t.minutes_passees, 0);
  const cloture = p.statut === "termine" || p.statut === "archive";

  return (
    <div className="large flex flex-col gap-4">
      <Link className="btn-texte self-start px-0" href="/projets">Retour aux projets</Link>
      <header className="carte flex flex-col gap-4">
        <div className="flex items-start gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-teinte text-3xl" aria-hidden="true">{p.icone}</span>
          <div className="min-w-0 flex-1"><h1 className="wrap-anywhere">{p.nom}</h1>{equipe && <Link className="inline-flex min-h-11 items-center font-semibold text-vent underline underline-offset-4 wrap-anywhere" href={`/equipes/${equipe.id}`}>Équipe {equipe.nom}</Link>}
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-doux"><span className="wrap-anywhere">{STATUTS_PROJET[p.statut]}{p.categorie && ` · ${p.categorie}`}</span><Echeance date={p.echeance} jour={jour} finie={cloture} /><Urgence priorite={p.priorite} /></p></div>
        </div>
        {p.description && <p className="whitespace-pre-line wrap-anywhere">{p.description}</p>}
        <Avancement part={resume?.progression ?? 0} nom={p.nom} />
        <p className="text-sm text-doux">{resume ? <>Tâches terminées : {resume.terminees} sur {resume.total}{resume.en_retard > 0 && <span className="font-bold text-alerte"> · {resume.en_retard} en retard</span>}{reste > 0 && ` · Reste environ ${duree(reste)}`}{passe > 0 && ` · Temps passé : ${duree(passe)}`}</> : "Ajoute une première tâche pour voir l'avancement."}</p>
        {resume && resume.total === resume.terminees && !cloture && <p className="rounded-2xl bg-teinte px-4 py-3">Toutes les tâches sont faites. Si le projet est fini, passe son statut à « Terminé ».</p>}
        {modifiable && <Link className="btn-texte self-start px-0" href={`/projets/${p.id}/modifier`}>Modifier le projet</Link>}
      </header>

      <Onglets nom="Vues du projet" garderPlace liens={Object.entries(VUES).map(([c, n]) => ({ href: `/projets/${p.id}${c === "taches" ? "" : `?vue=${c}`}`, nom: n, actif: vue === c }))} />

      {vue === "taches" && <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1.6fr_1fr] lg:items-start lg:gap-6">
        <div className="flex min-w-0 flex-col gap-4">
          {ouvertes.length > 0 ? <section className="flex flex-col gap-2"><h2>À faire</h2><ListeTaches taches={ouvertes} jour={jour} modifiable={modifiable} noms={noms} /></section>
            : <p>{finies.length ? "Il ne reste rien à faire." : "Aucune tâche pour le moment. Note la première petite chose à faire."}</p>}
          {finies.length > 0 && <details className="flex flex-col gap-2"><summary className="min-h-11 content-center font-bold">Terminées ({finies.length})</summary><ListeTaches taches={finies} jour={jour} modifiable={modifiable} noms={noms} /></details>}
        </div>
        {modifiable && <section className={`carte ${ouvertes.length ? "" : "max-lg:order-first"}`}><h2 className="mb-3">Ajouter une tâche</h2>
          <Ajout action={creerTache.bind(null, p.id)} bouton="Ajouter la tâche">
            <Champ nom="titre" label="Quoi faire ?" placeholder="Écrire la page d'accueil" maxLength={200} required />
            {equipe && equipe.membres.length > 1 && <Choix nom="responsable_id" label="Pour qui ?" options={{ ...Object.fromEntries(equipe.membres.map((m) => [m.id, tousNoms[m.id]])), "": "Personne pour l'instant" }} defaultValue={profil.id} />}
            <details><summary className="min-h-11 content-center font-semibold text-vent">Échéance et priorité</summary>
              <div className="flex flex-col gap-3 pt-2"><Champ nom="echeance" label="Échéance" type="date" /><Choix nom="priorite" label="Priorité" options={PRIORITES} defaultValue="normale" /></div></details>
          </Ajout></section>}
      </div>}

      {vue === "kanban" && (taches.length ? <Kanban taches={taches} jour={jour} modifiable={modifiable} noms={noms} /> : <p>Ajoute une tâche dans l'onglet Tâches : elle apparaîtra ici.</p>)}

      {vue === "jalons" && <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1.6fr_1fr] lg:items-start lg:gap-6">
        {jalons.length ? <ul className="carte divide-y divide-trait py-1">{jalons.map((j) => {
          const liees = taches.filter((t) => t.milestone_id === j.id);
          return <LigneJalon key={j.id} jalon={j} jour={jour} faites={liees.filter((t) => t.statut === "terminee").length} total={liees.length} modifiable={modifiable} />;
        })}</ul> : <p>Un jalon marque un grand moment du projet, comme « Site prêt » ou « Premier client ». Relie ensuite des tâches à ce jalon.</p>}
        {modifiable && <section className="carte"><h2 className="mb-3">Ajouter un jalon</h2>
          <Ajout action={creerJalon.bind(null, p.id)} bouton="Ajouter le jalon"><Champ nom="titre" label="Nom du jalon" maxLength={120} required /><Champ nom="date" label="Date (facultatif)" type="date" /></Ajout></section>}
      </div>}

      {vue === "activite" && <section className="carte"><h2>Activité récente</h2><Activites liste={v.activites} fuseau={profil.fuseau} noms={tousNoms} /></section>}
    </div>
  );
}
