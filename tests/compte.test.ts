import { beforeEach, describe, expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";

let db: any, awa: string, koffi: string;
const rpc = (id: string | null, nom: string, ...p: unknown[]) => enTantQue(db, id, async (t: any) => (await t.query(`select public.${nom}(${p.map((_, i) => `$${i + 1}`)}) r`, p)).rows[0].r);
const personne = async (n: string) => (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${n}@test`, JSON.stringify({ prenom: n })])).rows[0].id;
const objectif = (n: string) => JSON.stringify({
  nom: `Objectif ${n}`, icone: "🎯", couleur: "indigo", resultat: "R", raison: `RAISON-${n}`, suivi: "tache", date_cible: null, horaire: [{ jour: 1, minutes: 30 }],
  etapes: [{ titre: "E1", critere: "C1", taches: ["t"] }], missions: [{ etape: 0, date: "2027-01-04", position: 1, titre: `MISSION-${n}`, minutes: 30 }],
});
const TABLES = ["profiles", "goals", "goal_private", "goal_schedule", "steps", "missions", "sessions", "mission_notes", "rate_limits", "imports", "missed_days", "goal_pauses", "belt_awards",
  "pair_members", "pair_invites", "goal_shares", "pair_messages", "blocks", "goal_reminders", "push_subscriptions", "reminder_sends", "weekly_reviews", "workspace_members", "targets", "target_entries", "focus_sessions", "notifications", "ai_usage", "ai_conversations", "ai_messages", "subscriptions", "offer_requests", "admins", "challenges"];
const traces = async (id: string) => { const r: string[] = []; for (const t of TABLES) if ((await db.query(`select 1 from public.${t} where ${t === "profiles" ? "id" : "user_id"} = $1`, [id])).rows.length) r.push(t); return r; };

/** Remplit toutes les tables pour une personne. */
async function vivre(id: string, n: string, autre: string) {
  const g = await rpc(id, "importer_programme", objectif(n), JSON.stringify({ source: "texte", nom_fichier: null, contenu: `PROGRAMME-${n}` }));
  const m = (await db.query("select id from public.missions where goal_id = $1", [g])).rows[0].id;
  await rpc(id, "terminer_mission", m, "2027-01-04", 30, null, 3, `NOTE-${n}`);
  await db.query("insert into public.challenges (mission_id, goal_id, user_id, minutes, etat, fini_le) values ($1, $2, $3, 30, 'gagne', now())", [m, g, id]);
  await rpc(id, "definir_rappel", g, "18:00"); await rpc(id, "noter_bilan", "2027-01-04", "juste", `BILAN-${n}`);
  await rpc(id, "enregistrer_appareil", `https://fcm.googleapis.com/${n}`, "B".repeat(87), "a".repeat(22));
  await rpc(id, "partager_objectif", g, true, false); await rpc(id, "envoyer_message", "message", `MESSAGE-${n}`);
  await db.query("insert into public.missed_days (goal_id, user_id, date) values ($1, $2, '2027-01-02')", [g, id]);
  await db.query("insert into public.goal_pauses (goal_id, user_id, debut) values ($1, $2, '2027-01-02')", [g, id]);
  await db.query("insert into public.belt_awards (goal_id, user_id, niveau, obtenue_le) values ($1, $2, 1, '2027-01-02')", [g, id]);
  await db.query("insert into public.reminder_sends values ($1, '2027-01-04', 1, '{}')", [id]);
  await rpc(id, "signaler_binome", `MOTIF-${n}`);
  await db.query("insert into public.blocks values ($1, $2, 'x')", [id, autre]);
  await db.query("insert into public.pair_invites (user_id, code) values ($1, $2)", [id, n]);
  await db.query("insert into public.events (workspace_id, auteur_id, titre, date) select workspace_id, user_id, $2, '2027-01-04' from public.workspace_members where user_id = $1", [id, `EVENEMENT-${n}`]);
  await db.query("with c as (insert into public.targets (user_id, nom, periode, source, cible) values ($1, $2, 'mois', 'manuel', 5) returning id) insert into public.target_entries (target_id, user_id, date, valeur) select id, $1, '2027-01-04', 1 from c", [id, `CIBLE-${n}`]);
  await db.query("insert into public.notifications (user_id, type, titre) values ($1, 'retire', $2)", [id, `AVIS-${n}`]);
  await rpc(id, "demander_offre", "premium", null, `DEMANDE-${n}`); await db.query("insert into public.subscriptions (user_id, plan) values ($1, 'premium')", [id]); await db.query("insert into public.admins (user_id) values ($1)", [id]);
  await rpc(id, "accorder_ia", true); const u = (await rpc(id, "reserver_ia")).id;
  await rpc(id, "conclure_ia", u, 100, 50, null, `QUESTION-${n}`, `REPONSE-${n}`, "[]");
  await db.query("insert into public.focus_sessions (id, user_id, sujet, date, minutes) values (gen_random_uuid(), $1, $2, '2027-01-04', 30)", [id, `SUJET-${n}`]);
}
beforeEach(async () => {
  db = await ouvrirBase(); [awa, koffi] = [await personne("Awa"), await personne("Koffi")];
  const { code } = await rpc(awa, "creer_invitation"); await rpc(koffi, "accepter_invitation", code);
  await vivre(awa, "Awa", koffi); await vivre(koffi, "Koffi", awa);
});

describe("exporter ses données", () => {
  it("donne tout ce qui est à soi, et rien de l'autre", async () => {
    const t = JSON.stringify(await rpc(awa, "exporter_donnees"));
    for (const x of ["RAISON", "MISSION", "NOTE", "PROGRAMME", "BILAN", "MESSAGE", "MOTIF", "EVENEMENT", "CIBLE", "SUJET", "AVIS", "QUESTION", "REPONSE", "DEMANDE"]) { expect(t).toContain(`${x}-Awa`); expect(t).not.toContain(`${x}-Koffi`); }
    expect(t).toContain("Awa@test"); expect(t).not.toContain("Koffi@test"); expect(t).not.toContain("fcm.googleapis");
    await expect(rpc(null, "exporter_donnees")).rejects.toThrow(/permission denied/);
  });
});
describe("supprimer son compte", () => {
  it("toutes les tables personnelles sont connues de ce test", async () => {
    const r = await db.query("select table_name t from information_schema.columns where table_schema = 'public' and column_name = 'user_id' order by 1");
    expect(r.rows.map((x: any) => x.t).filter((t: string) => t !== "reports").sort()).toEqual(TABLES.filter((t) => t !== "profiles").sort());
    expect((await traces(awa)).sort()).toEqual([...TABLES].sort());
  });
  it("efface toute trace, sans toucher aux objectifs de l'autre", async () => {
    await expect(rpc(null, "supprimer_compte")).rejects.toThrow(/permission denied/);
    await rpc(awa, "supprimer_compte");
    expect(await traces(awa)).toEqual([]); expect((await db.query("select 1 from auth.users where id = $1", [awa])).rows).toEqual([]);
    expect((await db.query("select titre from public.events")).rows).toEqual([{ titre: "EVENEMENT-Koffi" }]);
    // Le signalement reste, mais n'est plus relié au compte.
    expect((await db.query("select user_id from public.reports where motif = 'MOTIF-Awa'")).rows).toEqual([{ user_id: null }]);
    // La dépense du mois reste comptée, sans dire à qui.
    expect((await db.query("select user_id is null anonyme from public.ai_usage order by 1")).rows).toEqual([{ anonyme: false }, { anonyme: true }]);
    const reste = await traces(koffi); for (const t of ["profiles", "goals", "missions", "sessions", "imports", "belt_awards"]) expect(reste).toContain(t);
    expect(await rpc(koffi, "vue_binome")).toBeNull();
  });
});
