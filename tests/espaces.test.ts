import { beforeEach, describe, expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";

let db: any, awa: string, koffi: string, ines: string, equipe: string;
const req = (id: string | null, sql: string, ...p: unknown[]) => enTantQue(db, id, async (t: any) => (await t.query(sql, p)).rows as any[]);
const personne = async (n: string) => (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${n}@test`, JSON.stringify({ prenom: n })])).rows[0].id;
const membre = (w: string, u: string, role: string) => db.query("insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, $3)", [w, u, role]);
const objectif = "insert into public.goals (nom, icone, couleur, resultat, suivi, statut) select 'Objectif ' || n, 'x', 'vert', 'R', 'tache', 'pause' from generate_series(1, $1::int) n returning id";

beforeEach(async () => {
  db = await ouvrirBase();
  [awa, koffi, ines] = [await personne("Awa"), await personne("Koffi"), await personne("Inès")];
  equipe = (await db.query("insert into public.workspaces (nom) values ('Équipe') returning id")).rows[0].id;
  await membre(equipe, awa, "proprietaire"); await membre(equipe, koffi, "lecteur");
});

describe("espaces", () => {
  it("chaque compte reçoit un espace personnel dont il est propriétaire", async () => {
    expect(await req(ines, "select nom, personnel_de, public.role_dans(id) role from public.workspaces")).toEqual([{ nom: "Mon espace", personnel_de: ines, role: "proprietaire" }]);
  });
  it("on voit ses espaces et leurs membres, jamais ceux des autres", async () => {
    expect((await req(awa, "select nom from public.workspaces")).map((x: any) => x.nom).sort()).toEqual(["Mon espace", "Équipe"]);
    expect(await req(koffi, "select 1 from public.workspace_members where workspace_id = $1", equipe)).toHaveLength(2);
    expect(await req(ines, "select 1 from public.workspaces where id = $1", equipe)).toEqual([]);
    expect(await req(ines, "select 1 from public.workspace_members where user_id <> $1", ines)).toEqual([]);
    expect(await req(ines, "select public.role_dans($1) r", equipe)).toEqual([{ r: null }]);
    // Partager une équipe ne donne pas accès à l'espace personnel.
    expect(await req(koffi, "select 1 from public.workspaces where personnel_de = $1", awa)).toEqual([]);
  });
  it("personne ne peut s'ajouter, changer son rôle ou créer un espace en direct", async () => {
    await expect(req(ines, "insert into public.workspace_members values ($1, $2, 'proprietaire')", equipe, ines)).rejects.toThrow(/permission denied/);
    await expect(req(koffi, "update public.workspace_members set role = 'proprietaire' where user_id = $1", koffi)).rejects.toThrow(/permission denied/);
    await expect(req(koffi, "delete from public.workspaces where id = $1", equipe)).rejects.toThrow(/permission denied/);
    await expect(req(ines, "insert into public.workspaces (nom) values ('X')")).rejects.toThrow(/permission denied/);
    for (const t of ["workspaces", "workspace_members", "audit_logs"]) await expect(req(null, `select 1 from public.${t}`)).rejects.toThrow(/permission denied/);
  });
  it("un espace personnel n'accueille personne d'autre", async () => {
    const perso = (await db.query("select id from public.workspaces where personnel_de = $1", [awa])).rows[0].id;
    await expect(membre(perso, koffi, "membre")).rejects.toThrow("ESPACE_PERSONNEL");
    await expect(db.query("update public.workspace_members set role = 'lecteur' where workspace_id = $1", [perso])).rejects.toThrow("ESPACE_PERSONNEL");
  });
});

describe("journal", () => {
  it("chacun voit le sien ; seuls propriétaire et administrateur voient celui de l'équipe", async () => {
    await req(awa, "select public.journaliser('mot_de_passe_change')");
    await db.query("insert into public.audit_logs (auteur_id, workspace_id, action) values ($1, $2, 'donnees_exportees')", [ines, equipe]);
    expect(await req(awa, "select 1 from public.audit_logs")).toHaveLength(2);
    expect(await req(koffi, "select 1 from public.audit_logs")).toEqual([]);
    await db.query("update public.workspace_members set role = 'administrateur' where workspace_id = $1 and user_id = $2", [equipe, koffi]);
    expect(await req(koffi, "select action from public.audit_logs")).toEqual([{ action: "donnees_exportees" }]);
  });
  it("on ne peut ni l'effacer, ni y écrire n'importe quoi", async () => {
    await expect(req(awa, "delete from public.audit_logs")).rejects.toThrow(/permission denied/);
    await expect(req(awa, "insert into public.audit_logs (auteur_id, action) values ($1, 'compte_supprime')", koffi)).rejects.toThrow(/permission denied/);
    await expect(req(awa, "select public.journaliser('compte_supprime')")).rejects.toThrow("INTROUVABLE");
    await expect(req(null, "select public.journaliser('donnees_exportees')")).rejects.toThrow(/permission denied/);
  });
});

describe("limites", () => {
  it("100 objectifs, 60 étapes et 5 000 missions au plus, même en écrivant en direct", async () => {
    const [{ id }] = await req(awa, objectif, 100);
    await expect(req(awa, objectif, 1)).rejects.toThrow("LIMITE_ATTEINTE");
    expect(await req(koffi, objectif, 1)).toHaveLength(1);
    const etapes = "insert into public.steps (goal_id, position, titre, critere) select $1, n, 'E', 'C' from generate_series(1, $2::int) n";
    await req(awa, etapes, id, 60); await expect(req(awa, etapes, id, 1)).rejects.toThrow("LIMITE_ATTEINTE");
    const missions = "insert into public.missions (goal_id, date, position, titre, minutes) select $1, '2027-01-04', n, 'M', 5 from generate_series(1, $2::int) n";
    await req(awa, missions, id, 5000); await expect(req(awa, missions, id, 1)).rejects.toThrow("LIMITE_ATTEINTE");
    await expect(req(koffi, "insert into public.steps (goal_id, position, titre, critere, taches) select id, 1, 'E', 'C', array[repeat('x', 40000)] from public.goals")).rejects.toThrow(/taches_raisonnables/);
  });
  it("20 fichiers en attente au plus", async () => {
    const depot = "insert into storage.objects (bucket_id, name) values ('programmes', $1)";
    for (let i = 0; i < 20; i++) await req(awa, depot, `${awa}/${i}.pdf`);
    await expect(req(awa, depot, `${awa}/20.pdf`)).rejects.toThrow(/row-level security/);
    await req(koffi, depot, `${koffi}/0.pdf`);
  });
});

describe("compte et équipes", () => {
  it("la seule propriétaire ne peut pas partir en laissant des membres", async () => {
    await expect(req(awa, "select public.supprimer_compte()")).rejects.toThrow("DERNIER_PROPRIETAIRE");
    await db.query("update public.workspace_members set role = 'proprietaire' where workspace_id = $1 and user_id = $2", [equipe, koffi]);
    await req(awa, "select public.supprimer_compte()");
    expect(await req(koffi, "select user_id from public.workspace_members where workspace_id = $1", equipe)).toEqual([{ user_id: koffi }]);
    expect((await db.query("select 1 from public.workspaces where personnel_de = $1", [awa])).rows).toEqual([]);
    // La trace de la suppression reste, sans dire qui.
    expect((await db.query("select auteur_id, action from public.audit_logs")).rows).toEqual([{ auteur_id: null, action: "compte_supprime" }]);
  });
  it("une équipe sans autre membre disparaît avec sa propriétaire", async () => {
    await db.query("delete from public.workspace_members where user_id = $1 and workspace_id = $2", [koffi, equipe]);
    await req(awa, "select public.supprimer_compte()");
    expect((await db.query("select 1 from public.workspaces where id = $1", [equipe])).rows).toEqual([]);
  });
  it("l'export contient les espaces et le journal ; sa version interne est fermée", async () => {
    await req(awa, "select public.journaliser('donnees_exportees')");
    const [{ r }] = await req(awa, "select public.exporter_donnees() r");
    expect(r.espaces).toHaveLength(2); expect(r.journal).toHaveLength(1); expect(r.compte.email).toBe("Awa@test");
    await expect(req(awa, "select public.exporter_suivi()")).rejects.toThrow(/permission denied/);
  });
});
