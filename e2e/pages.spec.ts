import { expect, test } from "@playwright/test";
import { controler, entrer, surveiller } from "./aides";

const PUBLIQUES = ["/bienvenue", "/tarifs", "/questions", "/contact", "/conditions", "/confidentialite", "/inscription", "/connexion", "/mot-de-passe", "/adresse-inconnue"];
const PRIVEES = ["/", "/plus", "/projets", "/equipes", "/objectifs", "/objectifs/cibles", "/calendrier", "/concentration", "/evolution", "/statistiques", "/binome", "/notifications", "/assistant", "/profil", "/securite", "/rappels", "/bilan", "/offre", "/projets/nouveau", "/demarrage", "/import"];

for (const theme of ["sombre", "clair"]) {
  test(`pages publiques, thème ${theme}`, async ({ page, context, baseURL }) => {
    test.setTimeout(120_000);
    const erreurs = surveiller(page);
    await context.addCookies([{ name: "theme", value: theme, url: baseURL! }]);
    for (const p of PUBLIQUES) {
      const r = await page.goto(p); expect(r!.status(), p).toBe(p === "/adresse-inconnue" ? 404 : 200);
      await controler(page, `${p} (${theme})`);
    }
    expect(erreurs).toEqual([]);
  });
  test(`pages de l'app, thème ${theme}`, async ({ page, context, baseURL }) => {
    test.setTimeout(240_000);
    const erreurs = surveiller(page);
    await entrer(page, "awa");
    await context.addCookies([{ name: "theme", value: theme, url: baseURL! }]);
    for (const p of PRIVEES) { expect((await page.goto(p))!.status(), p).toBe(200); expect(new URL(page.url()).pathname, p).toBe(p); await controler(page, `${p} (${theme})`); }
    await page.goto("/projets"); await page.getByRole("link", { name: /Refaire mon site/ }).first().click(); await page.waitForURL(/projets\/[0-9a-f-]{36}/);
    for (const v of ["", "?vue=kanban", "?vue=jalons", "?vue=activite"]) { await page.goto(page.url().split("?")[0] + v); await controler(page, `projet ${v} (${theme})`); }
    expect(erreurs).toEqual([]);
  });
}

test("adresses pour les moteurs de recherche, et pages privées fermées", async ({ request }) => {
  expect(await (await request.get("/robots.txt")).text()).toContain("/sitemap.xml");
  const plan = await (await request.get("/sitemap.xml")).text();
  for (const [, u] of plan.matchAll(/<loc>([^<]+)</g)) expect((await request.get(u, { maxRedirects: 0 })).status(), u).toBe(200);
  expect(plan).not.toContain("administration");
  for (const p of ["/", "/projets", "/administration", "/api/export", "/api/avis"]) expect((await request.get(p, { maxRedirects: 0 })).status(), p).toBe(307);
});

test("la touche Tab atteint le formulaire de connexion dans l'ordre", async ({ page, isMobile }) => {
  test.skip(isMobile, "clavier : ordinateur et tablette");
  await page.goto("/connexion"); await page.getByLabel("Adresse e-mail").focus();
  await page.keyboard.press("Tab"); await expect(page.getByLabel("Mot de passe", { exact: true })).toBeFocused();
  await page.keyboard.press("Tab"); await expect(page.getByRole("button", { name: "Me connecter" })).toBeFocused();
});
