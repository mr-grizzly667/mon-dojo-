import type { Metadata } from "next";
import Link from "next/link";
import { nonLus } from "@/server/lecture";

export const metadata: Metadata = { title: "Plus" };

const LIENS = [
  ["/calendrier", "Calendrier", "Missions, tâches et événements, jour par jour"],
  ["/concentration", "Concentration", "Un minuteur libre, sans mission"],
  ["/binome", "Binôme", "Avancer à deux et s'encourager"],
  ["/rappels", "Rappels", "Choisir l'heure de chaque objectif"],
  ["/bilan", "Bilan de la semaine", "Voir ce qui a marché"],
  ["/profil", "Profil", "Prénom, apparence et données"],
  ["/securite", "Sécurité du compte", "Mot de passe et activité récente"],
] as const;

export default async function Plus() {
  const courrier = await nonLus();
  return (
    <>
      <h1>Plus</h1>
      <ul className="carte divide-y divide-trait py-1">{LIENS.map(([href, nom, aide]) => (
        <li key={href}><Link href={href} className="flex min-h-16 items-center gap-3 py-3">
          <span className="min-w-0 flex-1"><strong className="block">{nom}</strong><span className="text-sm text-doux">{href === "/binome" && courrier ? <span className="font-bold text-vent">{courrier.prenom} t'a écrit</span> : aide}</span></span>
          <span aria-hidden="true" className="text-doux">→</span></Link></li>))}</ul>
    </>
  );
}
