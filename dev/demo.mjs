// npm run demo : lance l'app avec une base locale, sans compte Supabase.
import { spawn } from "node:child_process";
import { demarrerEmulateur } from "./emulateur.mjs";

const port = process.env.PORT ?? "3000";
const base = await demarrerEmulateur({ dossier: "./.demo", port: 54321 });
console.log("Mode démo : les données restent dans le dossier .demo de cet ordinateur.");
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-p", port, "-H", "localhost"], {
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "demo", NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`,
    ANTHROPIC_API_KEY: "", ANTHROPIC_BASE_URL: "" },
});
const fin = async () => { app.kill(); await base.fermer(); process.exit(); };
process.on("SIGINT", fin); process.on("SIGTERM", fin); app.on("exit", fin);
