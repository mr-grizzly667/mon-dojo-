import { beforeAll, describe, expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";

describe("supprimer un objectif en entier", () => {
  let db: any, awa: string, koffi: string;
  const req = (id: string, sql: string, p: unknown[] = []): Promise<any[]> => enTantQue(db, id, async (t: any) => (await t.query(sql, p)).rows);
  const personne = async (n: string) => (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${n}@test`, JSON.stringify({ prenom: n })])).rows[0].id;
  const creer = async (nom: string) => (await req(awa, "select public.creer_objectif($1) id", [JSON.stringify({
    nom, statut: "actif", icone: "🎯", couleur: "indigo", resultat: "R", raison: "Secret", suivi: "tache", date_cible: null, horaire: [{ jour: 1, minutes: 30 }], etapes: [{ titre: "E1", critere: "C1", taches: ["t"] }],
    missions: [{ etape: 0, date: "2027-01-04", position: 1, titre: "M1", minutes: 30 }, { etape: 0, date: "2027-01-11", position: 2, titre: "M2", minutes: 30 }],
  })]))[0].id as string;
  // Toutes les tables reliées à un objectif, lues dans la base : une table ajoutée plus tard sera vérifiée aussi.
  const reste = async (but: string) => { const tables = (await db.query("select table_name n from information_schema.columns where table_schema = 'public' and column_name = 'goal_id' and table_name in (select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE')")).rows.map((x: any) => x.n); const r: Record<string, number> = {}; for (const t of tables) { const n = (await db.query(`select count(*)::int n from public.${t} where goal_id = $1`, [but])).rows[0].n; if (n) r[t] = n; } return r; };
  beforeAll(async () => { db = await ouvrirBase(); awa = await personne("Awa"); koffi = await personne("Koffi"); });

  it("rien ne reste de lui, l'autre objectif ne bouge pas, et personne d'autre ne peut le faire", async () => {
    const but = await creer("À supprimer"), garde = await creer("À garder");
    for (const g of [but, garde]) { const m = (await req(awa, "select id from public.missions where goal_id = $1 order by position limit 1", [g]))[0].id; await req(awa, "select public.terminer_mission($1, '2027-01-04', 25, null, 3, 'appris')", [m]); await req(awa, "insert into public.goal_shares (goal_id, user_id) values ($1, $2)", [g, awa]).catch(() => []); await db.query("insert into public.belt_awards (goal_id, user_id, niveau, obtenue_le) values ($1, $2, 1, '2027-01-04')", [g, awa]); await db.query("insert into public.missed_days values ($1, $2, '2027-01-02')", [g, awa]); }
    await req(awa, "update public.goals set statut = 'pause' where id = $1", [but]);
    const avant = await reste(garde); expect(Object.keys(await reste(but))).toEqual(expect.arrayContaining(["missions", "sessions", "steps", "goal_private", "goal_schedule", "belt_awards", "missed_days", "goal_pauses"]));
    expect(await req(koffi, "delete from public.goals where id = $1 returning id", [but])).toEqual([]);
    expect(await req(awa, "delete from public.goals where id = $1 and statut in ('pause', 'atteint', 'abandonne') returning id", [but])).toEqual([{ id: but }]);
    expect(await reste(but)).toEqual({}); expect(await reste(garde)).toEqual(avant);
    expect(await req(awa, "select note from public.mission_notes")).toEqual([{ note: "appris" }]);
  });
  it("un objectif actif n'est pas touché par la suppression depuis la liste", async () => {
    const but = await creer("Encore actif");
    expect(await req(awa, "delete from public.goals where id = $1 and statut in ('pause', 'atteint', 'abandonne') returning id", [but])).toEqual([]);
  });
});
