import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";
import { codeTotp } from "../dev/emulateur.mjs";
import { avantages, direFin, direPrix, schemaDemandeOffre, schemaDonner, schemaOffre, schemaReglages, total, type Offre } from "@/domain/offre";
import { direAvis } from "@/domain/equipe/avis";

let db: any, awa: string, koffi: string, chef: string, chezAwa: string;
const totp = (age = 0) => ({ aal: "aal2", amr: [{ method: "password", timestamp: 1 }, { method: "totp", timestamp: Math.floor(Date.now() / 1000) - age }] });
const req = (id: string | null, sql: string, p: unknown[] = [], jeton = {}): Promise<any[]> => enTantQue(db, id, async (t: any) => (await t.query(sql, p)).rows, jeton);
const rpcJeton = async (id: string | null, jeton: object, nom: string, ...p: unknown[]) => (await req(id, `select public.${nom}(${p.map((_, i) => `$${i + 1}`)}) r`, p, jeton))[0].r;
const rpc = (id: string | null, nom: string, ...p: unknown[]) => rpcJeton(id, {}, nom, ...p);
const adm = (nom: string, ...p: unknown[]) => rpcJeton(chef, totp(), nom, ...p);
const personne = async (n: string) => (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${n}@test`, JSON.stringify({ prenom: n })])).rows[0].id;
const dans = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const projet = async (qui: string, espace = chezAwa, statut = "actif") => (await req(qui, "insert into public.projects (workspace_id, nom, icone, statut) values ($1, 'SECRET', 'x', $2) returning id", [espace, statut]))[0].id as string;
const abonner = (qui: string, plan: string, fin: string | null = null, places: number | null = null) => db.query("insert into public.subscriptions (user_id, plan, fin, places) values ($1, $2, $3, $4) on conflict (user_id) do update set plan = $2, fin = $3, places = $4", [qui, plan, fin, places]);
const inviter = async (qui: string, equipe: string, invite: string) => rpc(invite, "rejoindre_equipe", await rpc(qui, "inviter_membre", equipe, "membre"));
const journal = async () => (await db.query("select action, cible_id, details from public.admin_logs order by id")).rows;

let depart: any[];
beforeAll(async () => { db = await ouvrirBase(); depart = (await db.query("select * from public.plans order by rang")).rows; });
beforeEach(async () => {
  await db.query("delete from auth.users"); await db.query("delete from public.workspaces"); await db.query("delete from public.admin_logs"); await db.query("delete from public.reports"); await db.query("delete from public.ai_usage");
  for (const p of depart) await db.query("update public.plans set nom = $2, prix = $3, projets_max = $4, equipes_max = $5, membres_max = $6, ia_mois = $7 where code = $1", [p.code, p.nom, p.prix, p.projets_max, p.equipes_max, p.membres_max, p.ia_mois]);
  [awa, koffi, chef] = [await personne("Awa"), await personne("Koffi"), await personne("Ama")];
  await db.query("insert into public.admins (user_id) values ($1)", [chef]);
  chezAwa = (await db.query("select id from public.workspaces where personnel_de = $1", [awa])).rows[0].id;
});

describe("limites de l'offre", () => {
  it("5 projets actifs en gratuit ; en pause, ils ne comptent pas, et tout reste modifiable", async () => {
    const l: string[] = []; for (let i = 0; i < 5; i++) l.push(await projet(awa));
    await expect(projet(awa)).rejects.toThrow("OFFRE_PROJETS"); const dort = await projet(awa, chezAwa, "pause");
    await expect(req(awa, "update public.projects set statut = 'actif' where id = $1", [dort])).rejects.toThrow("OFFRE_PROJETS");
    await req(awa, "update public.projects set nom = 'Autre' where id = $1", [l[0]]); await req(awa, "update public.projects set statut = 'termine' where id = $1", [l[0]]);
    await req(awa, "update public.projects set statut = 'actif' where id = $1", [dort]);
  });
  it("plusieurs projets dans une seule requête ne contournent pas la limite", async () => {
    await expect(req(awa, "insert into public.projects (workspace_id, nom, icone) select $1, 'P', 'x' from generate_series(1, 6)", [chezAwa])).rejects.toThrow("OFFRE_PROJETS");
  });
  it("à la fin de l'offre, rien n'est effacé : on ne peut seulement plus ajouter", async () => {
    await abonner(awa, "premium", dans(0)); for (let i = 0; i < 8; i++) await projet(awa);
    await abonner(awa, "premium", dans(-1)); expect((await rpc(awa, "mon_offre"))).toMatchObject({ perso: "gratuit", fin: null, projets: 8 });
    expect(await req(awa, "select 1 from public.projects")).toHaveLength(8); await expect(projet(awa)).rejects.toThrow("OFFRE_PROJETS");
    expect(await req(awa, "update public.projects set nom = 'Encore à moi' returning id")).toHaveLength(8);
    expect(JSON.stringify(await rpc(awa, "exporter_donnees"))).toContain("Encore à moi"); expect(await req(awa, "delete from public.projects returning id")).toHaveLength(8);
  });
  it("déplacer un projet compte aussi", async () => {
    const e = await rpc(awa, "creer_equipe", "Club"); for (let i = 0; i < 5; i++) await projet(awa, e);
    const p = await projet(awa); await expect(rpc(awa, "deplacer_projet", p, e)).rejects.toThrow("OFFRE_PROJETS");
  });
  it("une équipe de 3 personnes en gratuit", async () => {
    const e = await rpc(awa, "creer_equipe", "Club"); await expect(rpc(awa, "creer_equipe", "Deux")).rejects.toThrow("OFFRE_EQUIPES");
    await inviter(awa, e, koffi); await inviter(awa, e, chef); const binta = await personne("Binta"); expect((await rpc(koffi, "droits_equipe", e))).toEqual({ offre: "Gratuit", membres_max: 3, suivi: false, place: false });
    await expect(inviter(awa, e, binta)).rejects.toThrow("OFFRE_PLEINE"); expect(await rpc(binta, "droits_equipe", e)).toBeNull();
  });
  it("l'offre Équipe : places payées, comptées une fois par personne, et avantages pour chaque membre", async () => {
    await abonner(awa, "equipe", null, 3); const e = await rpc(awa, "creer_equipe", "Un"), f = await rpc(awa, "creer_equipe", "Deux");
    await inviter(awa, e, koffi); await inviter(awa, f, koffi); await inviter(awa, f, chef); const binta = await personne("Binta");
    await expect(inviter(awa, e, binta)).rejects.toThrow("OFFRE_PLEINE"); await inviter(awa, e, chef);
    expect(await rpc(awa, "mon_offre")).toMatchObject({ places: 3, places_prises: 3, equipes: 2 });
    // Koffi profite de l'IA et des projets, mais ne peut pas créer cinq équipes à son tour.
    expect(await rpc(koffi, "etat_ia")).toMatchObject({ quota: 100 }); expect(await rpc(koffi, "mon_offre")).toMatchObject({ perso: "gratuit", offre: { code: "equipe" }, equipes_max: 1 });
    const g = await rpc(koffi, "creer_equipe", "À moi"); await expect(rpc(koffi, "creer_equipe", "Encore")).rejects.toThrow("OFFRE_EQUIPES"); expect(await rpc(koffi, "droits_equipe", g)).toMatchObject({ offre: "Gratuit" });
    await rpc(koffi, "retirer_membre", e, koffi); await rpc(koffi, "retirer_membre", f, koffi); expect(await rpc(koffi, "etat_ia")).toMatchObject({ quota: 10 });
  });
  it("le quota de l'IA suit l'offre", async () => {
    await rpc(awa, "accorder_ia", true); await db.query("update public.plans set ia_mois = 1 where code = 'gratuit'"); await rpc(awa, "reserver_ia"); await expect(rpc(awa, "reserver_ia")).rejects.toThrow("QUOTA_IA");
    await abonner(awa, "premium"); await rpc(awa, "reserver_ia"); expect(await rpc(awa, "etat_ia")).toMatchObject({ quota: 100, reste: 98 });
  });
});

describe("demandes", () => {
  it("prévient l'administration, une seule demande à la fois, et la réponse arrive", async () => {
    await rpc(awa, "demander_offre", "premium", null, "Bonjour"); await rpc(awa, "demander_offre", "equipe", 4, "Plutôt celle-ci");
    expect(await req(chef, "select type, titre, donnees from public.notifications")).toEqual([{ type: "demande_offre", titre: "Awa", donnees: { offre: "Équipe" } }]);
    const { demandes } = await adm("admin_resume"); expect(demandes).toHaveLength(1); expect(demandes[0]).toMatchObject({ prenom: "Awa", email: "Awa@test", plan: "equipe", places: 4 });
    await adm("admin_donner_offre", awa, "equipe", dans(30), 4); expect(await rpc(awa, "mon_offre")).toMatchObject({ perso: "equipe", places: 4, fin: dans(30), demande: null });
    expect(await req(awa, "select type, donnees from public.notifications")).toEqual([{ type: "offre", donnees: { offre: "Équipe", date: dans(30) } }]);
    await rpc(awa, "demander_offre", "premium", null, ""); const [d] = (await adm("admin_resume")).demandes; await adm("admin_refuser_demande", d.id); await expect(adm("admin_refuser_demande", d.id)).rejects.toThrow("INTROUVABLE");
    expect(await rpc(awa, "mon_offre")).toMatchObject({ perso: "equipe", demande: null }); expect((await journal()).map((x: any) => x.action)).toEqual(["offre_donnee", "demande_refusee"]);
  });
  it("s'annule, et refuse une demande impossible", async () => {
    await rpc(awa, "demander_offre", "premium", null, ""); await rpc(awa, "annuler_demande_offre"); expect((await adm("admin_resume")).demandes).toEqual([]); expect(await req(chef, "select 1 from public.notifications")).toEqual([]);
    for (const p of [["gratuit", null], ["equipe", null], ["rien", null]]) await expect(rpc(awa, "demander_offre", ...p, "")).rejects.toThrow("INTROUVABLE");
    for (let i = 0; i < 9; i++) await rpc(awa, "demander_offre", "premium", null, ""); await expect(rpc(awa, "demander_offre", "premium", null, "")).rejects.toThrow("TROP_DE_REQUETES");
  });
});

const LECTURES: [string, unknown[]][] = [["admin_resume", []], ["admin_personnes", ["", 0]], ["admin_equipes", ["", 0]], ["admin_reglages", []], ["admin_signalements", []], ["admin_journal", [0]]];
describe("administration : qui entre", () => {
  const toutes = (): [string, unknown[]][] => [...LECTURES, ["admin_personne", [awa]], ["admin_donner_offre", [awa, "premium", null, null]], ["admin_refuser_demande", [awa]], ["admin_modifier_offre", ["premium", "X", 1, 1, 1, 1, 1, true, true]],
    ["admin_regler", [true, 1, ""]], ["admin_suspendre", [koffi, true, "x"]], ["admin_traiter_signalement", [awa, true]]];
  it("toutes les fonctions d'administration sont dans ce test", async () => {
    expect((await db.query("select proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'admin\\_%' order by 1")).rows.map((x: any) => x.proname)).toEqual(toutes().map(([n]) => n).sort());
  });
  it("refuse un compte ordinaire, même avec un code, et un administrateur sans code ou avec un vieux code", async () => {
    for (const [nom, p] of toutes()) {
      await expect(rpcJeton(awa, totp(), nom, ...p), nom).rejects.toThrow("ADMIN"); await expect(rpc(chef, nom, ...p), nom).rejects.toThrow("ADMIN");
      await expect(rpcJeton(chef, totp(13 * 3600), nom, ...p), nom).rejects.toThrow("ADMIN"); await expect(rpc(null, nom, ...p), nom).rejects.toThrow(/permission denied/);
    }
    // Le niveau seul ne suffit pas, ni le code sans le niveau.
    await expect(rpcJeton(chef, { aal: "aal2" }, "admin_resume")).rejects.toThrow("ADMIN"); await expect(rpcJeton(chef, { ...totp(), aal: "aal1" }, "admin_resume")).rejects.toThrow("ADMIN");
    expect(await journal()).toEqual([]);
    expect([await rpc(awa, "acces_admin"), await rpc(chef, "acces_admin"), await adm("acces_admin")]).toEqual(["non", "code", "oui"]);
  });
  it("les tables et les fonctions internes sont fermées, les offres sont publiques", async () => {
    for (const t of ["subscriptions", "offer_requests", "site_settings", "admins", "admin_logs", "reports"]) for (const q of [awa, chef]) await expect(req(q, `select 1 from public.${t}`, [], totp()), t).rejects.toThrow(/permission denied/);
    for (const sql of ["insert into public.admins (user_id) values (auth.uid())", "insert into public.subscriptions (user_id, plan) values (auth.uid(), 'premium')", "update public.plans set prix = 0", "update public.profiles set suspendu_le = null"]) await expect(req(awa, sql), sql).rejects.toThrow(/permission denied/);
    for (const f of ["fiche_admin", "offre_de", "offre_utile", "offre_espace"]) await expect(rpc(awa, f, koffi), f).rejects.toThrow(/permission denied/);
    await expect(rpc(awa, "tracer_admin", awa, "offre_donnee", "{}")).rejects.toThrow(/permission denied/);
    expect(await req(null, "select code, prix from public.plans order by rang")).toEqual([{ code: "gratuit", prix: 0 }, { code: "premium", prix: 1500 }, { code: "equipe", prix: 1000 }]);
  });
});

describe("administration : ce qu'elle voit et change", () => {
  it("des nombres, jamais un titre", async () => {
    await projet(awa); await req(awa, "insert into public.tasks (project_id, workspace_id, titre) select id, workspace_id, 'SECRET' from public.projects");
    await req(awa, "insert into public.goals (nom, icone, couleur, resultat, suivi) values ('SECRET', 'x', 'vert', 'SECRET', 'tache')"); const e = await rpc(awa, "creer_equipe", "Club"); await projet(awa, e);
    let vu = JSON.stringify(await adm("admin_personne", awa)); for (const [n, p] of LECTURES) vu += JSON.stringify(await adm(n, ...p)); expect(vu).not.toContain("SECRET"); expect(vu).toContain("Awa@test"); expect(vu).toContain("Club");
    expect((await adm("admin_personne", awa)).nombres).toEqual({ objectifs: 1, projets: 1, equipes: 1, places_prises: 1, ia: 0 }); expect(await adm("admin_personne", e)).toBeNull();
    const r = await adm("admin_resume"); expect(r).toMatchObject({ comptes: 3, nouveaux: 3, actifs30: 1, equipes: 1, projets: 2, plafond: 5000000 }); expect(r.ia).toHaveLength(6); expect(r.offres.map((o: any) => o.nombre)).toEqual([3, 0, 0]);
  });
  it("cherche par prénom ou e-mail, page par page, sans interpréter les caractères spéciaux", async () => {
    for (let i = 0; i < 31; i++) await personne(`p${i}`);
    expect(await adm("admin_personnes", "KOF", 0)).toMatchObject({ total: 1, liste: [{ prenom: "Koffi" }] }); expect((await adm("admin_personnes", "%", 0)).total).toBe(0);
    const un = await adm("admin_personnes", "", 0), deux = await adm("admin_personnes", "", 1); expect([un.total, un.liste.length, deux.liste.length]).toEqual([34, 30, 4]); expect(new Set([...un.liste, ...deux.liste].map((x: any) => x.id)).size).toBe(34);
  });
  it("change une offre et les réglages, avec une trace précise", async () => {
    const modifier = (prix: number) => adm("admin_modifier_offre", "premium", "Premium", prix, 100, 1, 3, 100, true, false);
    await modifier(2000); await modifier(2000); expect(await journal()).toEqual([{ action: "offre_modifiee", cible_id: null, details: { offre: "Premium", avant: { prix: 1500 }, apres: { prix: 2000 } } }]);
    await expect(adm("admin_modifier_offre", "premium", "Premium", 1, 500, 1, 3, 1, true, false)).rejects.toThrow(/check constraint/);
    await adm("admin_modifier_offre", "gratuit", "Gratuit", 500, 5, 1, 3, 10, false, false); expect((await db.query("select prix from public.plans where code = 'gratuit'")).rows).toEqual([{ prix: 0 }]);
    await adm("admin_regler", false, 2000000, " Paie au 00 "); expect(await adm("admin_reglages")).toMatchObject({ actif: false, plafond: 2000000, consignes: "Paie au 00" }); expect((await rpc(awa, "mon_offre")).consignes).toBe("Paie au 00");
    await expect(adm("admin_regler", true, 2000000000, "")).rejects.toThrow("PLAFOND"); await adm("admin_regler", true, 5000000, "");
  });
  it("refuse une date passée ou des places absentes, et retire une offre", async () => {
    await expect(adm("admin_donner_offre", awa, "premium", dans(-2), null)).rejects.toThrow("DATE_PASSEE"); await expect(adm("admin_donner_offre", awa, "equipe", null, null)).rejects.toThrow("PLACES");
    await adm("admin_donner_offre", awa, "premium", null, 9); expect(await rpc(awa, "mon_offre")).toMatchObject({ perso: "premium", fin: null, places: null }); await adm("admin_donner_offre", awa, "gratuit", null, null); expect((await rpc(awa, "mon_offre")).perso).toBe("gratuit");
  });
  it("lit un signalement et le marque comme traité", async () => {
    const { code } = await rpc(awa, "creer_invitation"); await rpc(koffi, "accepter_invitation", code); await rpc(koffi, "envoyer_message", "message", "Méchant"); await rpc(awa, "signaler_binome", "Il insulte");
    const [s] = await adm("admin_signalements"); expect(s).toMatchObject({ auteur: "Awa", vise: "Koffi", motif: "Il insulte", traite_le: null, messages: [{ vise: true, texte: "Méchant" }] });
    await adm("admin_traiter_signalement", s.id, true); expect((await adm("admin_resume")).signalements).toBe(0); await expect(adm("admin_traiter_signalement", s.id, true)).rejects.toThrow("INTROUVABLE"); expect(await journal()).toMatchObject([{ action: "signalement_traite", cible_id: koffi }]);
  });
});

describe("suspension", () => {
  it("bloque toute écriture, mais laisse lire, exporter et supprimer son compte", async () => {
    await abonner(awa, "premium"); const e = await rpc(awa, "creer_equipe", "Club"), p = await projet(awa); await inviter(awa, e, koffi); await rpc(awa, "changer_role", e, koffi, "proprietaire");
    await adm("admin_suspendre", awa, true, "Insultes"); await expect(adm("admin_suspendre", awa, true, "x")).rejects.toThrow("INTROUVABLE");
    await expect(projet(awa)).rejects.toThrow("SUSPENDU"); await expect(req(awa, "update public.projects set nom = 'x' where id = $1", [p])).rejects.toThrow("SUSPENDU");
    for (const [n, a] of [["renommer_equipe", [e, "x"]], ["supprimer_equipe", [e]], ["demander_offre", ["premium", null, ""]], ["accorder_ia", [true]], ["creer_invitation", []]] as [string, unknown[]][]) await expect(rpc(awa, n, ...a), n).rejects.toThrow("SUSPENDU");
    expect(await req(awa, "select suspendu_motif from public.profiles")).toEqual([{ suspendu_motif: "Insultes" }]); await rpc(awa, "limiter", "export", 10); expect(JSON.stringify(await rpc(awa, "exporter_donnees"))).toContain("SECRET"); await rpc(awa, "journaliser", "donnees_exportees");
    await rpc(koffi, "renommer_equipe", e, "Les autres continuent"); await rpc(awa, "supprimer_compte"); expect((await db.query("select 1 from auth.users where id = $1", [awa])).rows).toEqual([]);
    expect((await journal()).map((x: any) => [x.action, x.cible_id])).toEqual([["compte_suspendu", null]]);
  });
  it("se rétablit, et ne touche pas un administrateur", async () => {
    await adm("admin_suspendre", awa, true, "x"); await adm("admin_suspendre", awa, false, ""); await projet(awa); await expect(adm("admin_suspendre", chef, true, "x")).rejects.toThrow("ADMIN_PROTEGE");
  });
  it("chaque table est protégée, y compris les prochaines", async () => {
    const { rows } = await db.query("select tablename from pg_tables where schemaname = 'public' and tablename not in (select c.relname from pg_trigger t join pg_class c on c.oid = t.tgrelid where t.tgname = 'suspension') order by 1");
    expect(rows.map((x: any) => x.tablename)).toEqual(["audit_logs", "rate_limits"]);
  });
});

describe("textes et formulaires", () => {
  const o = (plus: Partial<Offre> = {}): Offre => ({ code: "equipe", rang: 2, nom: "Équipe", prix: 1000, par_membre: true, projets_max: 100, equipes_max: 5, membres_max: 50, ia_mois: 100, stats_longues: true, suivi_equipe: true, ...plus });
  it("dit le prix, le total et la fin", () => {
    expect(direPrix(o())).toBe("1\u00a0000\u00a0FCFA par personne et par mois"); expect(direPrix(o({ prix: 0 }))).toBe("0\u00a0FCFA"); expect(total(o(), 4)).toBe(4000); expect(total(o({ par_membre: false }), 4)).toBe(1000);
    expect(avantages(o({ projets_max: 1, ia_mois: 0, equipes_max: 0, suivi_equipe: false, stats_longues: false }))).toEqual(["1 projet actif par espace", "Rejoindre des équipes", "Conseils du site, sans IA", "Statistiques sur 8 semaines"]);
    expect(direFin(null, "2027-01-01")).toBeNull(); expect(direFin("2027-01-08", "2027-01-01")).toEqual({ reste: 7, bientot: true }); expect(direFin("2027-02-08", "2027-01-01")).toMatchObject({ bientot: false });
    const avis = (type: any, donnees: any) => direAvis({ type, titre: "Awa", acteur: null, equipe: null, workspace_id: null, project_id: null, task_id: null, event_id: null, donnees });
    expect(avis("demande_offre", { offre: "Premium" })).toEqual({ titre: "Awa demande une offre", texte: "Premium", url: "/administration" }); expect(avis("offre", { offre: "Premium", date: "2027-02-01" }).texte).toBe("Jusqu'au 1er février 2027 compris."); expect(avis("offre", { offre: "Gratuit" }).texte).toBe("");
  });
  it("vérifie chaque formulaire", () => {
    expect(schemaDemandeOffre.parse({ plan: "premium" })).toEqual({ plan: "premium", places: null, message: "" }); expect(schemaDemandeOffre.safeParse({ plan: "gratuit" }).success).toBe(false); expect(schemaDemandeOffre.safeParse({ plan: "equipe", places: "1" }).success).toBe(false);
    expect(schemaDonner.parse({ plan: "gratuit", places: "", fin: "" })).toEqual({ plan: "gratuit", places: null, fin: null }); expect(schemaDonner.safeParse({ plan: "premium", fin: "2027-02-31" }).success).toBe(false);
    const f = { nom: "X", prix: "10", projets: "5", equipes: "1", membres: "3", ia: "10" }; expect(schemaOffre.parse({ ...f, stats: "oui" })).toMatchObject({ stats: true, suivi: false }); expect(schemaOffre.safeParse({ ...f, prix: "-1" }).success).toBe(false); expect(schemaOffre.safeParse({ ...f, projets: "1.5" }).success).toBe(false); expect(schemaOffre.safeParse({ ...f, prix: "" }).success).toBe(false); expect(schemaReglages.safeParse({ plafond: "", consignes: "" }).success).toBe(false);
    expect(schemaReglages.parse({ plafond: "2.5", consignes: "" })).toEqual({ actif: false, plafond: 2.5, consignes: "" }); expect(schemaReglages.safeParse({ plafond: "abc", consignes: "" }).success).toBe(false);
  });
  it("calcule le même code qu'un téléphone (exemples de la norme)", () => {
    const cle = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; expect([59, 1111111109, 2000000000].map((s) => codeTotp(cle, s * 1000))).toEqual(["287082", "081804", "279037"]);
  });
});
