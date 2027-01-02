import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const MDP = "essai-dojo-1";
export async function entrer(page: Page, qui: "awa" | "koffi" | "ama" | "sam") {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(`${qui}@exemple.test`);
  await page.getByLabel("Mot de passe", { exact: true }).fill(MDP);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await page.waitForURL((u) => u.pathname !== "/connexion");
}
export async function sInscrire(page: Page, prenom: string) {
  await page.goto("/inscription");
  await page.getByLabel("Prénom ou surnom").fill(prenom);
  await page.getByLabel("Adresse e-mail").fill(`${prenom.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@exemple.test`);
  await page.getByLabel("Mot de passe", { exact: true }).fill(MDP);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
}
/** Rien ne dépasse de l'écran, et aucune erreur d'accessibilité WCAG 2.1 AA. */
export async function controler(page: Page, ou: string) {
  await expect(page.locator("h1").first(), ou).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${ou} dépasse de l'écran`).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect.soft(violations.map((v) => `${v.id} : ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.any[0]?.message ?? ""}`).join(" | ")}`), ou).toEqual([]);
}
/** Note les erreurs du navigateur pendant tout le test. */
export function surveiller(page: Page) {
  const erreurs: string[] = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/status of 404/.test(m.text())) erreurs.push(m.text()); });
  return erreurs;
}
/** Une mission dès aujourd'hui, même si les essais tournent un samedi ou un dimanche. */
export async function tousLesJours(page: Page) { for (const j of ["Samedi", "Dimanche"]) await page.getByText(j, { exact: true }).click(); }

/** Imite la réponse du navigateur aux notifications. `sessionStorage.reponse` vaut « denied » pour un refus ; l'abonnement survit aux pages. */
export const imiterNotifications = (page: Page) => page.addInitScript((id) => {
  const endpoint = `https://fcm.googleapis.com/fcm/send/${id}`, lire = (c: string) => { try { return sessionStorage.getItem(c); } catch { return null; } };
  const abo = { endpoint, unsubscribe: async () => { sessionStorage.removeItem("abonne"); return true; }, toJSON: () => ({ endpoint, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } }) };
  const sw = { active: null, pushManager: { getSubscription: async () => (lire("abonne") ? abo : null), subscribe: async () => { sessionStorage.setItem("abonne", "1"); return abo; } } };
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { register: async () => sw, ready: Promise.resolve(sw), getRegistration: async () => sw, addEventListener() {}, removeEventListener() {} } });
  Object.defineProperty(window, "Notification", { configurable: true, value: { permission: "default", requestPermission: async () => lire("reponse") ?? "granted" } });
  Object.defineProperty(window, "PushManager", { configurable: true, value: class {} });
}, `essai-${Math.random().toString(36).slice(2)}`);
