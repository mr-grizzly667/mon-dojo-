// npm run essai : lance l'app sur une base jetable, avec deux personnes et plusieurs semaines d'activité.
// Comptes : awa@exemple.test, koffi@exemple.test, ama@exemple.test (administration) et sam@exemple.test (de retour après trois semaines), mot de passe essai-dojo-1.
// Le code du téléphone se calcule avec codeTotp (dev/emulateur.mjs) à partir de la clé affichée. Tout disparaît à l'arrêt.
import { spawn } from "node:child_process";
import { demarrerEmulateur } from "./emulateur.mjs";
import { demarrerFausseIA } from "./fausse-ia.mjs";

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
  const awa = await personne("Awa", "awa@exemple.test"), koffi = await personne("Koffi", "koffi@exemple.test"), chef = await personne("Ama", "ama@exemple.test");
  await db.query("insert into admins (user_id) values ($1)", [chef]);
  // Mode Extrême : ici seulement, le temps est déjà passé pour la base. La vraie règle est vérifiée dans tests/defi.test.ts.
  await db.query("alter table challenges alter column debut set default now() - interval '3 hours'");
  await objectif(awa, { nom: "Apprendre à programmer en JavaScript", etapes: 3, de: -56, a: 45, fait: (n) => n < 0 && n !== -5, cible: iso(30) });
  await objectif(awa, { nom: "Préparer le concours d'entrée à la grande école de commerce de la sous-région avant la rentrée", etapes: 7, de: 0, a: 60, fait: () => false });
  await objectif(awa, { nom: "Courir 5 km", etapes: 2, de: -40, a: -3, fait: () => true, fini: true });
  // Un projet perso en danger, et un projet d'équipe que Koffi peut seulement lire.
  const espace = async (qui) => (await un("select id from workspaces where personnel_de = $1", [qui])).id;
  const projet = async (qui, ou, nom, fin) => (await un("insert into projects (workspace_id, proprietaire_id, nom, icone, echeance) values ($1, $2, $3, '📁', $4) returning id", [ou, qui, nom, fin])).id;
  const tache = (qui, ou, p, titre, plus = {}) => { const o = { project_id: p, workspace_id: ou, responsable_id: qui, titre, ...plus }, c = Object.keys(o); return db.query(`insert into tasks (${c}) values (${c.map((_, i) => `$${i + 1}`)})`, Object.values(o)); };
  const chezAwa = await espace(awa), site = await projet(awa, chezAwa, "Refaire mon site", iso(4));
  await tache(awa, chezAwa, site, "Écrire la page d'accueil", { priorite: "urgente", echeance: iso(1), minutes_estimees: 90 });
  await tache(awa, chezAwa, site, "Choisir les photos", { echeance: iso(-2) });
  await tache(awa, chezAwa, site, "Vérifier les liens");
  const equipe = (await un("insert into workspaces (nom) values ('Club') returning id")).id;
  await db.query("insert into workspace_members (workspace_id, user_id, role) values ($1, $2, 'proprietaire'), ($1, $3, 'lecteur')", [equipe, awa, koffi]);
  const fete = await projet(awa, equipe, "Fête du club", iso(20));
  await tache(awa, equipe, fete, "Réserver la salle", { echeance: iso(6) });
  await objectif(koffi, { nom: "Parler anglais au travail", etapes: 4, de: -30, a: 60, fait: (n) => n < -2 });
  const sam = await personne("Sam", "sam@exemple.test");
  await objectif(sam, { nom: "Apprendre à programmer", etapes: 3, de: -50, a: 40, fait: (n) => n < -21 });
  await objectif(sam, { nom: "Parler anglais", etapes: 3, de: -50, a: 40, fait: (n) => n < -28 });
}

const ia = await demarrerFausseIA(54322); // jamais la vraie : aucun coût pendant les essais
const base = await demarrerEmulateur({ port: 54321, preparer });
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", process.env.PROD ? "start" : "dev", "-p", "3000", "-H", "localhost"], {
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "demo", NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
    ANTHROPIC_API_KEY: process.env.SANS_IA ? "" : "essai", ANTHROPIC_BASE_URL: "http://127.0.0.1:54322" },
});
const fin = async () => { app.kill(); ia.close(); await base.fermer(); process.exit(); };
process.on("SIGINT", fin); process.on("SIGTERM", fin); app.on("exit", fin);
