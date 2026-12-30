// npm run essai : lance l'app sur une base jetable, avec deux personnes et plusieurs semaines d'activité.
// Comptes : awa@exemple.test et koffi@exemple.test, mot de passe essai-dojo-1. Tout disparaît à l'arrêt.
import { spawn } from "node:child_process";
import { demarrerEmulateur } from "./emulateur.mjs";

const jour = (n) => { const d = new Date(); d.setUTCHours(12, 0, 0, 0); d.setUTCDate(d.getUTCDate() + n); return d; };
const iso = (n) => jour(n).toISOString().slice(0, 10);

async function preparer(db, hacher) {
  const un = async (s, p) => (await db.query(s, p)).rows[0];
  const personne = async (prenom, email) => (await un("insert into auth.users (email, mot_de_passe, raw_user_meta_data) values ($1, $2, $3) returning id", [email, hacher("essai-dojo-1"), JSON.stringify({ prenom })])).id;
  const { couleur } = await un("select couleur from public.templates limit 1");
  async function objectif(qui, { nom, etapes, de, a, fait, fini, cible = null }) {
    const g = (await un("insert into goals (user_id, nom, icone, couleur, resultat, date_cible, suivi) values ($1, $2, '🎯', $3, 'Un résultat clair', $4, 'tache') returning id", [qui, nom, couleur, cible])).id;
    await db.query("insert into goal_private values ($1, $2, 'Ma raison privée')", [g, qui]);
    for (const j of [1, 3, 5, 6]) await db.query("insert into goal_schedule values ($1, $2, $3, 30)", [g, qui, j]);
    const ids = [];
    for (let i = 0; i < etapes; i++) ids.push((await un("insert into steps (goal_id, user_id, position, titre, critere, validee_le) values ($1, $2, $3, $4, 'Je sais le refaire sans aide', $5) returning id", [g, qui, i, `Étape ${i + 1}`, fini ? new Date() : null])).id);
    const jours = Array.from({ length: a - de + 1 }, (_, i) => de + i).filter((n) => [1, 3, 5, 6].includes(jour(n).getUTCDay()));
    for (const [i, n] of jours.entries()) {
      const f = fait(n);
      const m = (await un("insert into missions (goal_id, user_id, step_id, date, position, titre, minutes, statut, faite_date) values ($1, $2, $3, $4, $5, $6, 30, $7, $8) returning id", [g, qui, ids[Math.floor((i * etapes) / jours.length)], iso(n), i, `Mission ${i + 1}`, f ? "faite" : "a_faire", f ? iso(n) : null])).id;
      if (f) await db.query("insert into sessions (mission_id, goal_id, user_id, date, minutes) values ($1, $2, $3, $4, $5)", [m, g, qui, iso(n), 20 + ((i * 7) % 45)]);
    }
    if (fini) await db.query("update goals set statut = 'atteint' where id = $1", [g]);
    return g;
  }
  const awa = await personne("Awa", "awa@exemple.test"), koffi = await personne("Koffi", "koffi@exemple.test");
  await objectif(awa, { nom: "Apprendre à programmer en JavaScript", etapes: 3, de: -56, a: 45, fait: (n) => n < 0 && n !== -5, cible: iso(30) });
  await objectif(awa, { nom: "Préparer le concours d'entrée à la grande école de commerce de la sous-région avant la rentrée", etapes: 7, de: 0, a: 60, fait: () => false });
  await objectif(awa, { nom: "Courir 5 km", etapes: 2, de: -40, a: -3, fait: () => true, fini: true });
  await objectif(koffi, { nom: "Parler anglais au travail", etapes: 4, de: -30, a: 60, fait: (n) => n < -2 });
}

const base = await demarrerEmulateur({ port: 54321, preparer });
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", "3000", "-H", "localhost"], {
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "demo", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" },
});
const fin = async () => { app.kill(); await base.fermer(); process.exit(); };
process.on("SIGINT", fin); process.on("SIGTERM", fin); app.on("exit", fin);
