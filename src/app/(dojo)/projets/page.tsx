import type { Metadata } from "next";
import Link from "next/link";
import { AideGlisser, AnnonceEffacement, Effacable } from "@/components/Effacer";
import { toutFait } from "@/domain/projet/fini";
import type { StatutProjet } from "@/domain/projet/schema";
import { projets } from "@/server/lecture";
import { espaces } from "@/server/lecture-equipes";
import { effacerProjet } from "@/server/projets";
import { moi } from "@/server/supabase";
import { Avancement, Echeance, Urgence } from "./Etiquettes";
import { OngletsProjets } from "./Onglets";

export const metadata: Metadata = { title: "Projets" };

const GROUPES: [StatutProjet, string][] = [["actif", "Actifs"], ["pause", "En pause"], ["termine", "Terminés"], ["archive", "Archivés"]];

export default async function Projets() {
  const [{ jour, profil }, tous, mesEspaces] = await Promise.all([moi(), projets(), espaces()]), equipe = new Map(mesEspaces.filter((e) => !e.personnel).map((e) => [e.id, e.nom])), role = new Map(mesEspaces.map((e) => [e.id, e.role]));
  // Mêmes droits que dans la base : la personne qui a créé le projet, ou qui gère l'équipe.
  const effacable = (p: (typeof tous)[number]) => { const r = role.get(p.workspace_id); return (p.statut !== "actif" || toutFait(p.resume)) && (r === "proprietaire" || r === "administrateur" || (r === "membre" && p.proprietaire_id === profil.id)); };
  const premier = GROUPES.find(([s]) => tous.some((p) => p.statut === s && effacable(p)))?.[0];
  return (
    <div className="large flex flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3"><h1>Mes projets</h1>{tous.length > 0 && <Link className="btn" href="/projets/nouveau">Nouveau projet</Link>}</header>
      <OngletsProjets actif="projets" />
      <AnnonceEffacement />
      {!tous.length && (
        <section className="carte flex flex-col gap-3">
          <h2>Un projet, c'est plusieurs tâches vers un même résultat</h2>
          <p>Ouvrir une boutique, rendre un mémoire, organiser une fête : note ce qu'il y a à faire, puis avance tâche par tâche. Tes objectifs, eux, restent dans leur page.</p>
          <Link className="btn self-start" href="/projets/nouveau">Créer mon premier projet</Link>
        </section>)}
      {GROUPES.map(([statut, titre]) => {
        const liste = tous.filter((p) => p.statut === statut);
        return liste.length > 0 && (
          <section key={statut} className="flex flex-col gap-3"><h2>{titre}</h2>{statut === premier && <AideGlisser />}
            <ul className="grid gap-3 lg:grid-cols-2">{liste.map((p) => {
              const n = p.resume?.total ?? 0, e = equipe.get(p.workspace_id), carte = <Link draggable={false} href={`/projets/${p.id}`} className="carte flex h-full flex-col gap-3">
                <span className={`flex items-start gap-3 ${effacable(p) ? "pr-9" : ""}`}>
                  <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-teinte text-2xl" aria-hidden="true">{p.icone}</span>
                  <span className="min-w-0 flex-1"><strong className="block wrap-anywhere">{p.nom}</strong>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-doux">{equipe.has(p.workspace_id) && <span className="font-semibold text-vent wrap-anywhere">{equipe.get(p.workspace_id)}</span>}{p.categorie && <span className="wrap-anywhere">{p.categorie}</span>}<Echeance date={p.echeance} jour={jour} finie={statut === "termine" || statut === "archive"} /><Urgence priorite={p.priorite} /></span></span>
                </span>
                <Avancement part={p.resume?.progression ?? 0} nom={p.nom} />
                <span className="text-sm text-doux">{p.resume ? <>Tâches terminées : {p.resume.terminees} sur {p.resume.total}{p.resume.en_retard > 0 && <span className="font-bold text-alerte"> · {p.resume.en_retard} en retard</span>}</> : "Aucune tâche pour le moment"}</span>
              </Link>;
              return <li key={p.id}>{effacable(p) ? <Effacable nom={p.nom} question={`Supprimer « ${p.nom} » pour toujours ?`} perte={`${n ? `${n > 1 ? `Ses ${n} tâches seront effacées` : "Sa tâche sera effacée"}, avec les jalons et les commentaires.` : "Ce projet n'a aucune tâche."}${e ? ` Toute l'équipe ${e} le perdra.` : ""}`} action={effacerProjet.bind(null, p.id)}>{carte}</Effacable> : carte}</li>;
            })}</ul>
          </section>);
      })}
    </div>
  );
}
