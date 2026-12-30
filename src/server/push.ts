import "server-only";
import { createECDH } from "node:crypto";
import * as webpush from "web-push";

export type Appareil = { endpoint: string; p256dh: string; auth: string };
export type Notification = { titre: string; texte: string; url: string; sujet?: string };

const HOTES = /^https:\/\/(fcm\.googleapis\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;

/** Accepte aussi la ligne entière du fichier .env.local, avec ou sans guillemets. */
function clePrivee() {
  const v = process.env.VAPID_PRIVATE_KEY?.trim().replace(/^VAPID_PRIVATE_KEY\s*=\s*/, "").replace(/^["']|["']$/g, "").trim();
  return v && /^[\w-]{43}$/.test(v) ? v : null;
}
/** Pour distinguer une clé oubliée d'une clé mal copiée, sans jamais la montrer. */
export const etatCle = () => (clePublique() ? "ok" : process.env.VAPID_PRIVATE_KEY?.trim() ? "clé invalide" : "clé absente");

/** La clé publique se calcule à partir de la clé privée : une seule valeur à garder dans les réglages. */
export function clePublique() {
  const privee = clePrivee();
  if (!privee) return null;
  try {
    const e = createECDH("prime256v1");
    e.setPrivateKey(Buffer.from(privee, "base64url"));
    return e.getPublicKey("base64url");
  } catch { return null; }
}

/** Envoie une notification chiffrée. « perdu » : l'appareil n'existe plus. */
export async function envoyer(a: Appareil, n: Notification): Promise<"ok" | "perdu" | "echec"> {
  const publique = clePublique();
  if (!publique || !HOTES.test(a.endpoint)) return "echec";
  try {
    const d = webpush.generateRequestDetails({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify(n), {
      vapidDetails: { subject: "https://mon-dojo-smoky.vercel.app", publicKey: publique, privateKey: clePrivee()! }, TTL: 3600, urgency: "normal",
    });
    const r = await fetch(d.endpoint, { method: "POST", headers: d.headers as Record<string, string>, body: new Uint8Array(d.body as Buffer), redirect: "error", signal: AbortSignal.timeout(8000) });
    if (r.status === 404 || r.status === 410) return "perdu";
    if (!r.ok) console.error("Notification refusée", r.status);
    return r.ok ? "ok" : "echec";
  } catch (e) { console.error("Notification non envoyée", (e as Error).message); return "echec"; }
}
