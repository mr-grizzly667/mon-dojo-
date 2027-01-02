import { expect, test } from "@playwright/test";
import { codeTotp } from "../dev/emulateur.mjs";
import { MDP, controler, entrer, imiterNotifications, sInscrire, surveiller, tousLesJours } from "./aides";

test("une nouvelle personne crée un objectif, puis un projet", async ({ page }) => {
  const erreurs = surveiller(page), suivant = page.getByRole("button", { name: /^Continuer/ }), reponse = page.getByRole("textbox", { name: /\?/ });
  await sInscrire(page, "Fatou"); await page.waitForURL("**/demarrage");
  await reponse.fill("Courir 5 km sans m'arrêter"); await suivant.click();
  await expect(page.getByText("Question 2 sur 6")).toBeVisible(); await reponse.fill("Pour ma santé"); await suivant.click();
  await expect(page.getByText("Question 3 sur 6")).toBeVisible(); await reponse.fill("Courir 5 km en 35 minutes"); await suivant.click();
  await expect(page.getByText("Question 4 sur 6")).toBeVisible(); await suivant.click();
  await expect(page.getByText("Question 5 sur 6")).toBeVisible(); await tousLesJours(page); await suivant.click();
  await page.getByRole("button", { name: "Partir de zéro" }).click();
  // Des actions concrètes : une idée touchée, une autre écrite. La première devient la première mission.
  await page.getByRole("button", { name: /Séance facile/ }).click(); await page.getByRole("textbox", { name: "Action 2, étape 1" }).fill("Marcher puis courir 10 minutes"); await controler(page, "actions");
  await suivant.click(); await expect(page.getByLabel("Première mission")).toHaveValue("Séance facile, à un rythme où je peux parler");
  // Le chemin se lit d'un coup d'œil ; les réglages s'ouvrent à la demande, et s'ouvrent seuls si l'un d'eux est refusé.
  const etape = page.getByLabel("Étape 1", { exact: true }); await expect(etape).toBeHidden(); await expect(page.getByText("Ceinture noire")).toBeVisible(); await controler(page, "voici ton chemin");
  await page.getByText("Modifier les étapes").click(); const nom = await etape.inputValue(); await etape.fill(""); await page.getByText("Modifier les étapes").click(); await expect(etape).toBeHidden();
  await page.getByRole("button", { name: "Valider et commencer" }).click(); await expect(page.getByText("Donne un titre à chaque étape.")).toBeVisible(); await expect(etape).toBeVisible(); await controler(page, "chemin refusé"); await etape.fill(nom);
  await page.getByRole("button", { name: "Valider et commencer" }).click();
  await page.waitForURL((u) => u.pathname !== "/demarrage");
  // La première page : une mission, un bouton, et la fête quand elle est faite.
  await page.goto("/"); await expect(page.getByRole("heading", { level: 1 })).toHaveText("10 min et ta journée est gagnée");
  const commencer = page.getByRole("link", { name: "Commencer", exact: true }); await expect(commencer).toBeInViewport({ ratio: 1 });
  await expect(page.getByText("Ta série commence ici")).toBeVisible();
  await page.getByRole("button", { name: "C'est déjà fait" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Journée réussie, Fatou !"); await expect(commencer).toHaveCount(0);
  await expect(page.getByText("jour actif : c'est parti")).toBeVisible();
  await expect(page.getByText("Marcher puis courir 10 minutes").first()).toBeVisible(); await expect(page.getByText(/Avancer sur : Poser/)).toHaveCount(0);
  // Les actions se changent plus tard, et les missions à venir suivent.
  await page.goto("/objectifs"); await page.getByText("Courir 5 km sans m'arrêter").click(); await page.waitForURL(/objectifs\/[0-9a-f-]{36}$/); await page.goto(`${page.url()}/modifier`);
  // La page finit parfois de s'installer pendant la saisie : on vérifie ce qui est écrit, comme le ferait une personne.
  await expect(async () => { const champ = page.getByRole("textbox", { name: "Action 2, étape 1" }); await champ.fill("Courir autour du stade"); await expect(champ).toHaveValue("Courir autour du stade", { timeout: 500 }); }).toPass(); await controler(page, "modifier les actions"); await page.getByRole("button", { name: "Enregistrer" }).click(); await page.waitForURL(/objectifs\/[0-9a-f-]{36}$/);
  await page.goto(`${page.url()}/modifier`); await expect(page.getByRole("textbox", { name: "Action 2, étape 1" })).toHaveValue("Courir autour du stade");
  await page.goto("/calendrier"); await expect(page.getByText("Marcher puis courir 10 minutes")).toHaveCount(0);

  await page.goto("/projets/nouveau");
  await page.getByLabel("Nom", { exact: false }).first().fill("Vendre mes gâteaux"); await page.getByRole("button", { name: "Créer le projet" }).click();
  await page.waitForURL(/projets\/[0-9a-f-]{36}/);
  await page.getByLabel("Quoi faire ?").fill("Choisir trois recettes"); await page.getByRole("button", { name: "Ajouter la tâche" }).click();
  await page.getByRole("button", { name: "Terminer : Choisir trois recettes" }).click();
  await expect(page.getByText("Tâches terminées : 1 sur 1")).toBeVisible();
  await page.reload(); await expect(page.getByText("Tâches terminées : 1 sur 1")).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("une équipe : inviter, rejoindre, et rien ne fuit dehors", async ({ page, browser }) => {
  await sInscrire(page, "Ali"); await page.waitForURL("**/demarrage");
  await page.goto("/equipes"); await page.getByLabel("Nom de l'équipe").fill("Boutique"); await page.getByRole("button", { name: "Créer l'équipe" }).click();
  await page.waitForURL(/equipes\/[0-9a-f-]{36}/); const equipe = page.url();
  await page.getByRole("button", { name: "Créer un lien" }).click(); await page.getByRole("button", { name: "Copier le lien" }).click();
  const lien = (await page.context().request.get(equipe).then((r) => r.text())).match(/\/invitation\/[A-Za-z0-9-]+/)![0];
  await page.goto(`/projets/nouveau?equipe=${equipe.split("/").pop()}`); await page.getByLabel("Nom", { exact: false }).first().fill("Marché de samedi"); await page.getByRole("button", { name: "Créer le projet" }).click();
  await page.waitForURL(/projets\/[0-9a-f-]{36}/); const projet = page.url();

  const autre = await (await browser.newContext()).newPage();
  await entrer(autre, "koffi");
  // La page peut répondre 200 car elle s'affiche au fur et à mesure : c'est le contenu envoyé qui compte.
  for (const [u, nom] of [[projet, "Marché de samedi"], [equipe, "Boutique"]]) {
    await autre.goto(u); await expect(autre.getByRole("heading", { name: "Cette page n'existe pas" })).toBeVisible();
    expect(await (await autre.request.get(u)).text()).not.toContain(nom);
  }
  await autre.goto(lien); await autre.getByRole("button", { name: "Rejoindre l'équipe" }).click(); await autre.waitForURL(/equipes\/[0-9a-f-]{36}/);
  await autre.goto(projet); await expect(autre.getByRole("heading", { name: "Marché de samedi" })).toBeVisible();
  expect((await autre.goto("/administration"))!.status()).toBe(404);
  await autre.context().close();
});

test("une demande d'offre, de l'envoi à la réponse de l'administration", async ({ page, browser }, infos) => {
  test.skip(infos.project.name !== "ordinateur", "un seul téléphone peut être relié à l'administration d'essai");
  await sInscrire(page, "Moussa"); await page.waitForURL("**/demarrage");
  await page.goto("/offre"); await page.getByRole("button", { name: "Envoyer ma demande" }).click(); await expect(page.getByRole("heading", { name: "Ta demande est envoyée" })).toBeVisible();

  const chef = await (await browser.newContext()).newPage();
  await entrer(chef, "ama"); await chef.goto("/administration"); await chef.waitForURL("**/administration/code");
  await chef.getByRole("button", { name: "Relier mon téléphone" }).click();
  const cle = (await chef.locator("[data-cle]").textContent())!;
  await chef.getByLabel("Code à 6 chiffres").fill("000000"); await chef.getByRole("button", { name: "Entrer" }).click(); await expect(chef.getByText("Ce code n'est pas le bon")).toBeVisible();
  await chef.getByLabel("Code à 6 chiffres").fill(codeTotp(cle)); await chef.getByRole("button", { name: "Entrer" }).click();
  await chef.waitForURL((u) => u.pathname === "/administration");
  await chef.locator("li, article, div").filter({ hasText: "Moussa" }).getByRole("link", { name: "Répondre" }).first().click(); await chef.waitForURL("**/personnes/*");
  await chef.getByRole("button", { name: "Enregistrer l'offre" }).click(); await expect(chef.getByText("Offre donnée")).toBeVisible();
  await chef.context().close();

  await page.goto("/offre"); await expect(page.getByRole("heading", { name: "Premium" })).toBeVisible();
  await page.goto("/notifications"); await expect(page.getByText("Premium").first()).toBeVisible();
});

test("télécharger ses données, puis supprimer son compte", async ({ page }) => {
  await sInscrire(page, "Sira"); await page.waitForURL("**/demarrage");
  const r = await page.request.get("/api/export"); expect(r.status()).toBe(200); expect(await r.text()).toContain("Sira");
  await page.goto("/securite"); await page.getByRole("button", { name: "Supprimer mon compte" }).click();
  await page.getByLabel("Écris SUPPRIMER pour confirmer").fill("SUPPRIMER"); await page.getByLabel("Ton mot de passe").fill(MDP); await page.getByRole("button", { name: "Supprimer pour toujours" }).click();
  await page.waitForURL("**/connexion**"); expect((await page.request.get("/profil", { maxRedirects: 0 })).status()).toBe(307);
});

test("importer un programme : les textes de présentation ne deviennent pas des missions", async ({ page }) => {
  await sInscrire(page, "Binta"); await page.waitForURL("**/demarrage"); await page.goto("/import");
  await page.getByLabel("Colle ton programme").fill("# Objectif et rythme\nEn 12 semaines, à raison d'1h par jour, l'objectif est d'acquérir les bases et de publier un premier rapport d'audit complet.\n# Phase 1 : Réseaux\n- Lire le modèle OSI (30 min)\n- Faire le labo (30 min)");
  await page.getByRole("button", { name: "Analyser mon programme" }).click();
  await expect(page.getByText("2 tâches.")).toBeVisible();
  const texte = page.getByRole("region", { name: "Un texte mis de côté" }).getByRole("checkbox"); await expect(texte).not.toBeChecked();
  await controler(page, "aperçu de l'import");
  await texte.check(); await expect(page.getByText("3 tâches.")).toBeVisible(); await texte.uncheck();
  await page.getByRole("button", { name: "Continuer" }).click(); await page.getByRole("button", { name: "Voir mon programme" }).click();
  await expect(page.getByText("Rien n'est encore enregistré.")).toBeVisible(); await expect(page.getByText(/En 12 semaines/)).toHaveCount(0);
  await expect(page.getByText(/Lire le modèle OSI/).first()).toBeVisible();
});

test("Mode Extrême : partir fait perdre le défi, tenir double les points", async ({ page }) => {
  const erreurs = surveiller(page), suivant = page.getByRole("button", { name: /^Continuer/ }), reponse = page.getByRole("textbox", { name: /\?/ });
  await page.clock.install();
  await sInscrire(page, "Issa"); await page.waitForURL("**/demarrage");
  for (const [i, x] of ["Lire 12 livres", "Pour apprendre", "Finir 12 livres"].entries()) { await expect(page.getByText(`Question ${i + 1} sur 6`)).toBeVisible(); await reponse.fill(x); await suivant.click(); }
  await expect(page.getByText("Question 4 sur 6")).toBeVisible(); await suivant.click(); await expect(page.getByText("Question 5 sur 6")).toBeVisible(); await tousLesJours(page); await suivant.click();
  await page.getByRole("button", { name: "Partir de zéro" }).click(); await page.getByRole("button", { name: "Continuer sans actions" }).click(); await page.getByRole("button", { name: "Valider et commencer" }).click(); await page.waitForURL((u) => u.pathname !== "/demarrage");
  await page.goto("/"); await page.getByRole("link", { name: "Commencer", exact: true }).click(); await page.waitForURL("**/seance/**");
  const ecran = page.getByRole("dialog"), temps = page.getByRole("timer"), adresse = page.url();
  const partir = (cache: boolean) => page.evaluate((c) => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (c ? "hidden" : "visible") }); document.dispatchEvent(new Event("visibilitychange")); }, cache);
  const engager = async () => { await page.getByRole("button", { name: /Mode Extrême/ }).click(); await page.getByRole("button", { name: "Je m'engage" }).click(); await expect(ecran).toBeVisible(); };

  await page.getByRole("button", { name: /Mode Extrême/ }).click(); await expect(page.getByText(/20 au lieu de 10/)).toBeVisible(); await controler(page, "engagement");
  await page.getByRole("button", { name: "Pas maintenant" }).click(); await engager(); await controler(page, "écran du défi");
  // Le bouton retour ne sort pas, et une absence courte est pardonnée.
  await page.goBack().catch(() => {}); await expect(ecran).toBeVisible(); await expect(page).toHaveURL(adresse);
  await partir(true); await page.clock.runFor(6000); await partir(false); await expect(page.getByText(/Te revoilà/)).toBeVisible();
  await partir(true); await page.clock.runFor(11_000); await partir(false);
  await expect(ecran).toHaveCount(0); await expect(page.getByText("Le défi s'arrête là.")).toBeVisible();

  // Abandonner : un appui court ne suffit pas, cinq secondes oui, aussi au clavier.
  await engager(); const sortie = page.getByRole("button", { name: /pour abandonner|Encore/ }); await sortie.focus();
  await page.keyboard.down("Space"); await page.clock.runFor(2000); await page.keyboard.up("Space"); await page.clock.runFor(6000); await expect(ecran).toBeVisible();
  await page.keyboard.down("Space"); await page.clock.runFor(5200); await page.keyboard.up("Space"); await expect(ecran).toHaveCount(0);

  // Fermer l'app plus de dix secondes : perdu aussi.
  await engager(); await page.goto("about:blank"); await page.clock.runFor(12_000); await page.goto(adresse); await expect(page.getByText("Le défi s'arrête là.")).toBeVisible();

  await engager(); await page.clock.runFor(5 * 60_000); await expect(temps).toHaveText(/^0[45]:/); await page.clock.runFor(5 * 60_000 + 1000);
  await expect(page.getByText(/Défi réussi/)).toBeVisible(); await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("+20 points")).toBeVisible(); await expect(page.getByText(/points doublés !/)).toBeVisible();
  await page.goto("/evolution"); await expect(page.getByText(/Mode Extrême : 10/)).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("le parcours : ce qui reste avant la prochaine ceinture, et le chemin complet", async ({ page }) => {
  await entrer(page, "awa"); await page.goto("/");
  const elan = page.getByRole("region", { name: "Ton élan" }); await expect(elan.getByText(/^(Encore .* de missions pour|Plus qu'à valider)/)).toBeVisible();
  await expect(elan.getByRole("listitem").filter({ hasText: "tu es ici" })).toHaveCount(1);
  // Toucher une couleur dit comment la gagner ; la toucher encore referme.
  const noire = elan.getByRole("button", { name: /Ceinture noire/ }); await noire.click(); await expect(noire).toHaveAttribute("aria-expanded", "true");
  await expect(elan.getByRole("heading", { name: "Ceinture noire" })).toBeVisible(); await expect(elan.getByText(/D'abord, les \d+ étapes précédentes/)).toBeVisible(); await expect(elan.getByText(/Prouve que tu sais le faire/)).toBeVisible();
  await controler(page, "fiche d'une ceinture"); await elan.getByRole("button", { name: /Ceinture blanche/ }).click(); await expect(elan.getByText(/tout le monde commence ici/)).toBeVisible();
  await elan.getByRole("button", { name: /Ceinture blanche/ }).click(); await expect(elan.getByText(/Touche une couleur/)).toBeVisible();
  await elan.getByRole("link", { name: "Voir tout mon parcours" }).click(); await page.waitForURL("**/evolution?objectif=*#parcours");
  const chemin = page.locator("#parcours"); await expect(chemin).toBeInViewport(); await expect(chemin.getByText("Le départ")).toBeVisible();
  await expect(chemin.locator('[aria-current="step"]')).toHaveCount(1); await controler(page, "parcours");
});

test("fin de mission : la ceinture avance, puis un rappel se règle en deux touchers", async ({ page }) => {
  const erreurs = surveiller(page);
  // Le navigateur d'essai ne reçoit pas de vraies notifications : on imite seulement sa réponse.
  await imiterNotifications(page);
  await sInscrire(page, "Moussa"); await page.waitForURL("**/demarrage");
  const suivant = page.getByRole("button", { name: /^Continuer/ }), reponse = page.getByRole("textbox", { name: /\?/ });
  for (const [i, x] of ["Réussir mon examen", "Pour travailler", "Avoir 14 sur 20"].entries()) { await expect(page.getByText(`Question ${i + 1} sur 6`)).toBeVisible(); await reponse.fill(x); await suivant.click(); }
  await expect(page.getByText("Question 4 sur 6")).toBeVisible(); await suivant.click(); await expect(page.getByText("Question 5 sur 6")).toBeVisible(); await tousLesJours(page); await suivant.click();
  await page.getByRole("button", { name: /Préparer un examen/ }).click(); await expect(page.getByRole("textbox", { name: "Action 1, étape 1" })).toHaveValue(/Lire et résumer/);
  await suivant.click(); await page.getByRole("button", { name: "Valider et commencer" }).click(); await page.waitForURL((u) => u.pathname !== "/demarrage");
  await page.goto("/"); await page.getByRole("link", { name: "Commencer", exact: true }).click(); await page.waitForURL("**/seance/**");
  await page.getByRole("button", { name: "J'ai terminé" }).click(); await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Journée gagnée !" })).toBeVisible(); await expect(page.getByText("1 jour : ta série démarre")).toBeVisible();
  await expect(page.getByText(/^Plus que .* de missions pour la ceinture/)).toBeVisible(); expect(Number(await page.getByRole("progressbar", { name: /ceinture/ }).getAttribute("aria-valuenow"))).toBeGreaterThan(0);
  await expect(page.getByText(/^Faire une fiche sur ce que j'ai lu/)).toBeVisible();
  const heure = page.getByLabel(/À quelle heure je te rappelle/); await expect(heure).toBeVisible(); await controler(page, "fin de mission");
  await heure.fill("07:15"); await page.getByRole("button", { name: "Me rappeler" }).click(); await expect(page.getByText(/Je te préviens à 07 h 15/)).toBeVisible();
  await page.goto("/rappels"); await expect(page.getByLabel("Heure du rappel")).toHaveValue("07:15");
  expect(erreurs).toEqual([]);
});

test("l'inscription reprend le fuseau horaire du téléphone, et il reste modifiable", async ({ browser, baseURL }) => {
  const page = await (await browser.newContext({ baseURL, timezoneId: "America/Toronto" })).newPage(), erreurs = surveiller(page);
  await page.goto("/inscription"); await expect(page.getByText(/téléphone \(Toronto\)/)).toBeVisible(); await expect(page.getByLabel("Fuseau horaire")).toBeHidden();
  await page.getByText("Changer", { exact: true }).click(); await expect(page.getByLabel("Fuseau horaire")).toHaveValue("America/Toronto"); await controler(page, "fuseau ouvert");
  await sInscrire(page, "Lea"); await page.waitForURL("**/demarrage");
  await page.goto("/profil"); await expect(page.getByLabel("Fuseau horaire")).toHaveValue("America/Toronto");
  expect(erreurs).toEqual([]); await page.context().close();
});

test("après trois semaines d'absence, un seul geste ouvre une petite mission, sans compter le retard", async ({ page, context, baseURL }, info) => {
  test.skip(info.project.name !== "telephone", "la reprise change les données : une seule fois"); test.setTimeout(90_000);
  const erreurs = surveiller(page); await entrer(page, "sam");
  for (const theme of ["clair", "sombre"]) {
    await context.addCookies([{ name: "theme", value: theme, url: baseURL! }]); await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Bon retour, Sam !" })).toBeVisible(); await expect(page.getByText(/missions faites, tes points/)).toBeVisible();
    await expect(page.getByText(/t'attendent|en retard|à rattraper/i).filter({ visible: true })).toHaveCount(0); await expect(page.getByRole("button", { name: /Reprendre avec/ })).toHaveCount(1);
    await page.getByText("Reprendre autrement").click(); await expect(page.getByRole("button", { name: "Décaler la suite" })).toHaveCount(2); await controler(page, `retour (${theme})`);
    await page.goto("/evolution"); await expect(page.getByRole("heading", { level: 1, name: "Ton chemin t'attend" })).toBeVisible(); await controler(page, `évolution après une pause (${theme})`);
  }
  await page.goto("/"); await page.locator("label", { hasText: "Parler anglais" }).click(); await page.getByRole("button", { name: "Reprendre avec 12 minutes" }).click();
  await page.waitForURL("**/seance/**"); await expect(page.getByRole("heading", { level: 1 })).toContainText("12 minutes pour reprendre"); await expect(page.getByText("Parler anglais")).toBeVisible();
  // Une seule mission aujourd'hui, même avec deux objectifs, et plus rien en attente.
  await page.goto("/"); await expect(page.getByRole("heading", { level: 1 })).toContainText(/12.min et/); await expect(page.getByRole("heading", { name: "Ensuite" })).toHaveCount(0); await expect(page.getByText(/t'attend/).filter({ visible: true })).toHaveCount(0);
  expect(erreurs).toEqual([]);
});

test("régler une heure de rappel prépare aussi l'appareil ; sinon l'app dit ce qui manque", async ({ page }) => {
  const erreurs = surveiller(page), manque = page.getByText("Il manque une étape."), carte = page.getByRole("link", { name: /Tes rappels ne peuvent pas encore arriver/ });
  await imiterNotifications(page); await sInscrire(page, "Nadia"); await page.waitForURL("**/demarrage");
  const suivant = page.getByRole("button", { name: /^Continuer/ });
  for (const [i, x] of ["Lire davantage", "Pour le plaisir", "Finir 12 livres"].entries()) { await expect(page.getByText(`Question ${i + 1} sur 6`)).toBeVisible(); await page.getByRole("textbox", { name: /\?/ }).fill(x); await suivant.click(); }
  await expect(page.getByText("Question 4 sur 6")).toBeVisible(); await suivant.click(); await expect(page.getByText("Question 5 sur 6")).toBeVisible(); await suivant.click();
  await page.getByRole("button", { name: /Lire davantage/ }).click(); await suivant.click(); await page.getByRole("button", { name: "Valider et commencer" }).click(); await page.waitForURL((u) => u.pathname !== "/demarrage");
  await page.goto("/"); await expect(carte).toHaveCount(0);
  // La personne refuse : l'heure est gardée, et l'app ne fait pas croire que tout est prêt.
  await page.evaluate(() => sessionStorage.setItem("reponse", "denied")); await page.goto("/rappels"); await expect(page.getByRole("button", { name: "Activer les rappels" })).toBeVisible();
  await page.getByRole("button", { name: "Activer", exact: true }).click(); await expect(page.getByText(/Ton heure est gardée, mais rien ne peut encore arriver/)).toBeVisible(); await expect(manque).toBeVisible(); await controler(page, "rappel sans appareil");
  await page.goto("/"); await expect(carte).toBeVisible(); await controler(page, "accueil sans appareil"); await carte.click(); await page.waitForURL("**/rappels");
  // Elle accepte : un seul toucher suffit, et les avertissements disparaissent.
  await page.evaluate(() => sessionStorage.removeItem("reponse")); await page.reload(); await page.getByLabel("Heure du rappel").fill("07:30"); await page.getByRole("button", { name: "Changer" }).click();
  await expect(page.getByText("Rappel à 07 h 30.")).toBeVisible(); await expect(page.getByText("Les rappels sont activés ici.")).toBeVisible(); await expect(manque).toHaveCount(0);
  await page.goto("/"); await expect(page.locator("h1")).toBeVisible(); await expect(carte).toHaveCount(0);
  // Coupés ici : l'app le redit.
  await page.goto("/rappels"); await page.getByRole("button", { name: "Couper sur cet appareil" }).click(); await expect(manque).toBeVisible();
  // Sur iPhone, hors de l'écran d'accueil, aucun rappel n'est possible : l'app donne la marche à suivre.
  const iphone = await page.context().newPage(); await iphone.addInitScript(() => Object.defineProperty(navigator, "userAgent", { get: () => "iPhone" }));
  await iphone.goto("/rappels"); await expect(iphone.getByText("Choisis « Sur l'écran d'accueil ».")).toBeVisible(); await expect(iphone.getByText("Il manque une étape.")).toBeVisible(); await controler(iphone, "rappels sur iPhone");
  await iphone.getByLabel("Heure du rappel").fill("09:00"); await iphone.getByRole("button", { name: "Changer" }).click(); await expect(iphone.getByText(/Ton heure est gardée, mais rien ne peut encore arriver/)).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("la série compte tous les objectifs : en commencer un nouveau ne remet pas le compteur à zéro", async ({ page }) => {
  const erreurs = surveiller(page); await entrer(page, "awa"); await page.goto("/");
  await expect(page.getByRole("heading", { name: "jours actifs de suite" })).toBeVisible(); await expect(page.getByText("Ta série commence ici")).toHaveCount(0);
  const n = Number(await page.getByRole("region", { name: "Ton élan" }).getByText(/^\d+$/).first().innerText()); expect(n).toBeGreaterThan(20);
  expect(erreurs).toEqual([]);
});

test("dire « difficile » en fin de séance allège la prochaine mission, seulement si on accepte", async ({ page, isMobile }) => {
  const erreurs = surveiller(page); await sInscrire(page, "Rama"); await page.waitForURL("**/demarrage");
  const suivant = page.getByRole("button", { name: /^Continuer/ });
  for (const [i, x] of ["Lire davantage", "Pour le plaisir", "Finir 12 livres"].entries()) { await expect(page.getByText(`Question ${i + 1} sur 6`)).toBeVisible(); await page.getByRole("textbox", { name: /\?/ }).fill(x); await suivant.click(); }
  await expect(page.getByText("Question 4 sur 6")).toBeVisible(); await suivant.click(); await expect(page.getByText("Question 5 sur 6")).toBeVisible(); await tousLesJours(page); await suivant.click();
  await page.getByRole("button", { name: /Lire davantage/ }).click(); await suivant.click(); await page.getByRole("button", { name: "Valider et commencer" }).click(); await page.waitForURL((u) => u.pathname !== "/demarrage");
  await page.goto("/"); await page.getByRole("link", { name: "Commencer", exact: true }).click(); await page.waitForURL("**/seance/**");
  const gong = page.getByRole("button", { name: /Gong à la fin/ }); await gong.scrollIntoViewIfNeeded(); await gong.click({ timeout: 3000 }); await expect(gong).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "J'ai terminé" }).click(); await page.getByText("Difficile", { exact: true }).click(); await expect(page.getByRole("radio", { name: "Difficile" })).toBeChecked(); await controler(page, "fin de séance");
  await page.getByRole("button", { name: "Enregistrer" }).click(); const regler = page.getByRole("button", { name: /^Passer de/ }); await expect(regler).toBeVisible(); await controler(page, "réglage proposé");
  const [avant, apres] = (await regler.innerText()).match(/\d+/g)!.map(Number); expect(apres).toBeLessThan(avant);
  await regler.click(); await expect(page.getByText(`durera ${apres}`, { exact: false })).toBeVisible();
  // Relu depuis la base. Sur ordinateur, la vue du mois garde les durées hors de l'écran.
  await page.goto("/calendrier"); await expect(page.getByRole("listitem", { includeHidden: true }).filter({ hasText: "Lire au calme" }).filter({ hasText: new RegExp(`${apres}.min`) }).first()).toBeAttached();
  if (isMobile) { await page.goto("/"); await expect(page.getByRole("button", { name: /^Voir mes/ })).toHaveCount(0); }
  expect(erreurs).toEqual([]);
});

test("l'accueil d'une personne active reste court sur téléphone, et rien ne disparaît", async ({ page }) => {
  await entrer(page, "awa"); await page.goto("/"); const grand = page.viewportSize()!.width >= 1024, projets = page.getByRole("heading", { name: "Mes projets" }), voir = page.getByRole("button", { name: "Voir mes projets et mes ceintures" });
  if (grand) { await expect(projets).toBeVisible(); await expect(voir).toBeHidden(); return; }
  // Le nombre de missions et de retards change avec le jour de la semaine : on compare surtout l'accueil replié à l'accueil déplié.
  const hauteur = () => page.evaluate(async () => { let h = 0, stable = 0; while (stable < 5) { await new Promise((ok) => setTimeout(ok, 100)); const n = document.documentElement.scrollHeight; stable = n === h ? stable + 1 : 0; h = n; } return h; }); await expect(voir).toBeVisible(); const court = await hauteur(); expect(court, "hauteur de l'accueil").toBeLessThan(2800);
  await expect(projets).toBeHidden(); await voir.click(); await expect(projets).toBeVisible(); await expect(page.getByRole("heading", { name: "Mes ceintures" })).toBeVisible(); expect(await hauteur() - court, "hauteur gagnée").toBeGreaterThan(500); await controler(page, "accueil déplié");
});

test("bilan « Trop dur » : la semaine s'allège d'un geste, et ne se propose pas deux fois", async ({ page }) => {
  const erreurs = surveiller(page); await sInscrire(page, "Oumar"); await page.waitForURL("**/demarrage");
  const suivant = page.getByRole("button", { name: /^Continuer/ });
  for (const [i, x] of ["Lire davantage", "Pour le plaisir", "Finir 12 livres"].entries()) { await expect(page.getByText(`Question ${i + 1} sur 6`)).toBeVisible(); await page.getByRole("textbox", { name: /\?/ }).fill(x); await suivant.click(); }
  await expect(page.getByText("Question 4 sur 6")).toBeVisible(); await suivant.click(); await expect(page.getByText("Question 5 sur 6")).toBeVisible(); await tousLesJours(page); await suivant.click();
  await page.getByRole("button", { name: /Lire davantage/ }).click(); await suivant.click(); await page.getByRole("button", { name: "Valider et commencer" }).click(); await page.waitForURL((u) => u.pathname !== "/demarrage");
  await page.goto("/bilan"); await page.getByText("Trop dur", { exact: true }).click(); await page.getByRole("button", { name: "Enregistrer mon bilan" }).click();
  const alleger = page.getByRole("button", { name: /^Alléger ma semaine/ }); await expect(alleger).toBeVisible(); await controler(page, "bilan trop dur");
  await alleger.click(); await expect(page.getByText(/^C'est réglé\./)).toBeVisible(); await expect(alleger).toHaveCount(0); await controler(page, "semaine allégée");
  await page.reload(); await expect(page.getByText(/^Changer le rythme pour toujours/)).toBeVisible(); await expect(alleger).toHaveCount(0);
  await page.goto("/calendrier"); await expect(page.getByRole("listitem", { includeHidden: true }).filter({ hasText: "Lire au calme" }).filter({ hasText: /20.min/ }).first()).toBeAttached();
  expect(erreurs).toEqual([]);
});

test("sur téléphone, le calendrier de la semaine s'ouvre sur aujourd'hui", async ({ page }) => {
  await entrer(page, "awa"); await page.goto("/calendrier"); if (page.viewportSize()!.width >= 1024) return;
  await expect(page.getByRole("heading", { level: 3 }).filter({ visible: true }).first()).toContainText("aujourd'hui"); await controler(page, "calendrier de la semaine");
  const passes = page.getByText(/^Jours passés/); if (await passes.count()) { await passes.click(); await expect(page.getByRole("heading", { level: 3 }).filter({ visible: true }).first()).not.toContainText("aujourd'hui"); }
});

test("carnet : une note revient à la séance suivante, se retrouve, se corrige et s'efface", async ({ page, browser }) => {
  const erreurs = surveiller(page); await sInscrire(page, "Kadi"); await page.waitForURL("**/demarrage");
  const suivant = page.getByRole("button", { name: /^Continuer/ });
  for (const [i, x] of ["Lire davantage", "Pour le plaisir", "Finir 12 livres"].entries()) { await expect(page.getByText(`Question ${i + 1} sur 6`)).toBeVisible(); await page.getByRole("textbox", { name: /\?/ }).fill(x); await suivant.click(); }
  await expect(page.getByText("Question 4 sur 6")).toBeVisible(); await suivant.click(); await expect(page.getByText("Question 5 sur 6")).toBeVisible(); await tousLesJours(page); await suivant.click();
  await page.getByRole("button", { name: /Lire davantage/ }).click(); await suivant.click(); await page.getByRole("button", { name: "Valider et commencer" }).click(); await page.waitForURL((u) => u.pathname !== "/demarrage");
  await page.goto("/carnet"); await expect(page.getByText("Ta première note s'affichera ici")).toBeVisible();
  await page.goto("/"); await page.getByRole("link", { name: "Commencer", exact: true }).click(); await page.waitForURL("**/seance/**"); await expect(page.getByText("La dernière fois, tu as noté")).toHaveCount(0);
  await page.getByRole("button", { name: "J'ai terminé" }).click(); await page.getByLabel(/Ce que j'ai appris/).fill("Arrêt page 12. Reprendre au dialogue."); await page.getByRole("button", { name: "Enregistrer" }).click(); await expect(page.getByRole("heading", { name: "Journée gagnée !" })).toBeVisible();

  await page.goto("/objectifs"); await page.getByText("Lire davantage").click(); await page.waitForURL(/objectifs\/[0-9a-f-]{36}$/); await page.getByRole("link", { name: /Lire au calme/ }).first().click(); await page.waitForURL("**/seance/**");
  const reprise = page.getByRole("region", { name: "La dernière fois, tu as noté" }); await expect(reprise.getByText("Arrêt page 12. Reprendre au dialogue.")).toBeVisible(); await controler(page, "séance avec la dernière note");
  await reprise.getByRole("link", { name: "Mon carnet" }).click(); await page.waitForURL("**/carnet"); await expect(page.getByText("1 note", { exact: true })).toBeVisible(); await controler(page, "carnet");

  const autre = await (await browser.newContext()).newPage(); await entrer(autre, "koffi"); await autre.goto("/carnet"); await expect(autre.locator("h1")).toHaveText("Mon carnet"); expect(await autre.content()).not.toContain("Arrêt page 12"); await autre.context().close();

  await page.getByRole("button", { name: /^Modifier/ }).click(); await page.getByLabel("Ma note").fill("Arrêt page 15."); await controler(page, "note à corriger"); await page.getByRole("button", { name: "Enregistrer la note" }).click();
  await expect(page.getByLabel("Ma note")).toHaveCount(0); await page.reload(); await expect(page.getByText("Arrêt page 15.")).toBeVisible();
  await page.getByRole("button", { name: /^Modifier/ }).click(); await page.getByLabel("Ma note").fill(" "); await page.getByRole("button", { name: "Effacer la note" }).click(); await expect(page.getByText("Ta première note s'affichera ici")).toBeVisible();
  expect(erreurs).toEqual([]);
});

test("glisser pour supprimer : seulement ce qui est en pause ou fini, et jamais sans confirmation", async ({ page, hasTouch, browser }) => {
  const erreurs = surveiller(page); await sInscrire(page, "Nafi"); await page.waitForURL("**/demarrage");
  const cdp = await page.context().newCDPSession(page), bouton = (n: string) => page.getByRole("button", { name: `Supprimer : ${n}` }), groupe = (n: string) => page.getByRole("group", { name: `Supprimer : ${n}` });
  // Un vrai doigt : appuyer, glisser par petits pas, lâcher.
  const glisser = async (n: string, dx: number, dy = 0) => { const r = (await page.getByText(n, { exact: true }).first().boundingBox())!, x = r.x + Math.min(r.width, 120), y = r.y + r.height / 2; await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }] }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); };
  const ouvrir = async (n: string) => { if (hasTouch) await glisser(n, -115); else await bouton(n).click(); await expect(groupe(n)).toBeVisible(); };

  // Un projet : actif, il ne se supprime pas depuis la liste ; en pause, si.
  await page.goto("/projets/nouveau"); await page.getByLabel("Nom du projet").fill("Vieux projet"); await page.getByRole("button", { name: "Créer le projet" }).click(); await page.waitForURL(/projets\/[0-9a-f-]{36}$/); const adresse = page.url();
  await page.getByLabel("Quoi faire ?").fill("Ranger"); await page.getByRole("button", { name: "Ajouter la tâche" }).click(); await expect(page.getByText("Tâches terminées : 0 sur 1")).toBeVisible();
  await page.goto("/projets"); await expect(page.getByText("Vieux projet")).toBeVisible(); await expect(bouton("Vieux projet")).toHaveCount(0);
  // Toutes les tâches faites : il se supprime, même sans changer son statut. Une tâche rouverte : plus maintenant.
  await page.goto(adresse); await page.getByRole("button", { name: "Terminer : Ranger" }).click(); await expect(page.getByText("Toutes les tâches sont faites.", { exact: false })).toBeVisible(); await controler(page, "projet à terminer");
  await page.goto("/projets"); await expect(page.getByRole("heading", { name: "Actifs" })).toBeVisible(); await ouvrir("Vieux projet"); await page.getByRole("button", { name: "Garder" }).click();
  const vieille = await page.context().newPage(); await vieille.goto("/projets"); await vieille.getByRole("button", { name: "Supprimer : Vieux projet" }).click();
  await page.goto(adresse); await page.getByText("Terminées (1)").click(); await page.getByRole("button", { name: "Rouvrir : Ranger" }).click(); await expect(page.getByText("Tâches terminées : 0 sur 1")).toBeVisible();
  await vieille.getByRole("button", { name: "Oui, supprimer" }).click(); await expect(vieille.getByText(/Ce projet est en cours/)).toBeVisible(); await vieille.close();
  // Les boutons de la page du projet : terminer, rouvrir, mettre en pause.
  await page.getByRole("button", { name: "Terminer le projet" }).click(); await page.getByRole("button", { name: "Rouvrir le projet" }).click(); await page.getByRole("button", { name: "Mettre en pause" }).click(); await expect(page.getByRole("button", { name: "Reprendre le projet" })).toBeVisible(); await controler(page, "projet en pause");
  await page.goto("/projets"); await expect(page.getByRole("heading", { name: "En pause" })).toBeVisible(); await expect(bouton("Vieux projet")).toBeVisible(); await controler(page, "projets à glisser");
  if (hasTouch) { await glisser("Vieux projet", -50); await expect(bouton("Vieux projet")).toBeVisible(); await expect(groupe("Vieux projet")).toHaveCount(0); await expect(page).toHaveURL(/\/projets$/); await glisser("Vieux projet", 0, -60); await expect(groupe("Vieux projet")).toHaveCount(0); }
  await ouvrir("Vieux projet"); await expect(page.getByText(/Sa tâche sera effacée/)).toBeVisible(); await controler(page, "confirmer la suppression");
  await page.getByRole("button", { name: "Garder" }).click(); await expect(bouton("Vieux projet")).toBeFocused(); await page.reload(); await expect(page.getByText("Vieux projet")).toBeVisible();
  await ouvrir("Vieux projet"); await page.getByRole("button", { name: "Oui, supprimer" }).click(); await expect(page.getByText("« Vieux projet » est supprimé.")).toBeFocused(); await expect(bouton("Vieux projet")).toHaveCount(0);
  await page.goto(adresse); await expect(page.getByText("Cette page n'existe pas")).toBeVisible();

  // Un objectif : même geste, et la page de l'objectif disparaît aussi.
  const suivant = page.getByRole("button", { name: /^Continuer/ }); await page.goto("/demarrage");
  for (const [i, x] of ["Lire davantage", "Pour le plaisir", "Finir 12 livres"].entries()) { await expect(page.getByText(`Question ${i + 1} sur 6`)).toBeVisible(); await page.getByRole("textbox", { name: /\?/ }).fill(x); await suivant.click(); }
  await expect(page.getByText("Question 4 sur 6")).toBeVisible(); await suivant.click(); await expect(page.getByText("Question 5 sur 6")).toBeVisible(); await suivant.click();
  await page.getByRole("button", { name: /Lire davantage/ }).click(); await suivant.click(); await page.getByRole("button", { name: "Valider et commencer" }).click(); await page.waitForURL((u) => u.pathname !== "/demarrage");
  await page.goto("/objectifs"); await expect(bouton("Lire davantage")).toHaveCount(0); await page.getByText("Lire davantage").click(); await page.waitForURL(/objectifs\/[0-9a-f-]{36}$/); const fiche = page.url();
  await page.getByRole("button", { name: "Mettre en pause" }).click(); await expect(page.getByText("Cet objectif est en pause.", { exact: false })).toBeVisible();
  await page.goto("/objectifs"); await expect(bouton("Lire davantage")).toBeVisible(); await controler(page, "objectifs à glisser"); await ouvrir("Lire davantage"); await expect(page.getByText(/tes notes, tes points et ta ceinture/)).toBeVisible();
  await page.getByRole("button", { name: "Oui, supprimer" }).click(); await expect(page.getByText("« Lire davantage » est supprimé.")).toBeVisible(); await page.goto(fiche); await expect(page.getByText("Cette page n'existe pas")).toBeVisible();

  // Dans une équipe, une personne qui ne fait que lire ne voit aucun bouton de suppression.
  const autre = await (await browser.newContext()).newPage(); await entrer(autre, "koffi"); await autre.goto("/projets"); await expect(autre.locator("h1")).toHaveText("Mes projets"); await expect(autre.getByRole("button", { name: /^Supprimer :/ })).toHaveCount(0); await autre.context().close();
  expect(erreurs).toEqual([]);
});
