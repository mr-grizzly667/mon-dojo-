import { defineConfig, devices } from "@playwright/test";
import { createECDH } from "node:crypto";

/** Parcours complets sur la vraie version construite, avec une base jetable. Commande : npm run parcours */
const navigateur = { channel: process.env.CI ? undefined : "chrome" };
// Une clé de rappels jetable : elle ne sert qu'aux essais et n'envoie rien.
const cleEssai = () => { const e = createECDH("prime256v1"); e.generateKeys(); return e.getPrivateKey().toString("base64url").padStart(43, "A"); };
export default defineConfig({
  testDir: "e2e", fullyParallel: true, workers: 3, retries: 0, timeout: 60_000, reporter: process.env.CI ? [["list"], ["github"]] : "list", outputDir: "node_modules/.cache/parcours",
  use: { baseURL: "http://localhost:3000", locale: "fr-FR", timezoneId: "Africa/Abidjan", serviceWorkers: "block", contextOptions: { reducedMotion: "reduce" }, screenshot: "only-on-failure", ...navigateur },
  projects: [
    { name: "telephone", use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } },
    { name: "tablette", use: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
    { name: "ordinateur", use: { ...devices["Desktop Chrome"], ...navigateur, viewport: { width: 1280, height: 800 } } },
    // Le moteur de Safari, sur GitHub seulement : la page de bienvenue dessine beaucoup, et chaque navigateur a ses surprises.
    ...(process.env.CI ? [{ name: "iphone", grep: /bienvenue :/, use: { ...devices["iPhone 15"] } }] : []),
  ],
  webServer: { command: "node dev/essai.mjs", url: "http://localhost:3000/tarifs", env: { PROD: "1", VAPID_PRIVATE_KEY: cleEssai() }, reuseExistingServer: false, timeout: 60_000 },
});
