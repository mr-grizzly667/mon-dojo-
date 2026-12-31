import { defineConfig, devices } from "@playwright/test";

/** Parcours complets sur la vraie version construite, avec une base jetable. Commande : npm run parcours */
const navigateur = { channel: process.env.CI ? undefined : "chrome" };
export default defineConfig({
  testDir: "e2e", fullyParallel: true, workers: 3, retries: 0, timeout: 60_000, reporter: "list", outputDir: "node_modules/.cache/parcours",
  use: { baseURL: "http://localhost:3000", locale: "fr-FR", timezoneId: "Africa/Abidjan", serviceWorkers: "block", contextOptions: { reducedMotion: "reduce" }, screenshot: "only-on-failure", ...navigateur },
  projects: [
    { name: "telephone", use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } },
    { name: "tablette", use: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
    { name: "ordinateur", use: { ...devices["Desktop Chrome"], ...navigateur, viewport: { width: 1280, height: 800 } } },
  ],
  webServer: { command: "node dev/essai.mjs", url: "http://localhost:3000/tarifs", env: { PROD: "1" }, reuseExistingServer: false, timeout: 60_000 },
});
