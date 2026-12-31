import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";
import { defiPossible, lireDefi, resteDefi, tropAbsent } from "@/domain/motivation/defi";
import { calculerEvolution } from "@/domain/progression/evolution";

describe("règles de l'écran", () => {
  it("10 secondes pour revenir, pas une de plus", () => { expect(tropAbsent(0, 10_000)).toBe(false); expect(tropAbsent(0, 10_001)).toBe(true); });
  it("temps restant, durées acceptées et sauvegarde abîmée", () => {
    expect([resteDefi({ depart: 0, minutes: 5 }, 0), resteDefi({ depart: 0, minutes: 5 }, 299_001), resteDefi({ depart: 0, minutes: 5 }, 9e9)]).toEqual([300, 1, 0]);
    expect([4, 5, 120, 121].map(defiPossible)).toEqual([false, true, true, false]);
    for (const x of [null, "", "{", "{}", '{"id":"a","mission":"b","minutes":"5","depart":1,"vu":1}']) expect(lireDefi(x)).toBeNull();
    const d = { id: "a", mission: "b", minutes: 5, depart: 1, vu: 1 }; expect(lireDefi(JSON.stringify(d))).toEqual(d);
  });
  it("les points doublent seulement pour une mission terminée", () => {
    const m = (id: string, fait: boolean) => ({ id, date: "2027-01-04", faite_date: fait ? "2027-01-04" : null, minutes: 30, statut: fait ? "faite" as const : "a_faire" as const });
    const e = calculerEvolution({ missions: [m("a", true), m("b", false), m("c", true)], seances: [], manques: [], pauses: [], jour: "2027-01-04", defis: [{ mission_id: "a", minutes: 30 }, { mission_id: "b", minutes: 30 }] });
    expect(e).toMatchObject({ xp: 90, extreme: 30, fait: 60 });
  });
});

describe("la base décide du bonus", () => {
  let db: any, awa: string, koffi: string, but: string, l: string[];
  const req = (id: string | null, sql: string, p: unknown[] = []): Promise<any[]> => enTantQue(db, id, async (t: any) => (await t.query(sql, p)).rows);
  const rpc = async (id: string | null, nom: string, ...p: unknown[]) => (await req(id, `select public.${nom}(${p.map((_, i) => `$${i + 1}`)}) r`, p))[0].r;
  const personne = async (n: string) => (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${n}@test`, JSON.stringify({ prenom: n })])).rows[0].id;
  const reculer = (id: string, s: number) => db.query("update public.challenges set debut = now() - make_interval(secs => $2) where id = $1", [id, s]);
  const etat = async (id: string) => (await db.query("select etat from public.challenges where id = $1", [id])).rows[0].etat;
  const gagner = async (m: string) => { const d = await rpc(awa, "commencer_defi", m); await reculer(d, 1800); return rpc(awa, "gagner_defi", d); };
  beforeAll(async () => { db = await ouvrirBase(); });
  beforeEach(async () => {
    await db.query("delete from auth.users"); [awa, koffi] = [await personne("Awa"), await personne("Koffi")];
    but = await rpc(awa, "creer_objectif", JSON.stringify({ nom: "But", icone: "🎯", couleur: "indigo", resultat: "R", raison: "Ma raison", suivi: "tache", date_cible: null, horaire: [{ jour: 1, minutes: 30 }],
      etapes: [{ titre: "E", critere: "C", taches: ["t"] }], missions: [1, 2, 3, 4].map((position) => ({ etape: 0, date: "2027-01-04", position, titre: `M${position}`, minutes: 30 })) }));
    l = (await db.query("select id from public.missions where goal_id = $1 order by position", [but])).rows.map((x: any) => x.id);
  });
  it("refuse tant que le temps n'est pas passé, puis donne le bonus une seule fois", async () => {
    const d = await rpc(awa, "commencer_defi", l[0]);
    await expect(rpc(awa, "gagner_defi", d)).rejects.toThrow("DEFI_TROP_TOT"); await reculer(d, 1790); await expect(rpc(awa, "gagner_defi", d)).rejects.toThrow("DEFI_TROP_TOT");
    await reculer(d, 1800); expect(await rpc(awa, "gagner_defi", d)).toBe(30); expect(await rpc(awa, "gagner_defi", d)).toBe(30);
    await expect(rpc(awa, "commencer_defi", l[0])).rejects.toThrow("DEFI_DEJA_GAGNE"); expect(await rpc(awa, "defis_restants")).toBe(1);
  });
  it("changer la durée pendant le défi ne change ni le temps à tenir, ni le bonus", async () => {
    const d = await rpc(awa, "commencer_defi", l[0]); await req(awa, "update public.missions set minutes = 5 where id = $1", [l[0]]); await reculer(d, 400);
    await expect(rpc(awa, "gagner_defi", d)).rejects.toThrow("DEFI_TROP_TOT"); await req(awa, "update public.missions set minutes = 600 where id = $1", [l[0]]); await reculer(d, 1800);
    expect(await rpc(awa, "gagner_defi", d)).toBe(30);
  });
  it("deux bonus par jour ; un défi raté ne compte pas ; demain, tout repart", async () => {
    await rpc(awa, "abandonner_defi", await rpc(awa, "commencer_defi", l[0])); await gagner(l[0]); await gagner(l[1]);
    await expect(rpc(awa, "commencer_defi", l[2])).rejects.toThrow("DEFI_LIMITE");
    await db.query("update public.challenges set fini_le = now() - interval '1 day' where etat = 'gagne'"); expect(await rpc(awa, "defis_restants")).toBe(2); expect(await gagner(l[2])).toBe(30);
  });
  it("un défi abandonné, ou remplacé par un autre, ne peut plus être gagné", async () => {
    const a = await rpc(awa, "commencer_defi", l[0]), b = await rpc(awa, "commencer_defi", l[1]); expect([await etat(a), await etat(b)]).toEqual(["perdu", "en_cours"]);
    await reculer(a, 9999); await expect(rpc(awa, "gagner_defi", a)).rejects.toThrow("DEFI_PERDU"); await reculer(b, 9999); await rpc(awa, "gagner_defi", b); await rpc(awa, "abandonner_defi", b); expect(await etat(b)).toBe("gagne");
  });
  it("durées hors limites, mission déjà faite, compte suspendu", async () => {
    await req(awa, "update public.missions set minutes = 4 where id = $1", [l[0]]); await req(awa, "update public.missions set minutes = 121 where id = $1", [l[1]]);
    for (const m of l.slice(0, 2)) await expect(rpc(awa, "commencer_defi", m)).rejects.toThrow("DEFI_DUREE");
    await rpc(awa, "terminer_mission", l[2], "2027-01-04", 30, null, null, ""); await expect(rpc(awa, "commencer_defi", l[2])).rejects.toThrow("INTROUVABLE");
    await db.query("update public.profiles set suspendu_le = now() where id = $1", [awa]); await expect(rpc(awa, "commencer_defi", l[3])).rejects.toThrow("SUSPENDU");
  });
  it("personne ne s'écrit un bonus, ni ne touche au défi d'un autre", async () => {
    const d = await rpc(awa, "commencer_defi", l[0]); await reculer(d, 1800);
    for (const f of ["gagner_defi", "commencer_defi"]) await expect(rpc(koffi, f, f === "gagner_defi" ? d : l[1])).rejects.toThrow("INTROUVABLE");
    await rpc(koffi, "abandonner_defi", d); expect(await etat(d)).toBe("en_cours"); expect(await req(koffi, "select 1 from public.challenges")).toEqual([]); expect(await req(awa, "select 1 from public.challenges")).toHaveLength(1);
    await expect(req(awa, "insert into public.challenges (mission_id, goal_id, minutes, etat, fini_le) values ($1, $2, 120, 'gagne', now())", [l[1], but])).rejects.toThrow(/permission denied/);
    await expect(req(awa, "update public.challenges set etat = 'gagne'")).rejects.toThrow(/permission denied/); await expect(req(awa, "delete from public.challenges")).rejects.toThrow(/permission denied/);
    for (const f of ["commencer_defi", "gagner_defi", "abandonner_defi"]) await expect(rpc(null, f, d)).rejects.toThrow(/permission denied/);
    await expect(rpc(awa, "exporter_offres")).rejects.toThrow(/permission denied/);
  });
});
