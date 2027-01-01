import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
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

for (const calme of [false, true]) {
  test(`bienvenue : passer la porte, découvrir, puis entrer dans le dojo${calme ? " (animations réduites)" : ""}`, async ({ page }) => {
    const erreurs = surveiller(page);
    await page.emulateMedia({ reducedMotion: calme ? "reduce" : "no-preference" });
    await page.goto("/bienvenue");
    const torii = page.locator(".film .torii");
    // Le torii est d'abord une image, puis un dessin net : l'un des deux est toujours à l'écran.
    await expect(page.locator(".film .torii:visible, .film canvas:visible")).toHaveCount(1);
    await expect(page.getByRole("link", { name: "Entrer dans le dojo" })).not.toBeInViewport();
    await page.getByRole("link", { name: "Découvrir le dojo" }).click();
    await expect(page.getByRole("heading", { name: "Dis où tu veux aller" })).toBeInViewport({ ratio: 1, timeout: 10_000 });
    // La porte est derrière nous : on est dans le dojo. Sans animation, le décor ne bouge pas.
    if (!calme) { await expect(torii).toBeHidden(); await expect(page.locator(".film canvas")).toBeHidden(); }
    await expect(page.locator(".film .salle")).toHaveCSS("opacity", calme ? "0" : "1");
    expect(new URL(page.url()).pathname).toBe("/bienvenue");
    await page.getByRole("link", { name: "Entrer dans le dojo" }).click();
    await page.waitForURL("**/inscription?depuis=dojo");
    await expect(page.getByRole("heading", { name: "Bienvenue dans le dojo" })).toBeInViewport();
    await expect(page.getByText("Pour commencer, veuillez vous inscrire.")).toBeInViewport();
    await page.waitForTimeout(1600); // le message a fini d'arriver
    await controler(page, "inscription, après la porte");
    expect(erreurs).toEqual([]);
  });
}

/** Part de rouge vif dans le haut de l'écran : le torii est vraiment dessiné, pas seulement présent dans la page. */
async function rouge(page: Page) {
  const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const fin = Math.floor(info.height * .52) * info.width * 3; let n = 0;
  for (let i = 0; i < fin; i += 3) if (data[i] > 90 && data[i] > 2.2 * data[i + 1] && data[i] > 1.8 * data[i + 2]) n++;
  return (n / (fin / 3)) * 100;
}
test("bienvenue : le torii est dessiné à l'arrivée et pendant la traversée", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/bienvenue"); await page.waitForTimeout(1500);
  const vu: number[] = [];
  for (const x of [0, .3, .55, 0]) { await page.evaluate((x) => scrollTo(0, innerHeight * x), x); await page.waitForTimeout(500); vu.push(await rouge(page)); }
  const note = vu.map((v) => v.toFixed(2)).join(" ");
  const essais = await page.evaluate(async () => { const i = document.querySelector<HTMLImageElement>(".film .torii")!, r: string[] = []; for (const [nom, source] of [["image", async () => i], ["bitmap", async () => createImageBitmap(i)]] as const) { try { const c = document.createElement("canvas"); c.width = 190; c.height = 350; const x = c.getContext("2d")!; x.drawImage(await source(), 0, 0, 190, 350); r.push(nom + " " + x.getImageData(69, 35, 1, 1).data.join(",")); } catch (e) { r.push(nom + " " + e); } } return r.join(" ; "); });
  expect(Math.min(...vu), `rouge à l'écran : ${note} | ${essais}`).toBeGreaterThan(.3);
});
