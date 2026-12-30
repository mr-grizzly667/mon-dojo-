import "server-only";
import { ajouterJours, aujourdhui, type Jour } from "@/domain/dates";
import { calculerCible, debutUtile, type Cible, type JourActif, type Saisie } from "@/domain/productivite/cibles";
import type { Element } from "@/domain/productivite/calendrier";
import { calculerStatistiques, debutFenetre, type Fenetre } from "@/domain/productivite/statistiques";
import { lundi } from "@/domain/progression/evolution";
import { lu, objectifs, projets } from "./lecture";
import { espaces } from "./lecture-equipes";
import { moi } from "./supabase";
import type { StatutProjet, StatutTache } from "@/domain/projet/schema";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Tout ce qui a une date entre deux jours : événements, missions, tâches, jalons et fins de projet. */
export async function calendrier(de: Jour, a: Jour): Promise<Element[]> {
  const { sb, profil } = await moi();
  const entre = (table: string, colonnes: string, champ: string) => sb.from(table).select(colonnes).gte(champ, de).lte(champ, a);
  const [ev, prevues, faites, taches, jalons, tousProjets, tousObjectifs, mesEspaces] = await Promise.all([
    entre("events", "id,workspace_id,titre,date,debut,fin,task_id", "date"),
    entre("missions", "id,goal_id,titre,date,minutes", "date").eq("statut", "a_faire"),
    entre("missions", "id,goal_id,titre,faite_date,minutes", "faite_date").eq("statut", "faite"),
    entre("tasks", "id,project_id,titre,echeance,statut,minutes_estimees", "echeance").eq("responsable_id", profil.id),
    entre("milestones", "id,project_id,titre,date,atteint_le", "date"),
    sb.from("projects").select("id,nom,icone,statut,echeance"), objectifs(), espaces(),
  ]);
  type P = { id: string; nom: string; icone: string; statut: StatutProjet; echeance: string | null };
  const lp = lu<P[]>(tousProjets), p = new Map(lp.map((x) => [x.id, x])), o = new Map(tousObjectifs.map((x) => [x.id, x]));
  const nomme = (x?: { icone: string; nom: string }) => (x ? `${x.icone} ${x.nom}` : "");
  const equipe = new Map(mesEspaces.filter((e) => !e.personnel).map((e) => [e.id, `Équipe ${e.nom}`]));
  const vide = { debut: null, fin: null, minutes: null, detail: "", fait: false, deplacable: false };
  type M = { id: string; goal_id: string; titre: string; date: string; faite_date: string; minutes: number };
  return [
    ...lu<{ id: string; workspace_id: string; titre: string; date: string; debut: string | null; fin: string | null; task_id: string | null }[]>(ev).map((e): Element => ({ ...vide, type: "evenement", id: e.id, titre: e.titre, date: e.date, debut: e.debut, fin: e.fin, detail: [equipe.get(e.workspace_id), e.task_id && "Lié à une tâche"].filter(Boolean).join(" · "), href: `/calendrier/${e.id}`, deplacable: true })),
    ...lu<M[]>(prevues).filter((m) => o.get(m.goal_id)?.statut === "actif").map((m): Element => ({ ...vide, type: "mission", id: m.id, titre: m.titre, date: m.date, minutes: m.minutes, detail: nomme(o.get(m.goal_id)), href: `/seance/${m.id}`, deplacable: true })),
    ...lu<M[]>(faites).map((m): Element => ({ ...vide, type: "mission", id: m.id, titre: m.titre, date: m.faite_date, minutes: m.minutes, detail: nomme(o.get(m.goal_id)), href: `/seance/${m.id}`, fait: true })),
    ...lu<{ id: string; project_id: string; titre: string; echeance: string; statut: StatutTache; minutes_estimees: number | null }[]>(taches).filter((t) => t.statut === "terminee" || p.get(t.project_id)?.statut === "actif")
      .map((t): Element => ({ ...vide, type: "tache", id: t.id, titre: t.titre, date: t.echeance, minutes: t.minutes_estimees, detail: nomme(p.get(t.project_id)), href: `/projets/${t.project_id}/taches/${t.id}`, fait: t.statut === "terminee", deplacable: t.statut !== "terminee" })),
    ...lu<{ id: string; project_id: string; titre: string; date: string; atteint_le: string | null }[]>(jalons).filter((j) => p.get(j.project_id)?.statut !== "archive")
      .map((j): Element => ({ ...vide, type: "jalon", id: j.id, titre: j.titre, date: j.date, detail: nomme(p.get(j.project_id)), href: `/projets/${j.project_id}?vue=jalons`, fait: !!j.atteint_le })),
    ...lp.filter((x) => x.echeance && x.echeance >= de && x.echeance <= a && x.statut !== "archive").map((x): Element => ({ ...vide, type: "projet", id: x.id, titre: x.nom, date: x.echeance!, detail: "Fin prévue du projet", href: `/projets/${x.id}`, fait: x.statut === "termine" })),
  ];
}

export async function evenement(id: string) {
  if (!UUID.test(id)) return null;
  const { sb } = await moi();
  const e = lu<{ id: string; workspace_id: string; task_id: string | null; titre: string; description: string; date: string; debut: string | null; fin: string | null; rappel: number | null } | null>(await sb.from("events").select("id,workspace_id,task_id,titre,description,date,debut,fin,rappel").eq("id", id).maybeSingle());
  if (!e) return null;
  const role = lu<string | null>(await sb.rpc("role_dans", { p_espace: e.workspace_id }));
  return { ...e, modifiable: role !== null && role !== "lecteur" };
}

export type ChoixTaches = { id: string; workspace_id: string; nom: string; taches: { id: string; titre: string }[] }[];
/** Projets actifs et leurs tâches à finir, pour relier un événement ou une séance. `garder` : une tâche déjà choisie, même terminée. */
export async function choixTaches(garder?: string | null): Promise<ChoixTaches> {
  const { sb } = await moi();
  const [p, t] = await Promise.all([
    sb.from("projects").select("id,workspace_id,nom,icone,statut").order("nom"),
    sb.from("tasks").select("id,project_id,titre,statut").order("titre"),
  ]);
  const taches = lu<{ id: string; project_id: string; titre: string; statut: StatutTache }[]>(t).filter((x) => x.statut !== "terminee" || x.id === garder);
  return lu<{ id: string; workspace_id: string; nom: string; icone: string; statut: StatutProjet }[]>(p)
    .map((x) => ({ id: x.id, workspace_id: x.workspace_id, nom: `${x.icone} ${x.nom}`, actif: x.statut === "actif", taches: taches.filter((y) => y.project_id === x.id).map(({ id, titre }) => ({ id, titre })) }))
    .filter((x) => x.actif || x.taches.some((y) => y.id === garder)).map(({ id, workspace_id, nom, taches }) => ({ id, workspace_id, nom, taches }));
}

async function activite(de: Jour, a: Jour) {
  const { sb } = await moi();
  return lu<JourActif[]>(await sb.rpc("activite_par_jour", { p_de: de, p_a: a }));
}

type LigneCible = Omit<Cible, "cree"> & { cree_le: string };
export async function cibles() {
  const { sb, jour, profil } = await moi();
  const liste = lu<LigneCible[]>(await sb.from("targets").select("id,nom,periode,source,unite,cible,cree_le").order("cree_le")).map(({ cree_le, ...c }): Cible => ({ ...c, cree: aujourdhui(profil.fuseau, new Date(cree_le)) }));
  if (!liste.length) return [];
  const auto = liste.filter((c) => c.source !== "manuel"), main = liste.filter((c) => c.source === "manuel");
  const [jours, saisies] = await Promise.all([
    auto.length ? activite(debutUtile(auto, jour), jour) : [],
    Promise.all(main.map(async (c) => lu<Saisie[]>(await sb.from("target_entries").select("target_id,date,valeur").eq("target_id", c.id).gte("date", debutUtile([c], jour)).order("date", { ascending: false })))),
  ]);
  return liste.map((c) => ({ ...c, etat: calculerCible(c, jours, saisies.flat(), jour) }));
}
export type CibleSuivie = Awaited<ReturnType<typeof cibles>>[number];

export async function saisies(cible: string) {
  const { sb } = await moi();
  return lu<{ id: string; date: string; valeur: number }[]>(await sb.from("target_entries").select("id,date,valeur").eq("target_id", cible).order("date", { ascending: false }).order("cree_le", { ascending: false }).limit(30));
}

export async function concentration() {
  const { sb, jour } = await moi(), debut = lundi(jour), avant = ajouterJours(debut, -7);
  const [liste, jours, p] = await Promise.all([
    sb.from("focus_sessions").select("id,project_id,task_id,sujet,date,minutes").order("cree_le", { ascending: false }).limit(20),
    activite(avant, jour), projets(),
  ]);
  const seances = lu<{ id: string; project_id: string | null; task_id: string | null; sujet: string; date: string; minutes: number }[]>(liste);
  const ids = [...new Set(seances.flatMap((s) => s.task_id ?? []))];
  const titres = new Map(ids.length ? lu<{ id: string; titre: string }[]>(await sb.from("tasks").select("id,titre").in("id", ids)).map((t) => [t.id, t.titre]) : []);
  const noms = new Map(p.map((x) => [x.id, `${x.icone} ${x.nom}`]));
  const somme = (l: JourActif[]) => l.reduce((t, j) => ({ minutes: t.minutes + j.concentration, seances: t.seances + j.seances }), { minutes: 0, seances: 0 });
  return {
    seances: seances.map((s) => ({ id: s.id, date: s.date, minutes: s.minutes, titre: s.sujet || (s.task_id && titres.get(s.task_id)) || "Séance libre", detail: [s.sujet && s.task_id && titres.get(s.task_id), s.project_id && noms.get(s.project_id)].filter(Boolean).join(" · ") })),
    aujourdhui: somme(jours.filter((j) => j.jour === jour)), semaine: somme(jours.filter((j) => j.jour >= debut)), avant: somme(jours.filter((j) => j.jour < debut)),
  };
}

export async function statistiques(f: Fenetre) {
  const { sb, jour, profil } = await moi();
  const [jours, p, retard, liste] = await Promise.all([
    activite(debutFenetre(f, jour), jour), projets(),
    sb.from("missions").select("id,goal_id").eq("statut", "a_faire").lt("date", jour), cibles(),
  ]);
  const actifs = new Set((await objectifs()).filter((o) => o.statut === "actif").map((o) => o.id));
  const t = lu<{ id: string; project_id: string }[]>(await sb.from("tasks").select("id,project_id").eq("responsable_id", profil.id).neq("statut", "terminee").lt("echeance", jour));
  const ouverts = p.filter((x) => x.statut === "actif"), ids = new Set(ouverts.map((x) => x.id));
  return {
    s: calculerStatistiques(jours, f, jour), projets: ouverts, cibles: liste,
    retardMissions: lu<{ id: string; goal_id: string }[]>(retard).filter((m) => actifs.has(m.goal_id)).length, retardTaches: t.filter((x) => ids.has(x.project_id)).length,
  };
}
