// Copie toute la base dans un seul fichier, puis la relit dans une base d'essai pour prouver qu'elle marche.
//   npm run sauvegarde                       copie la vraie base (lecture seule)
//   npm run sauvegarde -- verifier <fichier>   relit une copie existante
//   npm run sauvegarde -- restaurer <fichier>  remplit un projet Supabase NEUF, sans aucun compte
// Le mot de passe de la base est demandé à l'écran. Il n'est jamais affiché ni enregistré.
import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";

const COMPTES = ["auth.users", "auth.identities", "auth.mfa_factors"]; // de quoi se reconnecter, code du téléphone compris
const JETABLES = ["public.rate_limits", "public.reminder_tokens"];
export const JOURS_GARDES = 30; // promis dans la page Confidentialité

const lignes = async (db, sql, p) => (await db.query(sql, p)).rows;
const nom = (t) => t.split(".").map((x) => `"${x.replaceAll('"', '""')}"`).join(".");
const tables = async (db) => (await lignes(db, "select schemaname || '.' || tablename as t from pg_tables where schemaname = 'public' or schemaname || '.' || tablename = any($1) order by 1", [COMPTES])).map((r) => r.t).filter((t) => !JETABLES.includes(t));
const colonnes = async (db, t) => (await lignes(db, "select column_name as c, is_identity = 'YES' as i from information_schema.columns where table_schema || '.' || table_name = $1 and is_generated = 'NEVER' order by ordinal_position", [t]));

/** Tout est lu au même instant, sans rien modifier. */
export async function copier(db) {
  await db.query("begin isolation level repeatable read read only");
  try {
    const contenu = {};
    for (const t of await tables(db)) {
      const [{ n, l }] = await lignes(db, `select count(*)::int as n, coalesce(jsonb_agg(to_jsonb(x)), '[]')::text as l from ${nom(t)} x`);
      contenu[t] = { n, l }; // le texte reste celui de la base : aucun nombre ni aucune heure n'est arrondi
    }
    return { format: 1, le: new Date().toISOString(), contenu };
  } finally { await db.query("rollback"); }
}

/** Remplit une base qui a déjà les migrations. Refuse s'il existe un seul compte. Tout passe, ou rien. */
export async function restaurer(db, copie) {
  if (copie?.format !== 1 || !copie.contenu?.["auth.users"]) throw new Error("Ce fichier n'est pas une sauvegarde de Mon Dojo.");
  await db.query("begin");
  try {
    const ici = await tables(db);
    if ((await lignes(db, "select 1 from auth.users limit 1")).length) throw new Error("Cette base contient déjà des comptes. Rien n'a été modifié : utilise un projet Supabase neuf.");
    const inconnues = Object.keys(copie.contenu).filter((t) => t.startsWith("public.") && !ici.includes(t));
    if (inconnues.length) throw new Error(`Il manque des tables : ${inconnues.join(", ")}. Exécute d'abord toutes les migrations.`);
    await db.query("set local session_replication_role = replica"); // ni règles automatiques, ni ordre entre les tables
    await db.query(`truncate ${ici.filter((t) => t.startsWith("public.")).map(nom).join(", ")}`);
    for (const [t, { n, l }] of Object.entries(copie.contenu)) {
      if (!n || !ici.includes(t)) continue;
      const ses = await colonnes(db, t), lues = new Set((await lignes(db, "select distinct k from jsonb_array_elements($1::jsonb) e, jsonb_object_keys(e) k", [l])).map((r) => r.k));
      const perdues = [...lues].filter((c) => !ses.some((x) => x.c === c));
      if (t.startsWith("public.") && perdues.length) throw new Error(`Colonnes inconnues dans ${t} : ${perdues.join(", ")}. Exécute d'abord toutes les migrations.`);
      const c = ses.filter((x) => lues.has(x.c)).map((x) => nom(x.c)).join(", ");
      await db.query(`insert into ${nom(t)} (${c}) overriding system value select ${c} from jsonb_populate_recordset(null::${nom(t)}, $1::jsonb)`, [l]);
      for (const { c: id } of ses.filter((x) => x.i)) await db.query(`select setval(pg_get_serial_sequence($1, $2), (select max(${nom(id)}) from ${nom(t)}))`, [nom(t), id]);
      const [{ n: mis }] = await lignes(db, `select count(*)::int as n from ${nom(t)}`);
      if (mis !== n) throw new Error(`${t} : ${mis} lignes remises sur ${n}.`);
    }
    await db.query("commit");
  } catch (e) { await db.query("rollback"); throw e; }
}

const lire = (f) => JSON.parse(gunzipSync(readFileSync(f)).toString("utf8"));

/** Remet la copie dans une base jetable, puis compare chaque table de l'app, valeur par valeur. */
export async function verifier(copie) {
  const { ouvrirBase } = await import("./base-locale.mjs"), db = await ouvrirBase();
  try {
    await restaurer(db, copie);
    const { contenu } = await copier(db);
    for (const [t, { l }] of Object.entries(copie.contenu)) {
      if (!t.startsWith("public.")) continue;
      const [{ ok }] = await lignes(db, "select (select coalesce(jsonb_agg(e order by e), '[]') from jsonb_array_elements($1::jsonb) e) = (select coalesce(jsonb_agg(e order by e), '[]') from jsonb_array_elements($2::jsonb) e) as ok", [l, contenu[t].l]);
      if (!ok) throw new Error(`La table ${t} n'est pas revenue à l'identique.`);
    }
  } finally { await db.close(); }
}

/** Les copies trop vieilles, reconnues à leur nom exact. */
export const perimees = (noms, maintenant = Date.now()) => noms.filter((f) => {
  const d = /^mon-dojo-(\d{4}-\d\d-\d\d)-\d{6}\.json\.gz$/.exec(f);
  return d && Date.parse(d[1]) < maintenant - JOURS_GARDES * 864e5;
});

function secret(question) {
  if (!process.stdin.isTTY) throw new Error("Lance cette commande dans une vraie fenêtre de terminal.");
  process.stdout.write(question);
  return new Promise((ok, non) => {
    let s = "";
    process.stdin.setRawMode(true).setEncoding("utf8").resume();
    const lu = (t) => {
      for (const c of t) {
        if (c === "\u0003" || c === "\r" || c === "\n") { process.stdin.setRawMode(false).pause().off("data", lu); process.stdout.write("\n"); return c === "\u0003" ? non(new Error("Annulé.")) : ok(s.trim()); }
        s = c === "\b" || c === "\u007f" ? s.slice(0, -1) : s + c;
      }
    };
    process.stdin.on("data", lu);
  });
}

export async function connecter(lien, password) {
  const { default: pg } = await import("pg"), u = new URL(lien);
  const db = new pg.Client({ host: u.hostname, port: Number(u.port || 5432), user: decodeURIComponent(u.username), database: u.pathname.slice(1) || "postgres", password,
    connectionTimeoutMillis: 20_000, ssl: { ca: readFileSync(new URL("./supabase-ca.crt", import.meta.url), "utf8") } });
  await db.connect();
  return db;
}

async function principal([action = "copier", fichier]) {
  if (action === "verifier") { await verifier(lire(fichier)); return console.log("Cette copie est complète et peut être restaurée."); }
  if (action !== "copier" && action !== "restaurer") throw new Error("Commande inconnue. Voir GUIDE.md, partie « Sauvegarder ».");
  const copie = action === "restaurer" ? lire(fichier) : null;
  let lien = action === "copier" ? process.env.SAUVEGARDE_LIEN : "";
  if (!lien) { const q = createInterface(process.stdin, process.stdout); lien = (await q.question("Colle le lien « Session pooler » du projet Supabase : ")).trim(); q.close(); }
  console.log(`Projet : ${new URL(lien).username.split(".")[1] ?? new URL(lien).hostname}`);
  const db = await connecter(lien, await secret("Mot de passe de la base (il reste invisible) : "));
  try {
    if (copie) { await restaurer(db, copie); return console.log("Restauration terminée. Suis la fin du guide avant d'ouvrir le site."); }
    console.log("Copie en cours…");
    const c = await copier(db);
    console.log("Essai de restauration…"); await verifier(c);
    const dossier = process.env.SAUVEGARDE_DOSSIER || join(homedir(), "Documents", "Sauvegardes Mon Dojo"), f = join(dossier, `mon-dojo-${c.le.slice(0, 10)}-${c.le.slice(11, 19).replaceAll(":", "")}.json.gz`);
    mkdirSync(dossier, { recursive: true }); writeFileSync(f, gzipSync(JSON.stringify(c)), { flag: "wx", mode: 0o600 });
    for (const v of perimees(readdirSync(dossier))) { unlinkSync(join(dossier, v)); console.log(`Ancienne copie effacée (plus de ${JOURS_GARDES} jours) : ${basename(v)}`); }
    console.log(`SAUVEGARDE RÉUSSIE : ${c.contenu["auth.users"].n} comptes, ${Object.values(c.contenu).reduce((s, x) => s + x.n, 0)} lignes, vérifiées.\n${f}\nCe fichier contient des données personnelles : garde-le pour toi, ne l'envoie pas sur GitHub.`);
  } finally { await db.end(); }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  principal(process.argv.slice(2)).catch((e) => { console.error(`ÉCHEC : ${e.code === "28P01" ? "ce n'est pas le bon mot de passe." : e.message}`); process.exitCode = 1; });
