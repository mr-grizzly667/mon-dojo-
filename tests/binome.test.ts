import { beforeEach, describe, expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";
import { defiSemaine, etatDuJour, serieCommune } from "@/domain/progression/binome";
import type { EtatJour } from "@/domain/progression/evolution";

let db: any, awa: string, koffi: string, ina: string;
const rpc = (id: string | null, nom: string, ...p: unknown[]) => enTantQue(db, id, async (t: any) => (await t.query(`select public.${nom}(${p.map((_, i) => `$${i + 1}`)}) r`, p)).rows[0].r);
const personne = async (n: string) => (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${n}@test`, JSON.stringify({ prenom: n })])).rows[0].id;
const creer = (id: string, nom: string) => rpc(id, "creer_objectif", JSON.stringify({
  nom, icone: "🎯", couleur: "indigo", resultat: "RESULTAT-PRIVE", raison: "RAISON-PRIVEE", suivi: "tache", date_cible: null, horaire: [{ jour: 1, minutes: 30 }],
  etapes: [{ titre: "E1", critere: "C1", taches: ["t"] }], missions: [{ etape: 0, date: "2027-01-04", position: 1, titre: "TITRE-MISSION", minutes: 30 }],
}));
const unir = async () => { const { code } = await rpc(awa, "creer_invitation"); return rpc(koffi, "accepter_invitation", code); };
beforeEach(async () => { db = await ouvrirBase(); [awa, koffi, ina] = [await personne("Awa"), await personne("Koffi"), await personne("Ina")]; });

describe("invitations", () => {
  it("unit deux personnes, une seule fois par code, avec ou sans tiret", async () => {
    const { code } = await rpc(awa, "creer_invitation");
    expect(code).toMatch(/^[0-9A-F]{10}$/);
    expect(await rpc(koffi, "apercu_invitation", code)).toBe("Awa");
    expect(await rpc(awa, "accepter_invitation", code)).toEqual({ erreur: "SOI" });
    expect(await rpc(koffi, "accepter_invitation", ` ${code.slice(0, 5).toLowerCase()}-${code.slice(5)}`)).toEqual({});
    expect(await rpc(ina, "accepter_invitation", code)).toEqual({ erreur: "CODE" });
    expect((await rpc(awa, "vue_binome")).prenom).toBe("Koffi");
    expect(await rpc(awa, "creer_invitation")).toEqual({ erreur: "DEJA_MOI" });
  });
  it("refuse un code expiré, et limite les essais", async () => {
    const { code } = await rpc(awa, "creer_invitation");
    await db.query("update public.pair_invites set expire_le = now() - interval '1 minute'");
    expect(await rpc(koffi, "accepter_invitation", code)).toEqual({ erreur: "CODE" });
    for (let i = 0; i < 29; i++) await rpc(koffi, "accepter_invitation", "0000000000");
    await expect(rpc(koffi, "accepter_invitation", "0000000000")).rejects.toThrow(/TROP_DE_REQUETES/);
  });
  it("refuse une personne qui a déjà un binôme", async () => {
    await unir();
    const { code } = await rpc(ina, "creer_invitation");
    expect(await rpc(awa, "accepter_invitation", code)).toEqual({ erreur: "DEJA_MOI" });
  });
});

describe("partage", () => {
  it("ne montre rien au départ, puis seulement l'objectif choisi, sans raison, notes ni titres de missions", async () => {
    const g = await creer(awa, "Objectif visible"); await creer(awa, "OBJECTIF-CACHE");
    await unir();
    expect((await rpc(koffi, "vue_binome")).objectifs).toEqual([]);
    await rpc(awa, "partager_objectif", g, true, false);
    const vue = await rpc(koffi, "vue_binome");
    expect(vue.objectifs.map((o: any) => o.nom)).toEqual(["Objectif visible"]);
    expect(JSON.stringify(vue)).not.toMatch(/PRIVE|CACHE|TITRE-MISSION|C1/);
    expect(await rpc(ina, "vue_binome")).toBeNull();
    expect(await enTantQue(db, koffi, async (t: any) => (await t.query("select * from public.goals")).rows)).toEqual([]);
  });
  it("ne donne le programme à copier qu'avec l'accord, et seulement au binôme", async () => {
    const g = await creer(awa, "Programme"); await unir();
    await rpc(awa, "partager_objectif", g, true, false);
    expect(await rpc(koffi, "programme_partage", g)).toBeNull();
    await rpc(awa, "partager_objectif", g, true, true);
    const p = await rpc(koffi, "programme_partage", g);
    expect(p.missions[0].titre).toBe("TITRE-MISSION"); expect(JSON.stringify(p)).not.toContain("RAISON");
    expect(await rpc(ina, "programme_partage", g)).toBeNull();
    await expect(rpc(koffi, "partager_objectif", g, true, true)).rejects.toThrow(/INTROUVABLE/);
  });
});

describe("messages et départ", () => {
  it("compte les messages non lus et refuse hors binôme", async () => {
    await expect(rpc(awa, "envoyer_message", "message", "Allô")).rejects.toThrow(/INTROUVABLE/);
    await unir(); await rpc(awa, "envoyer_message", "message", " Salut ! ");
    expect(await rpc(koffi, "messages_non_lus")).toEqual({ prenom: "Awa", nombre: 1, dernier: "Salut !" });
    expect(await rpc(awa, "messages_non_lus")).toBeNull();
    await rpc(koffi, "marquer_lu"); expect(await rpc(koffi, "messages_non_lus")).toBeNull();
    await expect(rpc(awa, "envoyer_message", "message", "x".repeat(201))).rejects.toThrow();
  });
  it("efface messages et partages au départ ; le blocage empêche de revenir, et le signalement garde une trace", async () => {
    const g = await creer(awa, "Objectif"); await unir();
    await rpc(awa, "partager_objectif", g, true, true); await rpc(koffi, "envoyer_message", "message", "Méchant");
    await rpc(awa, "signaler_binome", "Il m'insulte"); await rpc(awa, "quitter_binome", true);
    for (const t of ["pairs", "pair_members", "pair_messages", "goal_shares"]) expect((await db.query(`select 1 from public.${t}`)).rows).toEqual([]);
    expect((await db.query("select messages from public.reports")).rows[0].messages[0].texte).toBe("Méchant");
    const { code } = await rpc(koffi, "creer_invitation");
    expect(await rpc(awa, "apercu_invitation", code)).toBeNull(); expect(await rpc(awa, "accepter_invitation", code)).toEqual({ erreur: "CODE" });
  });
  it("dissout le binôme quand un compte est supprimé", async () => {
    await unir(); await db.query("delete from auth.users where id = $1", [koffi]);
    expect((await db.query("select 1 from public.pairs")).rows).toEqual([]); expect(await rpc(awa, "vue_binome")).toBeNull();
  });
  it("ferme toutes les tables et fonctions aux visiteurs", async () => {
    for (const t of ["pairs", "pair_members", "pair_invites", "goal_shares", "pair_messages", "reports"]) await expect(enTantQue(db, koffi, (x: any) => x.query(`select * from public.${t}`))).rejects.toThrow(/permission denied/);
    for (const f of ["vue_binome", "creer_invitation", "messages_non_lus"]) await expect(rpc(null, f)).rejects.toThrow(/permission denied/);
  });
});

describe("calculs à deux", () => {
  const p = (e: Record<string, EtatJour>) => [{ etat: (d: string) => e[d] ?? ("repos" as EtatJour) }];
  it("la série commune saute les repos, attend aujourd'hui et s'arrête à un jour manqué", () => {
    const a = p({ "2027-01-01": "fait", "2027-01-02": "manque", "2027-01-03": "fait", "2027-01-05": "fait", "2027-01-06": "fait" });
    const b = p({ "2027-01-03": "fait", "2027-01-05": "joker", "2027-01-06": "prevu" });
    expect(serieCommune(a, b, "2027-01-01", "2027-01-06")).toBe(2);
    expect(serieCommune(a, [], "2027-01-01", "2027-01-06")).toBe(0);
    expect(etatDuJour([...p({ x: "manque" }), ...p({ x: "fait" })], "x")).toBe("fait");
  });
  it("le défi additionne les deux efforts de la semaine, pauses exclues", () => {
    const o = (minutes: number, seances: [string, number][], statut = "actif") => ({ statut, horaire: [{ minutes }, { minutes }], seances: seances.map(([date, m]) => ({ date, minutes: m })) });
    expect(defiSemaine([o(50, [["2027-01-04", 30], ["2027-01-03", 99]])], [o(50, [["2027-01-05", 60]]), o(500, [], "pause")], "2027-01-06"))
      .toEqual({ cible: 160, moi: 30, lui: 60, reste: 70, reussi: false });
  });
});
