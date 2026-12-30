import { beforeAll, describe, expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";

type Tx = { query: (q: string, p?: unknown[]) => Promise<{ rows: any[] }> };
let db: any, awa: string, koffi: string;
const en = <T,>(id: string | null, f: (t: Tx) => Promise<T>): Promise<T> => enTantQue(db, id, f);
const personne = async (email: string, meta = {}) =>
  (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [email, JSON.stringify(meta)])).rows[0].id as string;

const modele = (nom: string, statut = "actif") => ({
  nom, statut, icone: "🎯", couleur: "indigo", resultat: "R", raison: "Secret", suivi: "tache", date_cible: null,
  horaire: [{ jour: 1, minutes: 30 }, { jour: 2, minutes: 30 }],
  etapes: [{ titre: "E1", critere: "C1", taches: ["t"] }, { titre: "E2", critere: "C2", taches: [] }],
  missions: [{ etape: 0, date: "2027-01-04", position: 1, titre: "M1", minutes: 30 }, { etape: 1, date: "2027-01-05", position: 2, titre: "M2", minutes: 30 }],
});
const creer = (t: Tx, p: object) => t.query("select public.creer_objectif($1) id", [JSON.stringify(p)]).then((r) => r.rows[0].id as string);
const terminer = (t: Tx, id: string) => t.query("select public.terminer_mission($1, '2027-01-04', 25, null, 3, 'appris')", [id]);

beforeAll(async () => {
  db = await ouvrirBase();
  awa = await personne("awa@test", { prenom: "Awa", fuseau: "Europe/Paris" });
  koffi = await personne("koffi@test", { prenom: " ", fuseau: "Pas/Vrai" });
});

describe("comptes", () => {
  it("crée le profil, avec Abidjan si le fuseau est inconnu", async () => {
    const p = async (id: string) => (await en(id, (t) => t.query("select prenom, fuseau from public.profiles"))).rows;
    expect(await p(awa)).toEqual([{ prenom: "Awa", fuseau: "Europe/Paris" }]);
    expect(await p(koffi)).toEqual([{ prenom: "Élève", fuseau: "Africa/Abidjan" }]);
  });
});

describe("isolation entre deux personnes", () => {
  let but: string, mission: string;
  beforeAll(async () => {
    but = await en(awa, (t) => creer(t, modele("Objectif d'Awa")));
    mission = (await en(awa, (t) => t.query("select id from public.missions where position = 1"))).rows[0].id;
    await en(awa, (t) => terminer(t, mission));
  });
  it("active RLS sur toutes les tables", async () => {
    const { rows } = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
    expect(rows).toEqual([]);
  });
  it.each(["goals", "goal_private", "goal_schedule", "steps", "missions", "sessions", "mission_notes"])("%s : Koffi ne voit et ne supprime rien", async (table) => {
    expect((await en(awa, (t) => t.query(`select * from public.${table}`))).rows.length).toBeGreaterThan(0);
    expect((await en(koffi, (t) => t.query(`select * from public.${table}`))).rows).toEqual([]);
    expect((await en(koffi, (t) => t.query(`delete from public.${table} returning 1`))).rows).toEqual([]);
    await expect(en(null, (t) => t.query(`select * from public.${table}`))).rejects.toThrow(/permission denied/);
  });
  it("Koffi ne peut ni écrire chez Awa, ni lire les compteurs, ni appeler sans compte", async () => {
    await expect(en(koffi, (t) => t.query("insert into public.missions (goal_id, date, position, titre, minutes) values ($1, '2027-01-04', 9, 'X', 5)", [but]))).rejects.toThrow();
    await expect(en(koffi, (t) => t.query("insert into public.missions (goal_id, user_id, date, position, titre, minutes) values ($1, $2, '2027-01-04', 9, 'X', 5)", [but, awa]))).rejects.toThrow(/row-level security/);
    await expect(en(koffi, (t) => terminer(t, mission))).rejects.toThrow("INTROUVABLE");
    await expect(en(koffi, (t) => t.query("select public.modifier_objectif($1, $2)", [but, JSON.stringify(modele("Vol"))]))).rejects.toThrow("INTROUVABLE");
    await expect(en(koffi, (t) => t.query("select * from public.rate_limits"))).rejects.toThrow(/permission denied/);
    await expect(en(null, (t) => creer(t, modele("Anonyme")))).rejects.toThrow(/permission denied/);
  });
  it("terminer deux fois ne compte qu'une séance", async () => {
    await en(awa, (t) => terminer(t, mission));
    expect((await en(awa, (t) => t.query("select minutes from public.sessions"))).rows).toEqual([{ minutes: 25 }]);
  });
  it("recalculer ou déplacer ne touche pas une mission terminée", async () => {
    const etapes = (await en(awa, (t) => t.query("select id, titre, critere from public.steps order by position"))).rows;
    await en(awa, (t) => t.query("select public.deplacer_missions($1)", [JSON.stringify([{ id: mission, date: "2028-01-01" }])]));
    await en(awa, (t) => t.query("select public.modifier_objectif($1, $2)", [but, JSON.stringify({ ...modele("Renommé"), etapes: [etapes[0]], missions: [{ etape: 0, date: "2027-02-01", position: 3, titre: "N", minutes: 20 }] })]));
    const r = (await en(awa, (t) => t.query("select titre, date::text, statut from public.missions order by position"))).rows;
    expect(r).toEqual([{ titre: "M1", date: "2027-01-04", statut: "faite" }, { titre: "N", date: "2027-02-01", statut: "a_faire" }]);
    expect((await en(awa, (t) => t.query("select 1 from public.steps"))).rows).toHaveLength(1);
  });
  it("annuler remet la mission à faire et garde la note", async () => {
    await en(awa, (t) => t.query("select public.annuler_mission($1)", [mission]));
    expect((await en(awa, (t) => t.query("select 1 from public.sessions"))).rows).toEqual([]);
    expect((await en(awa, (t) => t.query("select note from public.mission_notes"))).rows).toEqual([{ note: "appris" }]);
  });
});

describe("limites", () => {
  it("refuse un 4e objectif actif, accepte la pause, et bloque la reprise de trop", async () => {
    for (const n of ["But 1", "But 2", "But 3"]) await en(koffi, (t) => creer(t, modele(n)));
    await expect(en(koffi, (t) => creer(t, modele("But 4")))).rejects.toThrow("MAX_OBJECTIFS_ACTIFS");
    const id = await en(koffi, (t) => creer(t, modele("But 4", "pause")));
    await expect(en(koffi, (t) => t.query("update public.goals set statut = 'actif' where id = $1", [id]))).rejects.toThrow("MAX_OBJECTIFS_ACTIFS");
    await en(koffi, (t) => t.query("update public.goals set statut = 'pause' where nom = 'But 1'"));
    await en(koffi, (t) => t.query("update public.goals set statut = 'actif' where id = $1", [id]));
  });
  it("un échec n'enregistre rien à moitié", async () => {
    const compter = async () => (await en(koffi, (t) => t.query("select count(*)::int n from public.goals"))).rows[0].n;
    const avant = await compter(), casse = modele("Cassé", "pause");
    casse.missions[1].minutes = 0;
    await expect(en(koffi, (t) => creer(t, casse))).rejects.toThrow();
    expect(await compter()).toBe(avant);
  });
  it("limite le nombre de créations par heure", async () => {
    await expect((async () => { for (let i = 0; i < 25; i++) await en(awa, (t) => creer(t, modele(`Série ${i}`, "pause"))); })()).rejects.toThrow("TROP_DE_REQUETES");
  });
  it("supprimer le compte supprime toutes ses données", async () => {
    await db.query("delete from auth.users where id = $1", [koffi]);
    expect((await db.query("select 1 from public.missions where user_id = $1", [koffi])).rows).toEqual([]);
  });
});

describe("import d'un programme", () => {
  const importer = (t: Tx, p: object, contenu = "Semaine 1") => t.query("select public.importer_programme($1, $2) id", [JSON.stringify(p), JSON.stringify({ source: "csv", nom_fichier: "a.csv", contenu })]);
  it("garde la copie privée, enregistre tout ou rien, et la suppression garde les missions", async () => {
    const [ama, yao] = [await personne("ama@test"), await personne("yao@test")];
    await en(ama, (t) => importer(t, modele("Importé")));
    expect((await en(ama, (t) => t.query("select contenu from public.imports"))).rows).toEqual([{ contenu: "Semaine 1" }]);
    expect((await en(yao, (t) => t.query("select * from public.imports"))).rows).toEqual([]);
    expect((await en(yao, (t) => t.query("delete from public.imports returning 1"))).rows).toEqual([]);
    await expect(en(null, (t) => importer(t, modele("Anonyme")))).rejects.toThrow(/permission denied/);
    await expect(en(ama, (t) => importer(t, modele("Raté"), ""))).rejects.toThrow();
    expect((await en(ama, (t) => t.query("select nom from public.goals"))).rows).toEqual([{ nom: "Importé" }]);
    await en(ama, (t) => t.query("delete from public.imports"));
    expect((await en(ama, (t) => t.query("select 1 from public.missions"))).rows).toHaveLength(2);
  });
});

describe("stockage des fichiers", () => {
  it("chacun n'accède qu'à son dossier", async () => {
    const [ada, kof] = [await personne("ada@test"), await personne("kof@test")];
    const deposer = (t: Tx, dossier: string, seau = "programmes") => t.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [seau, `${dossier}/f.pdf`]);
    await en(ada, (t) => deposer(t, ada));
    await expect(en(kof, (t) => deposer(t, ada))).rejects.toThrow(/row-level security/);
    await expect(en(null, (t) => deposer(t, ada))).rejects.toThrow(/row-level security/);
    expect((await en(kof, (t) => t.query("select 1 from storage.objects"))).rows).toEqual([]);
    expect((await en(kof, (t) => t.query("delete from storage.objects returning 1"))).rows).toEqual([]);
    expect((await en(ada, (t) => t.query("delete from storage.objects returning 1"))).rows).toHaveLength(1);
    expect((await db.query("select public, file_size_limit::int l from storage.buckets")).rows).toEqual([{ public: false, l: 10485760 }]);
  });
});
