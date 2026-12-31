import { gunzipSync, gzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { enTantQue, ouvrirBase } from "../dev/base-locale.mjs";
import { copier, perimees, restaurer, verifier } from "../dev/sauvegarde.mjs";

it("copie toute la base, puis la remet à l'identique dans une base neuve", async () => {
  const db = await ouvrirBase();
  const { rows: [{ id }] } = await db.query("insert into auth.users (email, raw_user_meta_data) values ('awa@exemple.test', '{\"prenom\":\"Awa « é » 🎯\"}') returning id");
  await db.query("update plans set prix = 4321 where code = 'premium'");
  await db.query("insert into goals (user_id, nom, icone, couleur, resultat, suivi) values ($1, 'Lire \"12\" livres', '🎯', 'indigo', 'Fini', 'tache')", [id]);
  await db.query("insert into audit_logs (auteur_id, action) values ($1, 'donnees_exportees')", [id]);
  const copie = JSON.parse(gunzipSync(gzipSync(JSON.stringify(await copier(db)))).toString());
  await verifier(copie);

  // Une copie abîmée est refusée, et la base neuve reste vide : la vraie restauration passe ensuite.
  const neuve = await ouvrirBase(), abimee = (t: string, x: object) => ({ ...copie, contenu: { ...copie.contenu, [t]: x } });
  await expect(restaurer(neuve, abimee("public.inconnue", { n: 1, l: "[{}]" }))).rejects.toThrow("Il manque des tables");
  await expect(restaurer(neuve, abimee("public.goals", { n: 2, l: copie.contenu["public.goals"].l }))).rejects.toThrow("1 lignes remises sur 2");
  await restaurer(neuve, copie);
  expect(await enTantQue(neuve, id, async (tx: typeof db) => (await tx.query("select nom from goals")).rows)).toEqual([{ nom: 'Lire "12" livres' }]);
  expect((await neuve.query("select prix from plans where code = 'premium'")).rows).toEqual([{ prix: 4321 }]);
  await neuve.query("insert into audit_logs (auteur_id, action) values ($1, 'donnees_exportees')", [id]); // la numérotation continue
  // Une base qui a déjà des comptes n'est jamais touchée.
  await expect(restaurer(neuve, copie)).rejects.toThrow("contient déjà des comptes");
  expect((await neuve.query("select 1 from goals")).rows).toHaveLength(1);
}, 90_000);

it("n'efface que ses propres copies de plus de 30 jours", () => {
  expect(perimees(["mon-dojo-2026-01-01-120000.json.gz", "mon-dojo-2026-03-01-120000.json.gz", "photo.jpg", "mon-dojo-2025-01-01-120000.json.gz.bak"], Date.parse("2026-03-02"))).toEqual(["mon-dojo-2026-01-01-120000.json.gz"]);
});
