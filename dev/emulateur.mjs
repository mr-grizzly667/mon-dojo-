// Petit serveur local qui parle comme Supabase (comptes + données). MODE DÉMO UNIQUEMENT, jamais en ligne.
import { createServer } from "node:http";
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { enTantQue, ouvrirBase } from "./base-locale.mjs";

const b64 = (o) => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const id = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`Nom refusé : ${s}`); return `"${s}"`; };
const hacher = (mdp, sel = randomBytes(16).toString("hex")) => `${sel}:${scryptSync(mdp, sel, 32).toString("hex")}`;
const verifier = (mdp, h) => timingSafeEqual(Buffer.from(hacher(mdp, h.split(":")[0])), Buffer.from(h));

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
/** Code à 6 chiffres d'une application d'authentification (RFC 6238), pour `quand` en millisecondes. */
export function codeTotp(secret, quand = Date.now()) {
  const bits = [...secret].map((c) => BASE32.indexOf(c).toString(2).padStart(5, "0")).join(""), cle = Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2)));
  const compteur = Buffer.alloc(8); compteur.writeBigUInt64BE(BigInt(Math.floor(quand / 30_000)));
  const h = createHmac("sha1", cle).update(compteur).digest(), i = h[19] & 15;
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

export async function demarrerEmulateur({ dossier, port, preparer }) {
  const db = await ouvrirBase(dossier);
  await preparer?.(db, hacher);
  const secret = randomBytes(32);
  const signer = (s) => createHmac("sha256", secret).update(s).digest("base64url");
  const jeton = (sub, sec, usage = "authenticated", niveau = {}) => {
    const t = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ ...niveau, sub, role: usage, aud: usage, exp: Math.floor(Date.now() / 1000) + sec, jti: randomUUID() })}`;
    return `${t}.${signer(t)}`;
  };
  const lire = (t, usage) => contenu(t, usage)?.sub ?? null;
  const contenu = (t, usage = "authenticated") => {
    const [a, b, c] = (t ?? "").split(".");
    if (!c || signer(`${a}.${b}`) !== c) return null;
    const p = JSON.parse(Buffer.from(b, "base64url"));
    return p.exp > Date.now() / 1000 && p.role === usage ? p : null;
  };
  const publique = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: u.created_at, app_metadata: {}, user_metadata: u.raw_user_meta_data, created_at: u.created_at,
    factors: (u.facteurs ?? []).map(({ secret: _, ...f }) => ({ ...f, factor_type: "totp" })) });
  const MDP = () => ({ aal: "aal1", amr: [{ method: "password", timestamp: Math.floor(Date.now() / 1000) }] });
  const session = (u, niveau = MDP()) => ({ access_token: jeton(u.id, 3600, "authenticated", niveau), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: jeton(u.id, 2592000, "refresh", niveau), user: publique(u) });
  const un = async (sql, p) => (await db.query(sql, p)).rows[0];
  const refus = (code, msg) => ({ statut: 400, corps: { code: 400, error_code: code, msg } });

  async function auth(chemin, url, corps, moi, infos) {
    const [, facteur, action] = chemin.match(/^factors(?:\/([^/]+))?(?:\/(\w+))?$/) ?? [];
    if (chemin.startsWith("factors")) {
      const u = moi && (await un("select * from auth.users where id = $1", [moi]));
      if (!u) return { statut: 401, corps: { msg: "Session invalide" } };
      const garder = (l) => db.query("update auth.users set facteurs = $1 where id = $2", [JSON.stringify(l), moi]), l = u.facteurs ?? [], f = l.find((x) => x.id === facteur);
      // Comme Supabase : une fois un téléphone relié, il faut son code pour en ajouter ou en retirer un.
      if (!action && l.some((x) => x.status === "verified") && infos?.aal !== "aal2") return { statut: 403, corps: { code: 403, error_code: "insufficient_aal", msg: "AAL2 required" } };
      if (!facteur) {
        const secret = [...randomBytes(32)].map((x) => BASE32[x % 32]).join(""), nouveau = { id: randomUUID(), friendly_name: corps.friendly_name ?? "", status: "unverified", secret };
        await garder([...l, nouveau]);
        const qr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="white"/><text x="50" y="54" font-size="11" text-anchor="middle">Essai local</text></svg>`;
        return { corps: { id: nouveau.id, type: "totp", friendly_name: nouveau.friendly_name, totp: { qr_code: qr, secret, uri: `otpauth://totp/essai?secret=${secret}` } } };
      }
      if (!f) return refus("mfa_factor_not_found", "Factor not found");
      if (!action) { await garder(l.filter((x) => x !== f)); return { corps: { id: f.id } }; }
      if (action === "challenge") return { corps: { id: randomUUID(), type: "totp", expires_at: Math.floor(Date.now() / 1000) + 300 } };
      if (![0, 30_000, -30_000].some((d) => codeTotp(f.secret, Date.now() + d) === corps.code)) return { statut: 422, corps: { code: 422, error_code: "mfa_verification_failed", msg: "Invalid TOTP code entered" } };
      await garder(l.map((x) => (x === f ? { ...x, status: "verified" } : x)));
      return { corps: session(await un("select * from auth.users where id = $1", [moi]), { aal: "aal2", amr: [...(infos?.amr ?? []).filter((a) => a.method !== "totp"), { method: "totp", timestamp: Math.floor(Date.now() / 1000) }] }) };
    }
    if (chemin === "signup") {
      if (await un("select 1 from auth.users where email = $1", [corps.email])) return refus("user_already_exists", "User already registered");
      return { corps: session(await un("insert into auth.users (email, mot_de_passe, raw_user_meta_data) values ($1, $2, $3) returning *", [corps.email, hacher(corps.password), JSON.stringify(corps.data ?? {})])) };
    }
    if (chemin === "token") {
      const parMdp = url.searchParams.get("grant_type") === "password";
      const u = parMdp ? await un("select * from auth.users where email = $1", [corps.email])
        : await un("select * from auth.users where id = $1", [lire(corps.refresh_token, "refresh")]);
      if (!u || (parMdp && !verifier(corps.password, u.mot_de_passe))) return refus("invalid_credentials", "Invalid login credentials");
      if (parMdp) return { corps: session(u) };
      const { aal, amr } = contenu(corps.refresh_token, "refresh");
      return { corps: session(u, { aal, amr }) };
    }
    if (chemin === "user") {
      if (!moi) return { statut: 401, corps: { msg: "Session invalide" } };
      if (corps?.password) await db.query("update auth.users set mot_de_passe = $1 where id = $2", [hacher(corps.password), moi]);
      const u = await un("select * from auth.users where id = $1", [moi]);
      return u ? { corps: publique(u) } : { statut: 401, corps: { msg: "Compte absent" } };
    }
    if (chemin === "recover") { console.log("[démo] Aucun e-mail n'est envoyé en mode démo."); return { corps: {} }; }
    if (chemin === "logout") return { statut: 204 };
    return { statut: 404, corps: { msg: "Absent de la démo" } };
  }

  function filtres(params) {
    const ou = [], v = [];
    for (const [c, brut] of params) {
      if (["select", "order", "limit", "offset", "columns"].includes(c)) continue;
      const [, op, val] = brut.match(/^(not\.is|[a-z]+)\.(.*)$/s) ?? [];
      const sql = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" }[op];
      if (sql) { v.push(val); ou.push(`${id(c)} ${sql} $${v.length}`); }
      else if (op === "in") {
        const l = val.slice(1, -1).split(",").filter(Boolean).map((x) => x.replace(/^"|"$/g, ""));
        ou.push(l.length ? `${id(c)} in (${l.map((x) => { v.push(x); return `$${v.length}`; })})` : "false");
      } else if (op === "is" && val === "null") ou.push(`${id(c)} is null`);
      else if (op === "not.is" && val === "null") ou.push(`${id(c)} is not null`);
      else throw new Error(`Filtre absent de la démo : ${c}=${brut}`);
    }
    return { ou: ou.length ? ` where ${ou.join(" and ")}` : "", v };
  }

  async function donnees(chemin, req, url, corps, moi, infos) {
    return enTantQue(db, moi, async (tx) => {
      if (chemin.startsWith("rpc/")) {
        const nom = chemin.slice(4);
        const { rows: [f] } = await tx.query("select proretset plusieurs, (proargnames)[1:pronargs] n, array(select format_type(t, null) from unnest(proargtypes) t) t from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace", [nom]);
        if (!f) return { statut: 404, corps: { message: "Fonction absente" } };
        const args = (f.n ?? []).map((n, i) => `${id(n)} => ($1::jsonb ${f.t[i].startsWith("json") ? "->" : "->>"} '${n}')::${f.t[i]}`);
        if (f.plusieurs) return { corps: (await tx.query(`select coalesce(json_agg(x), '[]') r from public.${id(nom)}(${args}) x where $1::jsonb is not null`, [JSON.stringify(corps ?? {})])).rows[0].r };
        const { rows } = await tx.query(`select to_json(public.${id(nom)}(${args})) r, $1::jsonb is null`, [JSON.stringify(corps ?? {})]);
        return { corps: rows[0].r };
      }
      const table = `public.${id(chemin)}`, { ou, v } = filtres(url.searchParams);
      const cols = (url.searchParams.get("select") ?? "*").split(",").map((c) => (c === "*" ? "*" : id(c.trim()))).join(",");
      const rendre = (r) => {
        if (!req.headers.accept?.includes("pgrst.object")) return { corps: r };
        return r.length === 1 ? { corps: r[0] } : { statut: 406, corps: { code: "PGRST116", message: "Une ligne attendue", details: `The result contains ${r.length} rows` } };
      };
      const ecrire = async (sql, p) => {
        const voir = req.headers.prefer?.includes("return=representation");
        // json_agg : les dates sortent en texte, comme chez Supabase.
        const rows = voir ? (await tx.query(`with x as (${sql} returning ${cols}) select coalesce(json_agg(x), '[]') r from x`, p)).rows[0].r : void (await tx.query(sql, p));
        return voir ? rendre(rows) : { statut: 204 };
      };
      if (req.method === "PATCH") {
        const n = v.length, c = Object.keys(corps);
        return ecrire(`update ${table} set ${c.map((k, i) => `${id(k)} = $${n + i + 1}`)}${ou}`, [...v, ...Object.values(corps)]);
      }
      if (req.method === "DELETE") return ecrire(`delete from ${table}${ou}`, v);
      if (req.method === "POST" && corps && !Array.isArray(corps)) {
        const c = Object.keys(corps);
        return ecrire(`insert into ${table} (${c.map(id)}) values (${c.map((_, i) => `$${i + 1}`)})`, Object.values(corps));
      }
      if (req.method !== "GET") throw new Error("Opération absente de la démo");
      const tri = (url.searchParams.get("order") ?? "").split(",").filter(Boolean).map((o) => { const [c, s] = o.split("."); return `${id(c)} ${s === "desc" ? "desc" : "asc"}`; });
      const lim = Math.min(Number(url.searchParams.get("limit")) || 1000, 1000), saut = Number(url.searchParams.get("offset")) || 0; // 1 000 lignes au plus, comme Supabase
      const { rows } = await tx.query(`select coalesce(json_agg(t), '[]') r from (select ${cols} from ${table}${ou}${tri.length ? ` order by ${tri}` : ""} limit ${lim} offset ${saut}) t`, v);
      const r = rows[0].r;
      return rendre(r);
    }, infos ?? {});
  }

  /** Stockage : mêmes adresses que Supabase, fichiers gardés dans la base de démo. */
  async function stockage(chemin, req, url, octets, moi) {
    const signe = chemin.match(/^object\/upload\/sign\/([^/]+)\/(.+)$/);
    if (signe && req.method === "POST") return moi ? { corps: { url: `/${chemin}?token=${jeton(`${moi}|${signe[2]}`, 7200, "envoi")}` } } : { statut: 400, corps: { message: "Accès refusé" } };
    if (signe && req.method === "PUT") {
      const [qui, fichier] = (lire(url.searchParams.get("token"), "envoi") ?? "").split("|"), type = req.headers["content-type"];
      const b = await un("select * from storage.buckets where id = $1", [signe[1]]);
      if (fichier !== signe[2]) return { statut: 400, corps: { message: "Lien invalide" } };
      if (octets.length > b.file_size_limit) return { statut: 413, corps: { message: "Fichier trop gros" } };
      if (!b.allowed_mime_types.includes(type)) return { statut: 415, corps: { message: "Type refusé" } };
      await enTantQue(db, qui, (tx) => tx.query("insert into storage.objects (bucket_id, name, contenu, type) values ($1, $2, $3, $4)", [signe[1], fichier, octets, type]));
      return { corps: { Key: `${signe[1]}/${fichier}` } };
    }
    const [, action, seau, ...reste] = chemin.split("/");
    return enTantQue(db, moi, async (tx) => {
      const corps = () => JSON.parse(octets.toString() || "{}");
      if (action === "list" && req.method === "POST") return { corps: (await tx.query("select id, created_at, split_part(name, '/', 2) name from storage.objects where bucket_id = $1 and starts_with(name, $2)", [seau, `${corps().prefix}/`])).rows };
      if (req.method === "DELETE") return { corps: (await tx.query("delete from storage.objects where bucket_id = $1 and name = any($2) returning name", [action, corps().prefixes])).rows };
      const r = (await tx.query("select contenu, type from storage.objects where bucket_id = $1 and name = $2", [action, [seau, ...reste].join("/")])).rows[0];
      return r && req.method === "GET" ? { octets: Buffer.from(r.contenu), type: r.type } : { statut: 400, corps: { statusCode: "404", error: "not_found", message: "Object not found" } };
    });
  }

  const serveur = createServer(async (req, res) => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "*", "access-control-allow-headers": "*" };
    const envoyer = ({ statut = 200, corps, octets, type }) => { res.writeHead(statut, { "content-type": type ?? "application/json", ...cors }); res.end(octets ?? (statut === 204 ? "" : JSON.stringify(corps ?? null))); };
    try {
      const url = new URL(req.url, "http://local");
      if (req.method === "OPTIONS") return envoyer({ statut: 204 });
      const morceaux = []; for await (const m of req) morceaux.push(m);
      const octets = Buffer.concat(morceaux);
      const infos = contenu(req.headers.authorization?.replace("Bearer ", "")), moi = infos?.sub ?? null;
      const [, zone, , ...reste] = url.pathname.split("/");
      if (zone === "storage") return envoyer(await stockage(decodeURIComponent(reste.join("/")), req, url, octets, moi));
      const corps = octets.length ? JSON.parse(octets.toString()) : null;
      envoyer(zone === "auth" ? await auth(reste.join("/"), url, corps, moi, infos) : await donnees(reste.join("/"), req, url, corps, moi, infos));
    } catch (e) { envoyer({ statut: 400, corps: { code: e.code ?? "DEMO", message: e.message } }); }
  });
  await new Promise((ok, ko) => { serveur.once("error", ko); serveur.listen(port, "127.0.0.1", ok); });
  return { fermer: async () => { serveur.close(); await db.close(); } };
}
