import { beforeEach, describe, expect, it, vi } from "vitest";
import * as webpush from "web-push";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";
import { MESSAGES, motDuSensei } from "@/domain/motivation/messages";
import { composerRappel } from "@/domain/motivation/rappel";
import { calculerBilan, semaineDuBilan } from "@/domain/progression/bilan";

vi.mock("server-only", () => ({}));
let db: any, awa: string, koffi: string;
const APPAREIL = ["https://fcm.googleapis.com/fcm/send/abc", "B".repeat(87), "a".repeat(22)];
const rpc = (id: string | null, nom: string, ...p: unknown[]) => enTantQue(db, id, async (t: any) => (await t.query(`select public.${nom}(${p.map((_, i) => `$${i + 1}`)}) r`, p)).rows[0].r);
const personne = async (n: string, fuseau = "Africa/Abidjan") => (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${n}@test`, JSON.stringify({ prenom: n, fuseau })])).rows[0].id;
const creer = (id: string, nom: string, dates: string[], statut = "actif") => rpc(id, "creer_objectif", JSON.stringify({
  nom, statut, icone: "🎯", couleur: "indigo", resultat: "R", raison: "Privée", suivi: "tache", date_cible: null, horaire: [{ jour: 1, minutes: 30 }],
  etapes: [{ titre: "E", critere: "C", taches: [] }], missions: dates.map((date, i) => ({ etape: 0, date, position: i + 1, titre: `M${i + 1}`, minutes: 30 })),
}));
const dus = async (quand: string) => (await db.query("select prenom, jour::text, goals, missions from public.rappels_dus($1)", [quand])).rows;
beforeEach(async () => { db = await ouvrirBase(); [awa, koffi] = [await personne("Awa"), await personne("Koffi", "Asia/Tokyo")]; });

describe("quand un rappel part", () => {
  it("à l'heure choisie, dans le fuseau de la personne, un jour où une mission est prévue", async () => {
    const g = await creer(koffi, "Anglais", ["2027-01-04", "2027-01-06"]);
    await rpc(koffi, "definir_rappel", g, "18:00");
    expect(await dus("2027-01-04T09:00:00Z")).toEqual([]); // aucun appareil
    await rpc(koffi, "enregistrer_appareil", ...APPAREIL);
    expect(await dus("2027-01-04T08:59:00Z")).toEqual([]);
    expect((await dus("2027-01-04T09:02:00Z"))[0]).toMatchObject({ prenom: "Koffi", jour: "2027-01-04", missions: [{ objectif: "Anglais", titre: "M1", minutes: 30 }] });
    expect(await dus("2027-01-04T10:30:00Z")).toEqual([]); // trop tard
    expect(await dus("2027-01-05T09:02:00Z")).toEqual([]); // repos
  });
  it("jamais en pause ni quand la mission est faite", async () => {
    const g = await creer(awa, "Sport", ["2027-01-04"]);
    await rpc(awa, "definir_rappel", g, "18:00"); await rpc(awa, "enregistrer_appareil", ...APPAREIL);
    expect(await dus("2027-01-04T18:00:00Z")).toHaveLength(1);
    await db.query("update public.goals set statut = 'pause'"); expect(await dus("2027-01-04T18:00:00Z")).toEqual([]);
    await db.query("update public.goals set statut = 'actif'"); await db.query("update public.missions set statut = 'faite', faite_date = date"); expect(await dus("2027-01-04T18:00:00Z")).toEqual([]);
  });
  it("groupe les heures proches, sans doublon, et s'arrête à 3 par jour", async () => {
    await rpc(awa, "enregistrer_appareil", ...APPAREIL);
    const [a, b, c] = [await creer(awa, "Aaa", ["2027-01-04"]), await creer(awa, "Bbb", ["2027-01-04"]), await creer(awa, "Ccc", ["2027-01-04"])];
    for (const [g, h] of [[a, "18:00"], [b, "18:20"], [c, "20:00"]]) await rpc(awa, "definir_rappel", g, h);
    const r = await dus("2027-01-04T18:01:00Z"); expect(r[0].goals).toEqual([a, b]);
    await db.query("insert into public.reminder_sends values ($1, '2027-01-04', 1, $2)", [awa, r[0].goals]);
    expect(await dus("2027-01-04T18:21:00Z")).toEqual([]); expect((await dus("2027-01-04T20:01:00Z"))[0].goals).toEqual([c]);
    await db.query("insert into public.reminder_sends values ($1, '2027-01-04', 2, '{}'), ($1, '2027-01-04', 3, '{}')", [awa]);
    expect(await dus("2027-01-04T20:01:00Z")).toEqual([]);
  });
});

describe("laissez-passer et accès", () => {
  it("donne les rappels une seule fois, puis plus rien", async () => {
    const jour = new Date().toISOString().slice(0, 10), heure = new Date(Date.now() - 60_000).toISOString().slice(11, 16);
    const g = await creer(awa, "Sport", [jour]);
    await rpc(awa, "definir_rappel", g, heure); await rpc(awa, "enregistrer_appareil", ...APPAREIL);
    expect(await rpc(null, "prendre_rappels", "faux")).toBeNull();
    await db.query("insert into public.reminder_tokens (jeton) values ('un'), ('deux')");
    const r = await rpc(null, "prendre_rappels", "un");
    expect(r[0].appareils[0].endpoint).toBe(APPAREIL[0]); expect(JSON.stringify(r)).not.toContain("Privée");
    expect(await rpc(null, "prendre_rappels", "un")).toBeNull(); expect(await rpc(null, "prendre_rappels", "deux")).toEqual([]);
    await rpc(null, "oublier_appareils", "faux", JSON.stringify([APPAREIL[0]])); expect((await db.query("select 1 from public.push_subscriptions")).rows).toHaveLength(1);
    await rpc(null, "oublier_appareils", "un", JSON.stringify([APPAREIL[0]])); expect((await db.query("select 1 from public.push_subscriptions")).rows).toHaveLength(0);
  });
  it("refuse une adresse d'envoi inconnue, l'objectif d'un autre et les visiteurs", async () => {
    for (const u of ["https://pirate.test/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.pirate.test/x", "https://127.0.0.1/x"]) await expect(rpc(awa, "enregistrer_appareil", u, APPAREIL[1], APPAREIL[2])).rejects.toThrow(/check constraint/);
    const g = await creer(awa, "Sport", ["2027-01-04"]);
    await expect(rpc(koffi, "definir_rappel", g, "18:00")).rejects.toThrow(/INTROUVABLE/);
    await rpc(awa, "definir_rappel", g, "18:00"); await rpc(awa, "definir_rappel", g, null); expect((await db.query("select 1 from public.goal_reminders")).rows).toEqual([]);
    for (const f of ["rappels_dus"]) await expect(rpc(awa, f, new Date())).rejects.toThrow(/permission denied/);
    for (const t of ["reminder_tokens", "push_subscriptions", "reminder_sends", "weekly_reviews"]) await expect(enTantQue(db, null, (x: any) => x.query(`select * from public.${t}`))).rejects.toThrow(/permission denied/);
  });
  it("un appareil passe à la dernière personne connectée, et la reprise n'est créée qu'une fois", async () => {
    await rpc(awa, "enregistrer_appareil", ...APPAREIL); await rpc(koffi, "enregistrer_appareil", ...APPAREIL);
    expect((await db.query("select user_id from public.push_subscriptions")).rows).toEqual([{ user_id: koffi }]);
    const g = await creer(awa, "Sport", ["2027-01-04"]);
    expect(await rpc(awa, "creer_reprise", g, "2027-01-10", "Reprise", 12)).toBe(await rpc(awa, "creer_reprise", g, "2027-01-10", "Reprise", 12));
    await expect(rpc(koffi, "creer_reprise", g, "2027-01-10", "Reprise", 12)).rejects.toThrow();
  });
});

describe("messages et bilan", () => {
  it("compte au moins 40 phrases, toutes différentes", () => {
    const l = Object.values(MESSAGES).flat(); expect(l.length).toBeGreaterThanOrEqual(40); expect(new Set(l).size).toBe(l.length);
    expect(motDuSensei("a_faire", 4, "Mes enfants")).toContain("Mes enfants"); expect(motDuSensei("fini", 4, "Mes enfants")).not.toContain("Mes enfants");
  });
  it("compose un rappel court, sans double point", () => {
    expect(composerRappel("2027-01-04", [{ objectif: "Sport", titre: "Courir ?", minutes: 30 }]).texte).toMatch(/^Courir \? \S/);
    const n = composerRappel("2027-01-04", [{ objectif: "Sport", titre: "x", minutes: 30 }, { objectif: "y".repeat(120), titre: "x", minutes: 45 }]);
    expect(n.titre).toBe("1\u00a0h\u00a015 pour avancer"); expect(n.texte.length).toBeLessThan(200);
  });
  it("prend la bonne semaine et compare avec la précédente", () => {
    expect(semaineDuBilan("2027-01-10")).toBe("2027-01-04"); expect(semaineDuBilan("2027-01-11")).toBe("2027-01-04");
    const s = (date: string, minutes: number, goal_id = "a") => ({ date, minutes, goal_id });
    expect(calculerBilan([s("2027-01-03", 20), s("2027-01-04", 30), s("2027-01-04", 10, "b"), s("2027-01-10", 30), s("2027-01-11", 99)], "2027-01-04"))
      .toEqual({ minutes: 70, avant: 20, missions: 3, jours: 2, parObjectif: [{ id: "a", minutes: 60, missions: 2 }, { id: "b", minutes: 10, missions: 1 }] });
  });
});

describe("envoi", () => {
  it("chiffre, signe avec la bonne clé, et reconnaît un appareil perdu", async () => {
    const cles = webpush.generateVAPIDKeys(), appareil = { endpoint: APPAREIL[0], p256dh: webpush.generateVAPIDKeys().publicKey, auth: Buffer.alloc(16, 1).toString("base64url") };
    const { clePublique, envoyer } = await import("@/server/push"), n = { titre: "SECRET-TITRE", texte: "t", url: "/" };
    vi.stubEnv("VAPID_PRIVATE_KEY", ""); expect(clePublique()).toBeNull(); expect(await envoyer(appareil, n)).toBe("echec");
    vi.stubEnv("VAPID_PRIVATE_KEY", cles.privateKey); expect(clePublique()).toBe(cles.publicKey);
    const { etatCle } = await import("@/server/push");
    for (const v of [`VAPID_PRIVATE_KEY=${cles.privateKey}`, ` "${cles.privateKey}"\n`]) { vi.stubEnv("VAPID_PRIVATE_KEY", v); expect(clePublique()).toBe(cles.publicKey); }
    vi.stubEnv("VAPID_PRIVATE_KEY", "n'importe quoi"); expect(clePublique()).toBeNull(); expect(etatCle()).toBe("clé invalide");
    vi.stubEnv("VAPID_PRIVATE_KEY", ""); expect(etatCle()).toBe("clé absente");
    vi.stubEnv("VAPID_PRIVATE_KEY", ` "${cles.privateKey}"\n`);
    const f = vi.fn(async (_u: string, _o: any) => new Response(null, { status: 201 })); vi.stubGlobal("fetch", f);
    expect(await envoyer(appareil, n)).toBe("ok");
    const o = f.mock.calls[0][1]; expect(o.headers.Authorization).toContain(cles.publicKey); expect(Buffer.from(o.body).toString("latin1")).not.toContain("SECRET");
    f.mockResolvedValueOnce(new Response(null, { status: 410 })); expect(await envoyer(appareil, n)).toBe("perdu");
    f.mockClear(); expect(await envoyer({ ...appareil, endpoint: "https://pirate.test/" }, n)).toBe("echec"); expect(f).not.toHaveBeenCalled();
    vi.unstubAllGlobals(); vi.unstubAllEnvs();
  });
});
