import { beforeEach, describe, expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";
import { conflits, heure, jourVoisin, joursDeLaVue, trier, type Element } from "@/domain/productivite/calendrier";
import { calculerCible, debutPeriode, dernieresPeriodes, periodeSuivante, type Cible, type JourActif } from "@/domain/productivite/cibles";
import { calculerStatistiques, debutFenetre } from "@/domain/productivite/statistiques";
import { ajouterJours } from "@/domain/dates";

const actif = (jour: string, x: Partial<JourActif> = {}): JourActif => ({ jour, travail: 0, concentration: 0, seances: 0, missions: 0, taches: 0, prevues: 0, tenues: 0, ...x });

describe("périodes et cibles", () => {
  it("découpe jours, semaines, mois, trimestres et années", () => {
    expect((["jour", "semaine", "mois", "trimestre", "annee"] as const).map((p) => debutPeriode(p, "2027-05-20"))).toEqual(["2027-05-20", "2027-05-17", "2027-05-01", "2027-04-01", "2027-01-01"]);
    expect(dernieresPeriodes("trimestre", "2027-02-10", 3).map((p) => [p.debut, p.fin])).toEqual([["2026-07-01", "2026-09-30"], ["2026-10-01", "2026-12-31"], ["2027-01-01", "2027-03-31"]]);
    expect(dernieresPeriodes("mois", "2028-02-29", 1)).toEqual([{ debut: "2028-02-01", fin: "2028-02-29" }]);
  });
  it("aucune période n'est sautée ni répétée sur 9 ans, années bissextiles comprises", () => {
    for (const p of ["jour", "semaine", "mois", "trimestre", "annee"] as const)
      for (let d = debutPeriode(p, "2024-01-01"), i = 0; i < 100 && d < "2033"; i++) {
        const s = periodeSuivante(p, d);
        expect(debutPeriode(p, ajouterJours(s, -1))).toBe(d); expect(debutPeriode(p, s)).toBe(s); expect(s > d).toBe(true); d = s;
      }
  });
  const c: Cible = { id: "a", nom: "Lire", periode: "semaine", source: "manuel", unite: "pages", cible: 1, cree: "2027-01-06" };
  it("additionne les saisies de la période en cours, sans reste de calcul", () => {
    const s = [["2027-01-11", .1], ["2027-01-12", .2], ["2027-01-10", 5]].map(([date, valeur]) => ({ target_id: "a", date: date as string, valeur: valeur as number }));
    const r = calculerCible(c, [], [...s, { target_id: "b", date: "2027-01-12", valeur: 9 }], "2027-01-13");
    expect(r).toMatchObject({ debut: "2027-01-11", fin: "2027-01-17", valeur: .3, part: .3, reste: .7, atteinte: false });
    // Seules les semaines depuis la création comptent dans l'historique.
    expect(r.passees).toEqual([{ debut: "2027-01-04", fin: "2027-01-10", valeur: 5, atteinte: true }]);
    // Une avancée notée pour une semaine plus ancienne reste visible.
    expect(calculerCible(c, [], [{ target_id: "a", date: "2026-12-30", valeur: 2 }], "2027-01-13").passees.map((p) => [p.debut, p.valeur])).toEqual([["2026-12-28", 2], ["2027-01-04", 0]]);
  });
  it("calcule seule le temps, les missions et les tâches", () => {
    const j = [actif("2027-01-12", { travail: 40, concentration: 30, missions: 2, taches: 3 })], v = (source: Cible["source"]) => calculerCible({ ...c, source, cible: 60 }, j, [], "2027-01-13").valeur;
    expect([v("temps"), v("concentration"), v("missions"), v("taches"), v("manuel")]).toEqual([70, 30, 2, 3, 0]);
    expect(calculerCible({ ...c, source: "temps", cible: 60 }, j, [], "2027-01-13")).toMatchObject({ part: 1, reste: 0, atteinte: true });
  });
});

describe("statistiques", () => {
  it("regroupe par semaine ou par mois et ne juge pas la journée en cours", () => {
    const j = [actif("2027-01-04", { travail: 30, missions: 1, prevues: 2, tenues: 1 }), actif("2027-01-13", { concentration: 25, prevues: 4 }), actif("2026-10-01", { travail: 500 })];
    const s = calculerStatistiques(j, "semaines", "2027-01-13");
    expect(s.barres).toHaveLength(8); expect(s.barres.at(-2)).toMatchObject({ debut: "2027-01-04", travail: 30, taux: 50 }); expect(s.barres.at(-1)).toMatchObject({ concentration: 25, taux: null });
    expect(s).toMatchObject({ travail: 30, concentration: 25, missions: 1, prevues: 2, tenues: 1, realisation: 50, actifs: 2 });
    expect(calculerStatistiques(j, "mois", "2027-01-13")).toMatchObject({ travail: 530, actifs: 3 }); expect(debutFenetre("mois", "2027-01-13")).toBe("2026-02-01");
    expect(calculerStatistiques([], "mois", "2027-01-13").realisation).toBeNull();
  });
});

describe("calendrier", () => {
  const e = (id: string, debut: string | null, fin: string | null, plus: Partial<Element> = {}): Element => ({ type: "evenement", id, titre: id, date: "2027-01-13", href: "", fait: false, detail: "", debut, fin, minutes: null, deplacable: true, ...plus });
  it("montre des semaines entières et change de période", () => {
    expect(joursDeLaVue("jour", "2027-01-13")).toEqual(["2027-01-13"]); expect(joursDeLaVue("semaine", "2027-01-13")[0]).toBe("2027-01-11");
    const m = joursDeLaVue("mois", "2027-01-13"); expect([m.length, m[0], m.at(-1)]).toEqual([35, "2026-12-28", "2027-01-31"]);
    expect(joursDeLaVue("mois", "2027-02-01")).toHaveLength(28);
    expect([jourVoisin("mois", "2027-01-31", 1), jourVoisin("mois", "2027-03-31", -1), jourVoisin("semaine", "2027-01-13", -1), jourVoisin("jour", "2026-12-31", 1)]).toEqual(["2027-02-01", "2027-02-01", "2027-01-06", "2027-01-01"]);
  });
  it("repère les vrais chevauchements seulement", () => {
    const r = conflits([e("a", "09:00:00", "10:00:00"), e("b", "10:00:00", "11:00:00"), e("c", "09:30:00", "09:45:00"), e("d", null, null), e("f", "09:00:00", "10:00:00", { date: "2027-01-14" })]);
    expect([...r]).toEqual([["a", ["c"]], ["c", ["a"]]]);
  });
  it("trie et écrit les heures", () => {
    expect(trier([e("b", "14:00:00", "15:00:00"), e("a", "09:00:00", "10:00:00"), e("m", null, null, { type: "mission" })]).map((x) => x.id)).toEqual(["m", "a", "b"]);
    expect([heure("09:00:00"), heure("14:05:00")]).toEqual(["9\u00a0h", "14\u00a0h\u00a005"]);
  });
});

describe("base : droits, concentration et activité", () => {
  let db: any, awa: string, koffi: string, perso: string, equipe: string;
  const req = (id: string | null, sql: string, ...p: unknown[]) => enTantQue(db, id, async (t: any) => (await t.query(sql, p)).rows as any[]);
  const personne = async (n: string) => (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${n}@test`, JSON.stringify({ prenom: n })])).rows[0].id;
  const role = (u: string, r: string) => db.query("insert into public.workspace_members (workspace_id, user_id, role) values ($1, $2, $3) on conflict (workspace_id, user_id) do update set role = excluded.role", [equipe, u, r]);
  const tache = async (espace: string, titre = "T") => {
    const [{ id: p }] = await req(awa, "insert into public.projects (workspace_id, nom, icone) values ($1, 'P', '📁') returning id", espace);
    return { p, t: (await req(awa, "insert into public.tasks (project_id, workspace_id, titre) values ($1, $2, $3) returning id", p, espace, titre))[0].id as string };
  };
  const evenement = (qui: string, espace: string, tache: string | null = null, debut: string | null = null, fin: string | null = null) =>
    req(qui, "insert into public.events (workspace_id, task_id, titre, date, debut, fin) values ($1, $2, 'E', '2027-01-13', $3, $4) returning id", espace, tache, debut, fin);
  const focus = (qui: string, id: string, minutes: number, projet: string | null = null, t: string | null = null) => req(qui, "select public.noter_concentration($1, $2, ' Lecture ', $3, $4)", id, minutes, projet, t);
  const ID = "00000000-0000-4000-8000-000000000001", ID2 = "00000000-0000-4000-8000-000000000002";
  const passees = async (t: string) => (await db.query("select minutes_passees n from public.tasks where id = $1", [t])).rows[0].n;

  beforeEach(async () => {
    db = await ouvrirBase();
    [awa, koffi] = [await personne("Awa"), await personne("Koffi")];
    perso = (await db.query("select id from public.workspaces where personnel_de = $1", [awa])).rows[0].id;
    equipe = (await db.query("insert into public.workspaces (nom) values ('Équipe') returning id")).rows[0].id;
    await role(awa, "proprietaire");
  });

  it("tout reste invisible et intouchable pour les autres", async () => {
    await role(koffi, "administrateur");
    await evenement(awa, perso); await focus(awa, ID, 30);
    const [{ id: c }] = await req(awa, "insert into public.targets (nom, periode, source, cible) values ('Lire', 'mois', 'manuel', 3) returning id");
    await req(awa, "insert into public.target_entries (target_id, date, valeur) values ($1, '2027-01-13', 1)", c);
    for (const x of ["events", "targets", "target_entries", "focus_sessions"]) {
      expect(await req(awa, `select 1 from public.${x}`)).toHaveLength(1);
      expect(await req(koffi, `select 1 from public.${x}`)).toEqual([]);
      if (x !== "focus_sessions") expect(await req(koffi, `delete from public.${x} returning 1`)).toEqual([]);
      await expect(req(null, `select 1 from public.${x}`)).rejects.toThrow(/permission denied/);
    }
    await expect(req(koffi, "insert into public.target_entries (target_id, date, valeur) values ($1, '2027-01-13', 1)", c)).rejects.toThrow(/foreign key/);
    await expect(evenement(koffi, perso)).rejects.toThrow(/row-level security/);
    await expect(req(koffi, "select public.supprimer_concentration($1)", ID)).rejects.toThrow("INTROUVABLE");
    await expect(req(awa, "insert into public.targets (user_id, nom, periode, source, cible) values ($1, 'x', 'mois', 'manuel', 3)", koffi)).rejects.toThrow(/permission denied/);
    await expect(req(awa, "insert into public.focus_sessions (id, date, minutes) values ($1, '2027-01-13', 9)", ID2)).rejects.toThrow(/permission denied/);
    await expect(req(null, "select public.activite_par_jour('2027-01-01', '2027-01-31')")).rejects.toThrow(/permission denied/);
  });
  it("événements d'équipe : le lecteur lit, le membre écrit ; la tâche liée vient du même espace", async () => {
    await evenement(awa, equipe); await role(koffi, "lecteur");
    expect(await req(koffi, "select 1 from public.events")).toHaveLength(1);
    expect(await req(koffi, "update public.events set titre = 'x' returning 1")).toEqual([]); await expect(evenement(koffi, equipe)).rejects.toThrow(/row-level security/);
    await role(koffi, "membre"); expect(await req(koffi, "update public.events set date = '2027-01-14' returning 1")).toHaveLength(1);
    await expect(req(koffi, "update public.events set workspace_id = $1", perso)).rejects.toThrow(/permission denied/);
    const { t } = await tache(perso); await expect(evenement(awa, equipe, t)).rejects.toThrow(/foreign key/);
    await evenement(awa, perso, t); await req(awa, "delete from public.tasks"); expect(await req(awa, "select task_id from public.events where workspace_id = $1", perso)).toEqual([{ task_id: null }]);
    for (const [d, f] of [["10:00", "09:00"], ["10:00", "10:00"], ["10:00", null], [null, "10:00"]]) await expect(evenement(awa, perso, null, d, f)).rejects.toThrow(/evenement_heures/);
  });
  it("une séance s'ajoute une seule fois au temps de sa tâche, et se retire", async () => {
    const { p, t } = await tache(perso);
    await focus(awa, ID, 30, null, t); await focus(awa, ID, 30, null, t); expect(await passees(t)).toBe(30);
    expect(await req(awa, "select project_id, sujet, minutes from public.focus_sessions")).toEqual([{ project_id: p, sujet: "Lecture", minutes: 30 }]);
    await focus(awa, ID2, 15, p); expect(await passees(t)).toBe(30);
    await expect(focus(koffi, ID, 30)).resolves.toBeDefined(); // identifiant déjà pris : rien n'est écrit
    expect(await req(koffi, "select 1 from public.focus_sessions")).toEqual([]);
    await req(awa, "select public.supprimer_concentration($1)", ID); expect(await passees(t)).toBe(0);
  });
  it("pas de séance sur la tâche ou le projet d'un autre, ni pour un lecteur", async () => {
    const { p, t } = await tache(perso), e = await tache(equipe);
    for (const [a, b] of [[null, t], [p, null]]) await expect(focus(koffi, ID, 30, a, b)).rejects.toThrow("INTROUVABLE");
    await role(koffi, "lecteur"); await expect(focus(koffi, ID, 30, null, e.t)).rejects.toThrow("INTROUVABLE");
    await role(koffi, "membre"); await focus(koffi, ID, 30, null, e.t); expect(await passees(e.t)).toBe(30);
    // Retiré de l'équipe, il garde sa séance mais ne change plus la tâche.
    await db.query("delete from public.workspace_members where user_id = $1 and workspace_id = $2", [koffi, equipe]);
    await req(koffi, "select public.supprimer_concentration($1)", ID); expect(await passees(e.t)).toBe(30);
    for (const m of [0, 1441]) await expect(focus(awa, ID2, m)).rejects.toThrow(/check/);
  });
  it("l'activité par jour compte les vraies données, sans celles des autres", async () => {
    const { t } = await tache(perso); await tache(equipe);
    const [{ j }] = await req(awa, "select public.jour_local($1)::text j", awa).catch(async () => (await db.query("select public.jour_local($1)::text j", [awa])).rows);
    const [{ id: g }] = await req(awa, "insert into public.goals (nom, icone, couleur, resultat, suivi) values ('Objectif', '🎯', 'vert', 'R', 'tache') returning id");
    const [{ id: m }] = await req(awa, "insert into public.missions (goal_id, date, position, titre, minutes) values ($1, $2, 0, 'M', 30) returning id", g, j);
    await req(awa, "insert into public.missions (goal_id, date, position, titre, minutes) values ($1, $2, 1, 'N', 30)", g, j);
    await req(awa, "select public.terminer_mission($1, $2, 40, null, null, null)", m, j);
    await req(awa, "update public.tasks set echeance = $2, statut = 'terminee' where id = $1", t, j); await focus(awa, ID, 25);
    const lire = async (q: string) => (await req(q, "select public.activite_par_jour($1::date - 1, $1) r", j))[0].r;
    expect(await lire(awa)).toEqual([{ jour: j, travail: 40, concentration: 25, seances: 1, missions: 1, taches: 1, prevues: 3, tenues: 2 }]);
    await role(koffi, "membre"); expect(await lire(koffi)).toEqual([]);
    // Un objectif en pause n'attend plus rien.
    await req(awa, "update public.goals set statut = 'pause'"); expect((await lire(awa))[0]).toMatchObject({ prevues: 2, tenues: 2 });
  });
  it("limites, export et effacement du compte", async () => {
    await expect(req(awa, "insert into public.targets (nom, periode, source, cible) select 'C', 'mois', 'manuel', 1 from generate_series(1, 51)")).rejects.toThrow("LIMITE_ATTEINTE");
    await expect(req(awa, "insert into public.events (workspace_id, titre, date) select $1, 'E', '2027-01-01' from generate_series(1, 5001)", perso)).rejects.toThrow("LIMITE_ATTEINTE");
    const [{ id: c }] = await req(awa, "insert into public.targets (nom, periode, source, cible) values ('CIBLE-AWA', 'mois', 'manuel', 3) returning id");
    await req(awa, "insert into public.target_entries (target_id, date, valeur) values ($1, '2027-01-13', 2.5)", c); await evenement(awa, perso); await evenement(awa, equipe); await focus(awa, ID, 30);
    const [{ r }] = await req(awa, "select public.exporter_donnees() r");
    expect(r.cibles[0]).toMatchObject({ nom: "CIBLE-AWA", saisies: [{ date: "2027-01-13", valeur: 2.5 }] }); expect(r.evenements).toHaveLength(2); expect(r.concentration[0].sujet).toBe("Lecture");
    expect(r).toHaveProperty("projets"); expect(r).toHaveProperty("objectifs"); expect(JSON.stringify(r)).not.toContain(awa);
    await expect(req(awa, "select public.exporter_projets()")).rejects.toThrow(/permission denied/);
    await role(koffi, "proprietaire"); await req(awa, "select public.supprimer_compte()");
    for (const x of ["targets", "target_entries", "focus_sessions"]) expect((await db.query(`select 1 from public.${x}`)).rows).toEqual([]);
    expect((await db.query("select auteur_id from public.events")).rows).toEqual([{ auteur_id: null }]); // l'événement d'équipe reste
  });
});
