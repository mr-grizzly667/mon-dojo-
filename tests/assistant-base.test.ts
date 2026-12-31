import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";

let db: any, awa: string, koffi: string, chezAwa: string, projet: string, tache: string;
const req = (id: string | null, sql: string, ...p: unknown[]): Promise<any[]> => enTantQue(db, id, async (t: any) => (await t.query(sql, p)).rows);
const rpc = async (id: string | null, nom: string, ...p: unknown[]) => (await req(id, `select public.${nom}(${p.map((_, i) => `$${i + 1}`)}) r`, ...p))[0].r;
const personne = async (n: string) => (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${n}@test`, JSON.stringify({ prenom: n })])).rows[0].id;
const dans = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const reserver = async (qui: string) => (await rpc(qui, "reserver_ia")).id as string;
const conclure = (qui: string, id: string, reponse: string | null, props: unknown[] = [], conv: string | null = null, jetons: [number | null, number | null] = [1000, 200]) => rpc(qui, "conclure_ia", id, ...jetons, conv, "Ma question", reponse, JSON.stringify(props));
const proposer = async (qui: string, ...props: unknown[]) => { await conclure(qui, await reserver(qui), "Voici", props); return (await req(qui, "select max(id)::int m from public.ai_messages"))[0].m as number; };
const appliquer = (qui: string, m: number, choix: number[]) => rpc(qui, "appliquer_propositions", m, JSON.stringify(choix));
const etat = (qui: string) => rpc(qui, "etat_ia");
const regler = (sql: string) => db.query(`update public.ai_settings set ${sql}`);
/** Le quota vient de l'offre gratuite, celle de tous les comptes de ce test. */
const quota = (n: number) => db.query("update public.plans set ia_mois = $1 where code = 'gratuit'", [n]);
const lire = async () => (await db.query("select priorite, echeance::text, minutes_estimees from public.tasks where id = $1", [tache])).rows[0];
const changer = (apres: object, avant: object, cible = tache) => ({ type: "modifier_tache", cible, titre: "Rapport", avant, apres });

beforeAll(async () => { db = await ouvrirBase(); });
beforeEach(async () => {
  // Une seule base pour tout le fichier : on repart de zéro à chaque essai.
  await db.query("delete from auth.users"); await db.query("delete from public.ai_usage"); await db.query("delete from public.workspaces"); await regler("actif = true, plafond_mois = 5000000"); await quota(30);
  [awa, koffi] = [await personne("Awa"), await personne("Koffi")];
  chezAwa = (await db.query("select id from public.workspaces where personnel_de = $1", [awa])).rows[0].id;
  projet = (await req(awa, "insert into public.projects (workspace_id, nom, icone) values ($1, 'Site', '📁') returning id", chezAwa))[0].id;
  tache = (await req(awa, "insert into public.tasks (project_id, workspace_id, titre) values ($1, $2, 'Rapport') returning id", projet, chezAwa))[0].id;
  await rpc(awa, "accorder_ia", true);
});

describe("accord et quotas", () => {
  it("rien sans accord ; le retirer efface les conversations et laisse une trace", async () => {
    await expect(reserver(koffi)).rejects.toThrow("ACCORD_IA"); expect(await etat(koffi)).toEqual({ accord: false, quota: 30, reste: 30, ouvert: true });
    await conclure(awa, await reserver(awa), "Bonjour"); expect(await etat(awa)).toMatchObject({ accord: true, reste: 29 });
    const tard = await reserver(awa); await rpc(awa, "accorder_ia", false);
    expect(await req(awa, "select 1 from public.ai_conversations")).toEqual([]); expect(await conclure(awa, tard, "Trop tard")).toBeNull(); expect(await req(awa, "select 1 from public.ai_messages")).toEqual([]);
    expect((await req(awa, "select action from public.audit_logs order by id")).map((x) => x.action)).toEqual(["ia_activee", "ia_desactivee"]);
    await expect(req(awa, "update public.profiles set ia_accord_le = now()")).rejects.toThrow(/permission denied/);
  });
  it("compte les réponses, rend les échecs, mais pas sans fin", async () => {
    await quota(2); await conclure(awa, await reserver(awa), "Un"); await conclure(awa, await reserver(awa), null); expect(await etat(awa)).toMatchObject({ reste: 1 });
    await conclure(awa, await reserver(awa), "Deux"); await expect(reserver(awa)).rejects.toThrow("QUOTA_IA"); expect(await etat(awa)).toMatchObject({ reste: 0 });
    await rpc(koffi, "accorder_ia", true); for (let i = 0; i < 4; i++) await conclure(koffi, await reserver(koffi), null); expect(await etat(koffi)).toMatchObject({ reste: 2 }); await expect(reserver(koffi)).rejects.toThrow("QUOTA_IA");
    // Le mois suivant, tout revient.
    await db.query("update public.ai_usage set cree_le = cree_le - interval '32 days'"); expect(await etat(awa)).toMatchObject({ reste: 2 }); await reserver(awa);
  });
  it("une demande restée en plan est rendue après 10 minutes", async () => {
    await quota(1); await reserver(awa); await expect(reserver(awa)).rejects.toThrow("QUOTA_IA");
    await db.query("update public.ai_usage set cree_le = greatest(public.mois_ia(), now() - interval '11 minutes')");
    if ((await db.query("select now() - interval '11 minutes' > public.mois_ia() ok")).rows[0].ok) await reserver(awa);
  });
  it("s'arrête avant le plafond du site, et garde le vrai coût", async () => {
    const max = Number((await db.query("select public.cout_max_ia() c")).rows[0].c); expect(max).toBe(7000);
    await regler(`plafond_mois = ${max + 100}`); const u = await reserver(awa); expect(await etat(awa)).toMatchObject({ ouvert: false }); await expect(reserver(awa)).rejects.toThrow("PLAFOND_IA");
    await conclure(awa, u, "Bonjour", [], null, [1000, 200]); // 1 000 × 0,10 $ + 200 × 0,50 $ par million = 0,0002 $
    expect((await db.query("select cout::int, etat, entree, sortie from public.ai_usage")).rows).toEqual([{ cout: 200, etat: "ok", entree: 1000, sortie: 200 }]);
    await expect(reserver(awa)).rejects.toThrow("PLAFOND_IA"); await regler("plafond_mois = 100000"); const v = await reserver(awa); await conclure(awa, v, null, [], null, [null, null]);
    expect((await db.query("select cout::int from public.ai_usage where id = $1", [v])).rows).toEqual([{ cout: max }]); // coût inconnu : compté au plus haut
    await regler("actif = false"); await expect(reserver(awa)).rejects.toThrow("IA_COUPEE");
  });
  it("limite le nombre de demandes par heure", async () => {
    await quota(100); for (let i = 0; i < 20; i++) await conclure(awa, await reserver(awa), "x"); await expect(reserver(awa)).rejects.toThrow("TROP_DE_REQUETES");
  });
});

describe("cloisonnement", () => {
  it("personne ne lit ni ne conclut à la place d'un autre", async () => {
    const u = await reserver(awa); await rpc(koffi, "accorder_ia", true); await expect(conclure(koffi, u, "Pirate")).rejects.toThrow("INTROUVABLE");
    const c = await conclure(awa, u, "Privé", [changer({ priorite: "haute" }, { priorite: "normale" })]); await expect(conclure(awa, u, "Deux fois")).rejects.toThrow("INTROUVABLE");
    for (const t of ["ai_conversations", "ai_messages"]) expect(await req(koffi, `select 1 from public.${t}`)).toEqual([]);
    expect(await req(koffi, "delete from public.ai_conversations returning 1")).toEqual([]);
    const m = (await req(awa, "select max(id)::int m from public.ai_messages"))[0].m; await expect(appliquer(koffi, m, [0])).rejects.toThrow("DEJA_FAIT");
    // Koffi donne le numéro de la conversation d'Awa : il obtient la sienne.
    expect(await conclure(koffi, await reserver(koffi), "À moi", [], c)).not.toBe(c); expect(await req(awa, "select 1 from public.ai_messages")).toHaveLength(2);
  });
  it("les réglages, la consommation et les messages ne s'écrivent pas depuis l'app", async () => {
    for (const sql of ["select 1 from public.ai_settings", "select 1 from public.ai_usage", "update public.ai_settings set plafond_mois = 999", "insert into public.ai_messages (conversation_id, user_id, auteur, texte) values (gen_random_uuid(), gen_random_uuid(), 'sensei', 'x')", "update public.ai_messages set etat = 'attente'"]) await expect(req(awa, sql)).rejects.toThrow(/permission denied/);
    for (const [f, ...p] of [["etat_ia"], ["reserver_ia"], ["accorder_ia", true], ["appliquer_propositions", 1, "[0]"]] as [string, ...unknown[]][]) await expect(rpc(null, f, ...p)).rejects.toThrow(/permission denied/);
  });
});

describe("confirmation", () => {
  it("applique seulement ce qui est coché, une seule fois", async () => {
    const m = await proposer(awa, changer({ priorite: "haute", echeance: dans(3) }, { priorite: "normale", echeance: null }), { type: "creer_sous_tache", cible: tache, titre: "Plan", avant: {}, apres: { titre: "Plan" } },
      { type: "creer_tache", cible: projet, titre: "Relire", avant: {}, apres: { titre: "Relire", priorite: "normale", echeance: null, minutes_estimees: 30 } }, { type: "creer_evenement", cible: null, titre: "Calme", avant: {}, apres: { titre: "Calme", date: dans(2), debut: "09:00", fin: "10:00" } });
    expect(await lire()).toMatchObject({ priorite: "normale" }); expect(await appliquer(awa, m, [0, 1, 3])).toBe(3);
    expect(await lire()).toEqual({ priorite: "haute", echeance: dans(3), minutes_estimees: null }); expect(await req(awa, "select titre from public.subtasks")).toEqual([{ titre: "Plan" }]);
    expect(await req(awa, "select titre, debut::text, workspace_id from public.events")).toEqual([{ titre: "Calme", debut: "09:00:00", workspace_id: chezAwa }]); expect(await req(awa, "select 1 from public.tasks where titre = 'Relire'")).toEqual([]);
    expect(await req(awa, "select etat, choix from public.ai_messages where id = $1", m)).toEqual([{ etat: "appliquee", choix: [0, 1, 3] }]);
    await expect(appliquer(awa, m, [2])).rejects.toThrow("DEJA_FAIT"); expect(await req(awa, "select 1 from public.audit_logs where action = 'ia_changements'")).toHaveLength(1);
  });
  it("« non merci » ne change rien", async () => {
    const m = await proposer(awa, changer({ priorite: "haute" }, { priorite: "normale" })); expect(await appliquer(awa, m, [])).toBe(0);
    expect(await lire()).toMatchObject({ priorite: "normale" }); await expect(appliquer(awa, m, [0])).rejects.toThrow("DEJA_FAIT");
  });
  it("tout ou rien : un élément changé depuis annule l'ensemble", async () => {
    const m = await proposer(awa, { type: "creer_sous_tache", cible: tache, titre: "Plan", avant: {}, apres: { titre: "Plan" } }, changer({ priorite: "haute" }, { priorite: "normale" }));
    await req(awa, "update public.tasks set priorite = 'basse' where id = $1", tache); await expect(appliquer(awa, m, [0, 1])).rejects.toThrow("A_CHANGE:Rapport");
    expect(await req(awa, "select 1 from public.subtasks")).toEqual([]); expect(await lire()).toMatchObject({ priorite: "basse" }); expect(await appliquer(awa, m, [0])).toBe(1); // encore en attente : on peut choisir autrement
  });
  it("refuse une proposition trop ancienne ou une date passée", async () => {
    const m = await proposer(awa, changer({ echeance: dans(-2) }, { echeance: null }), changer({ priorite: "haute" }, { priorite: "normale" }));
    await expect(appliquer(awa, m, [0])).rejects.toThrow("TROP_VIEUX"); await db.query("update public.ai_messages set cree_le = now() - interval '4 days'"); await expect(appliquer(awa, m, [1])).rejects.toThrow("TROP_VIEUX"); expect(await appliquer(awa, m, [])).toBe(0);
  });
  it("les droits restent ceux de la personne : ni chez un autre, ni comme lecteur", async () => {
    await rpc(koffi, "accorder_ia", true); const props = [changer({ priorite: "haute" }, { priorite: "normale" }), { type: "creer_sous_tache", cible: tache, titre: "Intrus", avant: {}, apres: { titre: "Intrus" } }, { type: "creer_tache", cible: projet, titre: "Intrus", avant: {}, apres: { titre: "Intrus", priorite: "normale" } }];
    const m = await proposer(koffi, ...props); for (const i of [0, 1, 2]) await expect(appliquer(koffi, m, [i])).rejects.toThrow("A_CHANGE");
    const equipe = await rpc(awa, "creer_equipe", "Club"); await db.query("insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, 'lecteur')", [equipe, koffi]);
    const p = (await req(awa, "insert into public.projects (workspace_id, nom, icone) values ($1, 'Fête', '🎉') returning id", equipe))[0].id, t = (await req(awa, "insert into public.tasks (project_id, workspace_id, titre) values ($1, $2, 'Salle') returning id", p, equipe))[0].id;
    const l = await proposer(koffi, changer({ priorite: "haute" }, { priorite: "normale" }, t), { type: "creer_sous_tache", cible: t, titre: "Non", avant: {}, apres: { titre: "Non" } }); await expect(appliquer(koffi, l, [0])).rejects.toThrow("A_CHANGE"); await expect(appliquer(koffi, l, [1])).rejects.toThrow(/row-level security/);
    expect(await lire()).toMatchObject({ priorite: "normale" }); expect((await db.query("select 1 from public.subtasks")).rows).toEqual([]);
  });
  it("déplace une mission à faire, jamais une mission finie", async () => {
    const g = (await db.query("insert into public.goals (user_id, nom, icone, couleur, resultat, suivi) select $1, 'But', '🎯', couleur, 'R', 'tache' from public.templates limit 1 returning id", [awa])).rows[0].id;
    const mission = async (statut: string) => (await db.query("insert into public.missions (goal_id, user_id, date, position, titre, minutes, statut, faite_date) values ($1, $2, $3, 0, 'M', 30, $4, $5) returning id", [g, awa, dans(1), statut, statut === "faite" ? dans(0) : null])).rows[0].id;
    const [a, b] = [await mission("a_faire"), await mission("faite")], d = (cible: string) => ({ type: "deplacer_mission", cible, titre: "M", avant: { date: dans(1) }, apres: { date: dans(4) } });
    const m = await proposer(awa, d(a), d(b)); await expect(appliquer(awa, m, [0, 1])).rejects.toThrow("A_CHANGE"); expect(await appliquer(awa, m, [0])).toBe(1); expect((await db.query("select date::text from public.missions where id = $1", [a])).rows[0].date).toBe(dans(4));
  });
});
