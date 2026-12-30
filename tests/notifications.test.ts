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
const preparer = (quand: string, qui: string | null = null) => db.query("select public.preparer_avis($1, $2)", [quand, qui]);

beforeEach(async () => {
  db = await ouvrirBase();
  [awa, koffi, ines] = [await personne("Awa"), await personne("Koffi"), await personne("Inès")];
  equipe = await rpc(awa, "creer_equipe", "Équipe");
});

describe("commentaires", () => {
  it("lecteur : lit ; membre : écrit et efface les siens ; responsable : efface tout", async () => {
    await entrer(koffi); await entrer(ines, "lecteur"); const p = await projet(awa, equipe), t = await tache(awa, p, equipe);
    await commenter(awa, t, "Un"); await commenter(koffi, t, "Deux");
    expect(await req(ines, "select 1 from public.task_comments")).toHaveLength(2); await expect(commenter(ines, t, "Non")).rejects.toThrow(/row-level security/);
    await expect(req(koffi, "insert into public.task_comments (task_id, workspace_id, texte, auteur_id) values ($1, $2, 'faux', $3)", t, equipe, awa)).rejects.toThrow(/permission denied/);
    await expect(commenter(koffi, t, "Ailleurs", await perso(koffi))).rejects.toThrow(/foreign key/); await expect(commenter(koffi, t, "   ")).rejects.toThrow(/check constraint/);
    expect(await req(koffi, "delete from public.task_comments returning texte")).toEqual([{ texte: "Deux" }]); expect(await req(ines, "delete from public.task_comments returning 1")).toEqual([]);
    await commenter(koffi, t, "Trois"); expect(await req(awa, "delete from public.task_comments returning 1")).toHaveLength(2);
    expect((await avis(awa)).filter((n) => n.type === "commentaire")).toEqual([]); // l'avis part avec le commentaire effacé
  });
  it("prévient la bonne personne, une seule fois, jamais soi-même", async () => {
    await entrer(koffi); await entrer(ines); await db.query("delete from public.notifications");
    const p = await projet(awa, equipe), t = await tache(awa, p, equipe, "Logo", { responsable_id: koffi }); expect(await types(koffi)).toEqual(["tache_confiee"]);
    await commenter(awa, t, "Bonjour @inès, ton avis ? @awa"); await commenter(awa, t, "Encore un mot");
    expect(await types(awa)).toEqual([]); expect(await avis(ines)).toMatchObject([{ type: "mention", titre: "Logo", donnees: { extrait: "Bonjour @inès, ton avis ? @awa" } }]);
    expect((await avis(koffi)).map((n) => [n.type, n.donnees.extrait])).toEqual([["tache_confiee", undefined], ["commentaire", "Encore un mot"]]);
    await commenter(koffi, t, "@Inèsse n'existe pas"); expect(await types(ines)).toEqual(["mention"]); expect(await types(awa)).toEqual(["commentaire"]);
    expect(await req(koffi, "update public.notifications set lu_le = now() returning 1")).toHaveLength(2); expect(await rpc(awa, "avis_non_lus")).toBe(1); expect(await rpc(koffi, "avis_non_lus")).toBe(0);
    await expect(req(koffi, "update public.notifications set titre = 'x'")).rejects.toThrow(/permission denied/);
  });
  it("un prénom avec des signes spéciaux ne casse rien", async () => {
    const x = await personne("A.*(b"); await entrer(x); const p = await projet(awa, equipe), t = await tache(awa, p, equipe);
    await commenter(awa, t, "@Azzz(b"); expect(await types(x)).toEqual([]); await commenter(awa, t, "Merci @a.*(b !"); expect(await types(x)).toEqual(["mention"]);
  });
});

describe("rappels calculés", () => {
  it("annonce la veille et le retard une seule fois, puis se tait si la tâche est faite", async () => {
    const e = await perso(awa), p = await projet(awa, e), t = await tache(awa, p, e, "Dossier", { echeance: "2027-01-12" });
    const dort = await projet(awa, e, "Pause"); await tache(awa, dort, e, "Dort", { echeance: "2027-01-12" }); await req(awa, "update public.projects set statut = 'pause' where id = $1", dort);
    await preparer("2027-01-10T09:00Z", awa); expect(await types(awa)).toEqual([]);
    for (const h of ["09:00", "18:00"]) await preparer(`2027-01-11T${h}Z`, awa); expect(await avis(awa)).toMatchObject([{ type: "echeance", titre: "Dossier" }]);
    await preparer("2027-01-12T09:00Z", awa); expect(await types(awa)).toEqual(["echeance"]);
    await preparer("2027-01-13T09:00Z", awa); await preparer("2027-01-14T09:00Z", awa); expect(await types(awa)).toEqual(["echeance", "retard"]);
    await req(awa, "update public.tasks set statut = 'terminee' where id = $1", t); await preparer("2027-01-14T10:00Z", awa); expect(await types(awa)).toEqual([]);
  });
  it("rappelle un événement à l'heure locale, à toute l'équipe, jamais après la fin", async () => {
    await entrer(koffi); await db.query("delete from public.notifications"); await db.query("update public.profiles set fuseau = 'Europe/Paris' where id = $1", [koffi]);
    const ev = (titre: string, debut: string | null, fin: string | null, rappel: number | null, date = "2027-01-12") => req(awa, "insert into public.events (workspace_id, titre, date, debut, fin, rappel) values ($1, $2, $3, $4, $5, $6)", equipe, titre, date, debut, fin, rappel);
    await ev("Réunion", "10:00", "11:00", 30); await ev("Sans rappel", "10:00", "11:00", null); await ev("Journée", null, null, 1440, "2027-01-13");
    await preparer("2027-01-12T09:29Z", awa); expect((await avis(awa)).map((n) => n.titre)).toEqual(["Journée"]); await preparer("2027-01-12T09:30Z", awa); expect((await avis(awa)).map((n) => n.titre)).toEqual(["Journée", "Réunion"]);
    await preparer("2027-01-12T08:30Z", koffi); expect((await avis(koffi)).map((n) => n.titre).sort()).toEqual(["Journée", "Réunion"]);
    await db.query("delete from public.notifications"); await preparer("2027-01-12T11:00Z", awa); expect((await avis(awa)).map((n) => n.titre)).toEqual(["Journée"]);
  });
  it("résume la semaine le lundi, seulement s'il s'est passé quelque chose", async () => {
    await db.query("insert into public.focus_sessions (id, user_id, date, minutes) values (gen_random_uuid(), $1, '2027-01-06', 45), (gen_random_uuid(), $1, '2027-01-11', 500)", [awa]);
    await preparer("2027-01-11T06:00Z", awa); expect(await types(awa)).toEqual([]);
    await preparer("2027-01-11T09:00Z", awa); await preparer("2027-01-11T10:00Z", awa); await preparer("2027-01-12T09:00Z", awa); await preparer("2027-01-11T09:00Z", koffi);
    expect(await avis(awa)).toMatchObject([{ type: "resume", donnees: { missions: 0, taches: 0, minutes: 45 } }]); expect(await types(koffi)).toEqual([]);
  });
  it("l'envoi : laissez-passer obligatoire, une seule fois, pas la nuit, réglage respecté", async () => {
    await entrer(koffi); await db.query("delete from public.notifications");
    await rpc(koffi, "enregistrer_appareil", "https://fcm.googleapis.com/k", "B".repeat(87), "a".repeat(22));
    const p = await projet(awa, equipe); await tache(awa, p, equipe, "Logo", { responsable_id: koffi });
    const combien = async (h: string) => (await db.query("select count(*)::int n from public.avis_a_pousser($1::date + $2::time)", [new Date().toISOString().slice(0, 10), h])).rows[0].n;
    await db.query("update public.notifications set cree_le = current_date"); expect(await combien("06:59")).toBe(0); expect(await combien("08:00")).toBe(1); expect(await combien("22:00")).toBe(0);
    await req(koffi, "update public.profiles set notif_push = false where id = $1", koffi); expect(await combien("08:00")).toBe(0); await req(koffi, "update public.profiles set notif_push = true where id = $1", koffi);
    // Un fuseau où il est midi maintenant, pour que l'essai marche à toute heure.
    const d = 12 - new Date().getUTCHours(); await db.query("update public.profiles set fuseau = $1", [d ? `Etc/GMT${d > 0 ? "-" : "+"}${Math.abs(d)}` : "UTC"]); await db.query("update public.notifications set cree_le = now()");
    await db.query("insert into public.reminder_tokens (jeton) values ('J')"); expect(await rpc(null, "prendre_avis", "J")).toBeNull(); expect(await rpc(null, "prendre_avis", "X")).toBeNull();
    await rpc(null, "prendre_rappels", "J");
    expect(await rpc(null, "prendre_avis", "J")).toMatchObject([{ avis: [{ type: "tache_confiee", titre: "Logo", acteur: "Awa", equipe: "Équipe" }], appareils: [{ endpoint: "https://fcm.googleapis.com/k" }] }]);
    expect(await rpc(null, "prendre_avis", "J")).toEqual([]);
  });
});
