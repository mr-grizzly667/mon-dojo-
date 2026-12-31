import { beforeEach, describe, expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";

let db: any, awa: string, koffi: string, ines: string, perso: string, equipe: string;
const req = (id: string | null, sql: string, ...p: unknown[]) => enTantQue(db, id, async (t: any) => (await t.query(sql, p)).rows as any[]);
const personne = async (n: string) => (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${n}@test`, JSON.stringify({ prenom: n })])).rows[0].id;
const role = (u: string, r: string) => db.query("insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, $3) on conflict (workspace_id, user_id) do update set role = excluded.role", [equipe, u, r]);
const projet = async (qui: string, espace: string, nom = "Boutique") => (await req(qui, "insert into public.projects (workspace_id, nom, icone) values ($1, $2, '🎯') returning id", espace, nom))[0].id as string;
const tache = async (qui: string, p: string, espace: string, titre = "T", plus = {}) => {
  const o: Record<string, unknown> = { project_id: p, workspace_id: espace, titre, ...plus }, c = Object.keys(o);
  return (await req(qui, `insert into public.tasks (${c}) values (${c.map((_, i) => `$${i + 1}`)}) returning id`, ...Object.values(o)))[0].id as string;
};
const sous = async (qui: string, t: string, espace: string, n: number, faites: number) => {
  const l = await req(qui, "insert into public.subtasks (task_id, workspace_id, titre) select $1, $2, 's' from generate_series(1, $3::int) returning id", t, espace, n);
  for (const s of l.slice(0, faites)) await req(qui, "update public.subtasks set faite = true where id = $1", s.id);
};
const resume = async (qui: string, p: string, jour = "2027-01-10") => (await req(qui, "select total, terminees, en_retard, progression from public.resume_projets($1, $2)", jour, p))[0];

beforeEach(async () => {
  db = await ouvrirBase();
  [awa, koffi, ines] = [await personne("Awa"), await personne("Koffi"), await personne("Inès")];
  perso = (await db.query("select id from public.workspaces where personnel_de = $1", [awa])).rows[0].id;
  equipe = (await db.query("insert into public.workspaces (nom) values ('Équipe') returning id")).rows[0].id;
  await role(awa, "proprietaire");
});

describe("droits", () => {
  it("un projet personnel reste invisible et intouchable pour les autres", async () => {
    const p = await projet(awa, perso), t = await tache(awa, p, perso);
    await sous(awa, t, perso, 1, 0); await req(awa, "insert into public.milestones (project_id, workspace_id, titre) values ($1, $2, 'J')", p, perso);
    await role(koffi, "administrateur"); // même équipe, mais pas le même espace personnel
    for (const x of ["projects", "tasks", "subtasks", "milestones", "activity_logs"]) {
      expect((await req(awa, `select 1 from public.${x}`)).length).toBeGreaterThan(0);
      expect(await req(koffi, `select 1 from public.${x}`)).toEqual([]);
      if (x !== "activity_logs") expect(await req(koffi, `delete from public.${x} returning 1`)).toEqual([]);
      await expect(req(null, `select 1 from public.${x}`)).rejects.toThrow(/permission denied/);
    }
    expect(await req(koffi, "update public.tasks set titre = 'x' returning 1")).toEqual([]);
    expect((await req(koffi, "select public.vue_projet($1, '2027-01-10') r", p))[0]?.r ?? null).toBeNull();
    await expect(projet(koffi, perso)).rejects.toThrow(/row-level security/);
    await expect(tache(koffi, p, perso)).rejects.toThrow("RESPONSABLE_HORS_ESPACE");
    await expect(tache(koffi, p, perso, "T", { responsable_id: null })).rejects.toThrow(/row-level security/);
    await expect(tache(koffi, p, equipe)).rejects.toThrow(/foreign key/); // tâche glissée dans le projet d'un autre espace
  });
  it("lecteur : lit seulement ; membre : écrit ; supprimer un projet demande plus", async () => {
    const p = await projet(awa, equipe); await tache(awa, p, equipe);
    await role(koffi, "lecteur");
    expect(await req(koffi, "select 1 from public.tasks")).toHaveLength(1);
    await expect(tache(koffi, p, equipe)).rejects.toThrow(/row-level security/);
    expect(await req(koffi, "update public.tasks set statut = 'terminee' returning 1")).toEqual([]);
    expect(await req(koffi, "delete from public.projects returning 1")).toEqual([]);
    await role(koffi, "membre");
    await tache(koffi, p, equipe); expect(await req(koffi, "update public.projects set nom = 'N' returning 1")).toHaveLength(1);
    expect(await req(koffi, "delete from public.projects returning 1")).toEqual([]);
    const sien = await projet(koffi, equipe); expect(await req(koffi, "delete from public.projects where id = $1 returning 1", sien)).toHaveLength(1);
    expect(await req(awa, "delete from public.projects returning 1")).toHaveLength(1);
    expect(await req(awa, "select action from public.audit_logs")).toEqual([{ action: "projet_supprime" }, { action: "projet_supprime" }]);
  });
  it("on ne change ni d'espace, ni de propriétaire, ni l'activité", async () => {
    const p = await projet(awa, perso), t = await tache(awa, p, perso);
    await expect(req(awa, "update public.projects set workspace_id = $1", equipe)).rejects.toThrow(/permission denied/);
    await expect(req(awa, "update public.projects set proprietaire_id = $1", koffi)).rejects.toThrow(/permission denied/);
    await expect(req(awa, "update public.tasks set terminee_le = '2020-01-01' where id = $1", t)).rejects.toThrow(/permission denied/);
    await expect(req(awa, "delete from public.activity_logs")).rejects.toThrow(/permission denied/);
    await expect(req(awa, "update public.tasks set responsable_id = $1", ines)).rejects.toThrow("RESPONSABLE_HORS_ESPACE");
  });
  it("le jalon d'une tâche vient du même projet, et sa suppression garde la tâche", async () => {
    const a = await projet(awa, perso), b = await projet(awa, perso, "Autre");
    const [{ id: j }] = await req(awa, "insert into public.milestones (project_id, workspace_id, titre) values ($1, $2, 'J') returning id", a, perso);
    await expect(tache(awa, b, perso, "T", { milestone_id: j })).rejects.toThrow(/foreign key/);
    await tache(awa, a, perso, "T", { milestone_id: j });
    await req(awa, "delete from public.milestones where id = $1", j);
    expect(await req(awa, "select milestone_id, project_id from public.tasks")).toEqual([{ milestone_id: null, project_id: a }]);
  });
});

describe("progression", () => {
  it("suit la règle : tâches terminées, puis sous-tâches jusqu'à 90 %", async () => {
    const p = await projet(awa, perso); expect(await resume(awa, p)).toBeUndefined();
    const a = await tache(awa, p, perso, "A", { echeance: "2027-01-05" }), b = await tache(awa, p, perso, "B");
    expect(await resume(awa, p)).toEqual({ total: 2, terminees: 0, en_retard: 1, progression: 0 });
    await sous(awa, b, perso, 2, 1); expect((await resume(awa, p)).progression).toBe(22);
    await req(awa, "update public.tasks set statut = 'terminee' where id = $1", a);
    expect(await resume(awa, p)).toEqual({ total: 2, terminees: 1, en_retard: 0, progression: 72 });
    await req(awa, "update public.subtasks set faite = true"); expect((await resume(awa, p)).progression).toBe(95);
    await req(awa, "update public.tasks set statut = 'terminee' where id = $1", b); expect((await resume(awa, p)).progression).toBe(100);
  });
  it("note le jour de fin une seule fois et l'efface si la tâche est rouverte", async () => {
    const p = await projet(awa, perso), t = await tache(awa, p, perso), lire = async () => (await req(awa, "select terminee_le::text d from public.tasks"))[0].d;
    await req(awa, "update public.tasks set statut = 'terminee'"); expect(await lire()).toMatch(/^\d{4}-/);
    await db.query("alter table public.tasks disable trigger regles_tache"); await db.query("update public.tasks set terminee_le = '2027-01-01'"); await db.query("alter table public.tasks enable trigger regles_tache");
    await req(awa, "update public.tasks set titre = 'Renommée' where id = $1", t); expect(await lire()).toBe("2027-01-01");
    await req(awa, "update public.tasks set statut = 'en_cours'"); expect(await lire()).toBeNull();
    expect((await req(awa, "select action from public.activity_logs order by id")).map((x: any) => x.action)).toEqual(["projet_cree", "tache_creee", "tache_terminee", "tache_rouverte"]);
  });
  it("l'accueil montre les tâches du jour des projets actifs", async () => {
    const p = await projet(awa, perso), q = await projet(awa, perso, "En pause");
    await tache(awa, p, perso, "Demain", { echeance: "2027-01-11" }); await tache(awa, p, perso, "Retard", { echeance: "2027-01-09" });
    await tache(awa, p, perso, "Commencée", { statut: "en_cours" }); await tache(awa, q, perso, "Dort", { echeance: "2027-01-01" });
    await req(awa, "update public.projects set statut = 'pause' where id = $1", q);
    const [{ r }] = await req(awa, "select public.tableau_projets('2027-01-10', '2027-01-04') r");
    expect([r.projets, r.actifs, r.attente, r.retard]).toEqual([2, 1, 3, 1]);
    expect(r.taches.map((x: any) => x.titre)).toEqual(["Retard", "Commencée"]); expect(r.activites).toHaveLength(4);
    expect((await req(koffi, "select public.tableau_projets('2027-01-10', '2027-01-04') r"))[0].r).toMatchObject({ projets: 0, taches: [], activites: [] });
  });
});

describe("limites et compte", () => {
  it("refuse les volumes abusifs et les dates inversées", async () => {
    const p = await projet(awa, perso), t = await tache(awa, p, perso);
    await expect(req(awa, "insert into public.projects (workspace_id, nom, icone, statut) select $1, 'P', 'x', 'pause' from generate_series(1, 200)", perso)).rejects.toThrow("LIMITE_ATTEINTE");
    await expect(req(awa, "insert into public.tasks (project_id, workspace_id, titre) select $1, $2, 'T' from generate_series(1, 1000)", p, perso)).rejects.toThrow("LIMITE_ATTEINTE");
    await expect(req(awa, "insert into public.milestones (project_id, workspace_id, titre) select $1, $2, 'J' from generate_series(1, 51)", p, perso)).rejects.toThrow("LIMITE_ATTEINTE");
    await expect(sous(awa, t, perso, 51, 0)).rejects.toThrow("LIMITE_ATTEINTE");
    await expect(tache(awa, p, perso, "T", { debut: "2027-02-01", echeance: "2027-01-01" })).rejects.toThrow(/tache_dates/);
  });
  it("garde les 300 dernières activités", async () => {
    const p = await projet(awa, perso);
    await req(awa, "insert into public.tasks (project_id, workspace_id, titre) select $1, $2, 'T' || n from generate_series(1, 320) n", p, perso);
    expect(await req(awa, "select count(*)::int n, max(titre) filter (where titre = 'T320') d from public.activity_logs")).toEqual([{ n: 300, d: "T320" }]);
  });
  it("exporte ses projets, puis efface tout avec le compte", async () => {
    const p = await projet(awa, perso, "PROJET-AWA"), t = await tache(awa, p, perso, "TACHE-AWA"); await sous(awa, t, perso, 1, 1);
    const commun = await projet(awa, equipe, "COMMUN"); await role(koffi, "proprietaire"); await tache(koffi, commun, equipe, "T", { responsable_id: awa });
    const x = JSON.stringify((await req(awa, "select public.exporter_donnees() r"))[0].r); expect(x).toContain("PROJET-AWA"); expect(x).toContain("TACHE-AWA"); expect(x).toContain("sous_taches");
    expect(JSON.stringify((await req(koffi, "select public.exporter_donnees() r"))[0].r)).not.toContain("AWA");
    await req(awa, "select public.supprimer_compte()");
    // Le projet d'équipe reste aux autres, sans lien avec le compte effacé.
    expect((await db.query("select nom, proprietaire_id from public.projects")).rows).toEqual([{ nom: "COMMUN", proprietaire_id: null }]);
    expect((await db.query("select responsable_id from public.tasks")).rows).toEqual([{ responsable_id: null }]);
    expect((await db.query("select 1 from public.activity_logs where auteur_id = $1", [awa])).rows).toEqual([]);
  });
});
