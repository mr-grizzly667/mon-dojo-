// npm run cle-rappels : crée la clé privée des notifications dans .env.local, sans l'afficher.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import * as webpush from "web-push";

const f = ".env.local", texte = existsSync(f) ? readFileSync(f, "utf8") : "";
if (/^VAPID_PRIVATE_KEY=\S+/m.test(texte)) console.log("Une clé existe déjà dans .env.local. Je n'y touche pas : la changer couperait tous les rappels.");
else {
  const ligne = `VAPID_PRIVATE_KEY=${webpush.generateVAPIDKeys().privateKey}`;
  writeFileSync(f, /^VAPID_PRIVATE_KEY=/m.test(texte) ? texte.replace(/^VAPID_PRIVATE_KEY=.*$/m, ligne) : `${texte.replace(/\n?$/, "\n")}${ligne}\n`);
  console.log("Clé créée dans .env.local. Copie cette ligne dans Vercel. Ne la partage avec personne.");
}
