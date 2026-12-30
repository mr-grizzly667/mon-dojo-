import { beforeEach, describe, expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";

let db: any, awa: string, koffi: string, ines: string, equipe: string;
const req = (id: string | null, sql: string, ...p: unknown[]) => enTantQue(db, id, async (t: any) => (await t.query(sql, p)).rows as any[]);
const rpc = async (id: string | null, nom: string, ...p: unknown[]) => (await req(id, `select public.${nom}(${p.map((_, i) => `$${i + 1}`)}) r`, ...p))[0].r;
const personne = async (n: string) => (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${n}@test`, JSON.stringify({ prenom: n, fuseau: "Africa/Abidjan" })])).rows[0].id;
const perso = async (u: string) => (await db.query("select id from public.workspaces where personnel_de = $1", [u])).rows[0].id as string;
const entrer = async (qui: string, role = "membre", par = awa) => rpc(qui, "rejoindre_equipe", await rpc(par, "inviter_membre", equipe, role));
const projet = async (qui: string, espace: string, nom = "Boutique") => (await req(qui, "insert into public.projects (workspace_id, nom, icone) values ($1, $2, '🎯') returning id", espace, nom))[0].id as string;
const tache = async (qui: string, p: string, espace: string, titre = "T", plus = {}) => {
  const o: Record<string, unknown> = { project_id: p, workspace_id: espace, titre, ...plus }, c = Object.keys(o);
  return (await req(qui, `insert into public.tasks (${c}) values (${c.map((_, i) => `$${i + 1}`)}) returning id`, ...Object.values(o)))[0].id as string;
};
const commenter = (qui: string, t: string, texte: string, espace = equipe) => req(qui, "insert into public.task_comments (task_id, workspace_id, texte) values ($1, $2, $3) returning id", t, espace, texte);
const avis = async (qui: string) => (await req(qui, "select type, titre, donnees from public.notifications order by id")) as any[];
const types = async (qui: string) => (await avis(qui)).map((n) => n.type);

beforeEach(async () => {
  db = await ouvrirBase();
  [awa, koffi, ines] = [await personne("Awa"), await personne("Koffi"), await personne("Inès")];
  equipe = await rpc(awa, "creer_equipe", "Équipe");
});

describe("invitations", () => {
  it("un lien sert une seule fois, expire, et ne montre que le nécessaire", async () => {
    const code = await rpc(awa, "inviter_membre", equipe, "membre"); expect(code).toMatch(/^[0-9A-F]{20}$/);
    expect(await rpc(koffi, "apercu_equipe", code)).toEqual({ equipe: "Équipe", role: "membre", par: "Awa", deja: null });
    await expect(rpc(null, "apercu_equipe", code)).rejects.toThrow(/permission denied/);
    expect(await rpc(koffi, "rejoindre_equipe", code)).toEqual({ espace: equipe });
    expect(await rpc(ines, "rejoindre_equipe", code)).toEqual({ erreur: "CODE" }); expect(await rpc(ines, "apercu_equipe", code)).toBeNull();
    expect(await avis(awa)).toMatchObject([{ type: "membre_arrive", donnees: { role: "membre" } }]);
    const vieux = await rpc(awa, "inviter_membre", equipe, "lecteur"); await db.query("update public.workspace_invites set expire_le = now() - interval '1 minute'");
    expect(await rpc(ines, "rejoindre_equipe", vieux)).toEqual({ erreur: "CODE" });
    const autre = await rpc(awa, "inviter_membre", equipe, "membre"); expect(await rpc(koffi, "rejoindre_equipe", autre)).toMatchObject({ erreur: "DEJA" });
    expect((await db.query("select 1 from public.workspace_invites where code = $1", [autre])).rows).toHaveLength(1); // un membre déjà là ne consomme pas le lien
  });
  it("seuls les responsables invitent, et un administrateur n'en nomme pas d'autre", async () => {
    await entrer(koffi, "administrateur"); await entrer(ines, "membre");
    await expect(rpc(ines, "inviter_membre", equipe, "lecteur")).rejects.toThrow("DROIT");
    await expect(rpc(koffi, "inviter_membre", equipe, "administrateur")).rejects.toThrow("DROIT");
    await expect(rpc(awa, "inviter_membre", equipe, "proprietaire")).rejects.toThrow(/check constraint/);
    await expect(rpc(awa, "inviter_membre", await perso(awa), "membre")).rejects.toThrow("INTROUVABLE");
    await rpc(awa, "inviter_membre", equipe, "administrateur"); await rpc(koffi, "inviter_membre", equipe, "membre");
    // Le lien d'administrateur n'est visible que par un propriétaire.
    expect((await req(awa, "select 1 from public.workspace_invites")).length).toBe(2); expect((await req(koffi, "select role from public.workspace_invites"))).toEqual([{ role: "membre" }]);
    expect(await req(ines, "select 1 from public.workspace_invites")).toEqual([]);
    await rpc(awa, "changer_role", equipe, koffi, "membre"); // ses liens disparaissent avec son rôle
    expect(await req(awa, "select role from public.workspace_invites")).toEqual([{ role: "administrateur" }]);
  });
  it("limite les essais de codes", async () => {
    for (let i = 0; i < 30; i++) await rpc(koffi, "apercu_equipe", "0".repeat(20));
    await expect(rpc(koffi, "rejoindre_equipe", "0".repeat(20))).rejects.toThrow("TROP_DE_REQUETES");
  });
});

describe("rôles", () => {
  it("personne ne s'invite, ne se promeut ni n'écrit directement dans les tables", async () => {
    await entrer(koffi);
    for (const sql of ["insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, 'proprietaire')", "update public.workspace_members set role = 'proprietaire' where workspace_id = $1 and user_id = $2",
      "insert into public.workspace_invites (workspace_id, cree_par, code, role) values ($1, $2, 'X', 'administrateur')", "insert into public.notifications (workspace_id, user_id, type) values ($1, $2, 'mention')"])
      await expect(req(koffi, sql, equipe, koffi)).rejects.toThrow(/permission denied/);
    for (const [f, ...p] of [["changer_role", equipe, koffi, "administrateur"], ["changer_role", equipe, awa, "lecteur"], ["retirer_membre", equipe, awa], ["renommer_equipe", equipe, "X"], ["supprimer_equipe", equipe]]) await expect(rpc(koffi, f!, ...p)).rejects.toThrow("DROIT");
    for (const [f, ...p] of [["changer_role", equipe, koffi, "lecteur"], ["retirer_membre", equipe, koffi], ["renommer_equipe", equipe, "X"], ["supprimer_equipe", equipe]]) await expect(rpc(ines, f!, ...p)).rejects.toThrow("INTROUVABLE");
    for (const f of ["aviser(null,null,null,null,null,null,null,null)", "preparer_avis(now(), null)", "verrouiller_equipe(null)", "avis_a_pousser(now())", "declencher_rappels()"]) await expect(req(koffi, `select public.${f}`)).rejects.toThrow(/permission denied/);
  });
  it("un administrateur gère seulement membres et lecteurs", async () => {
    await entrer(koffi, "administrateur"); await entrer(ines);
    await rpc(koffi, "changer_role", equipe, ines, "lecteur"); expect(await types(ines)).toEqual(["role_change"]);
    await expect(rpc(koffi, "changer_role", equipe, ines, "administrateur")).rejects.toThrow("DROIT"); await expect(rpc(koffi, "retirer_membre", equipe, awa)).rejects.toThrow("DROIT");
    await rpc(koffi, "renommer_equipe", equipe, " Nouveau nom "); await rpc(koffi, "retirer_membre", equipe, ines);
    const e = await rpc(koffi, "mes_equipes"); expect(e.map((x: any) => [x.nom, x.role, x.membres.length])).toEqual([["Mon espace", "proprietaire", 1], ["Nouveau nom", "administrateur", 2]]);
    expect(JSON.stringify(e)).not.toContain("@test"); expect(await avis(ines)).toMatchObject([{ type: "retire", titre: "Nouveau nom" }]);
  });
  it("il reste toujours un propriétaire, et chacun peut partir", async () => {
    await entrer(koffi);
    await expect(rpc(awa, "retirer_membre", equipe, awa)).rejects.toThrow("DERNIER_PROPRIETAIRE"); await expect(rpc(awa, "changer_role", equipe, awa, "membre")).rejects.toThrow("DERNIER_PROPRIETAIRE");
    await expect(rpc(awa, "supprimer_compte")).rejects.toThrow("DERNIER_PROPRIETAIRE");
    await rpc(awa, "changer_role", equipe, koffi, "proprietaire"); await rpc(awa, "retirer_membre", equipe, awa);
    expect((await rpc(awa, "mes_equipes"))).toHaveLength(1); await entrer(ines, "lecteur", koffi); await rpc(koffi, "supprimer_equipe", equipe); expect((await rpc(koffi, "mes_equipes"))).toHaveLength(1);
    expect(await avis(ines)).toMatchObject([{ type: "equipe_supprimee", titre: "Équipe" }]); expect(await types(koffi)).toEqual([]);
  });
  it("partir coupe l'accès tout de suite et libère les tâches à finir", async () => {
    await entrer(koffi); const p = await projet(awa, equipe);
    const a = await tache(awa, p, equipe, "Ouverte", { responsable_id: koffi }); await tache(awa, p, equipe, "Finie", { responsable_id: koffi, statut: "terminee" });
    await commenter(koffi, a, "Je m'en occupe"); expect((await types(koffi))).toEqual(["tache_confiee"]);
    await rpc(awa, "retirer_membre", equipe, koffi);
    for (const t of ["projects", "tasks", "task_comments", "activity_logs", "events"]) expect(await req(koffi, `select 1 from public.${t}`)).toEqual([]);
    expect(await types(koffi)).toEqual(["retire"]); await expect(commenter(koffi, a, "Encore")).rejects.toThrow(/row-level security/);
    expect(await req(awa, "select titre, responsable_id from public.tasks order by titre")).toEqual([{ titre: "Finie", responsable_id: koffi }, { titre: "Ouverte", responsable_id: null }]);
    expect(await req(awa, "select count(*)::int n from public.task_comments")).toEqual([{ n: 1 }]);
  });
});

describe("déplacer un projet", () => {
  it("tout suit, sauf ce qui appartient à une personne hors de l'équipe", async () => {
    await entrer(koffi); const e = await perso(awa), p = await projet(awa, e), t = await tache(awa, p, e);
    await req(awa, "insert into public.subtasks (task_id, workspace_id, titre) values ($1, $2, 's')", t, e); await req(awa, "insert into public.milestones (project_id, workspace_id, titre) values ($1, $2, 'J')", p, e); await commenter(awa, t, "Note", e);
    await req(awa, "insert into public.events (workspace_id, titre, date, task_id) values ($1, 'PRIVÉ', '2027-01-12', $2)", e, t);
    expect(await req(koffi, "select 1 from public.projects")).toEqual([]); await expect(rpc(koffi, "deplacer_projet", p, equipe)).rejects.toThrow("INTROUVABLE"); await expect(rpc(awa, "deplacer_projet", p, await perso(koffi))).rejects.toThrow("INTROUVABLE");
    await rpc(awa, "deplacer_projet", p, equipe);
    for (const x of ["projects", "tasks", "subtasks", "milestones", "activity_logs", "task_comments"]) expect((await req(koffi, `select distinct workspace_id w from public.${x}`)), x).toEqual([{ w: equipe }]);
    expect(await req(koffi, "select 1 from public.events")).toEqual([]); expect(await req(awa, "select task_id from public.events")).toEqual([{ task_id: null }]);
    // Un simple membre ne peut pas emporter le projet d'un autre chez lui.
    await expect(rpc(koffi, "deplacer_projet", p, await perso(koffi))).rejects.toThrow("DROIT");
    await req(awa, "update public.tasks set responsable_id = $1", koffi); await rpc(awa, "deplacer_projet", p, e);
    expect(await req(koffi, "select 1 from public.tasks")).toEqual([]); expect((await types(koffi))).toEqual([]); expect(await req(awa, "select responsable_id from public.tasks")).toEqual([{ responsable_id: null }]);
  });
});

it("suivi : compte par personne, seulement pour les membres", async () => {
  await entrer(koffi); const p = await projet(awa, equipe); await tache(awa, p, equipe, "A", { responsable_id: koffi, echeance: "2027-01-05" }); await tache(awa, p, equipe, "B", { responsable_id: koffi }); await tache(awa, p, equipe, "C", { statut: "terminee" });
  const lire = (qui: string) => req(qui, "select * from public.suivi_equipe($1, '2027-01-10', '2020-01-06') order by ouvertes", equipe);
  expect(await lire(koffi)).toEqual([{ membre: awa, ouvertes: 0, en_retard: 0, terminees: 1 }, { membre: koffi, ouvertes: 2, en_retard: 1, terminees: 0 }]); expect(await lire(ines)).toEqual([]);
});
