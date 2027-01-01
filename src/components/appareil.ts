import { activerAppareil } from "@/server/rappels";
import type { Retour } from "@/server/types";

export type EtatAppareil = "iphone" | "absent" | "refuse" | "eteint" | "actif";
const octets = (cle: string) => Uint8Array.from(atob(cle.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/**
 * Dit si cet appareil peut recevoir des rappels, et s'il en reçoit déjà.
 * `inscrits` : les adresses connues du serveur. Un abonnement qu'il ne connaît plus ne reçoit rien : il faut le réactiver.
 */
export async function lireAppareil(inscrits?: string[]): Promise<EtatAppareil> {
  try {
    const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (iphone && !matchMedia("(display-mode: standalone)").matches) return "iphone";
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "absent";
    if (Notification.permission === "denied") return "refuse";
    const abo = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    return abo && (!inscrits || inscrits.includes(abo.endpoint)) ? "actif" : "eteint";
  } catch { return "absent"; }
}

/** Redonne au serveur l'abonnement déjà présent, au cas où il l'aurait oublié. */
export async function confirmerAppareil(): Promise<Retour> {
  const abo = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  return abo ? activerAppareil(abo.toJSON()) : { erreur: "Active les rappels sur cet appareil." };
}

/** À appeler directement au toucher, sinon certains navigateurs refusent la demande. */
export async function brancherAppareil(cle: string): Promise<Retour & { refuse?: boolean }> {
  const p = await Notification.requestPermission();
  if (p === "denied") return { refuse: true };
  if (p !== "granted") return { erreur: "Accepte les notifications pour recevoir tes rappels." };
  await navigator.serviceWorker.register("/sw.js");
  const sw = await navigator.serviceWorker.ready;
  // Un ancien abonnement lié à une autre clé ferait échouer l'envoi.
  await (await sw.pushManager.getSubscription())?.unsubscribe();
  const abo = await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(cle) });
  const r = await activerAppareil(abo.toJSON());
  if (r.erreur) await abo.unsubscribe();
  return r;
}
