import type { Metadata } from "next";
import Link from "next/link";
import { nonLus } from "@/server/lecture";
import { nombreAvis } from "@/server/lecture-equipes";
import { accesAdmin, monOffre } from "@/server/lecture-offre";

export const metadata: Metadata = { title: "Plus" };

const GROUPES = [
  ["Chaque jour", [
    ["/notifications", "Notifications", "Échéances, événements et équipes"],
    ["/assistant", "Sensei Kaze", "Tes priorités, tes retards et des conseils"],
    ["/calendrier", "Calendrier", "Missions, tâches et événements, jour par jour"],
    ["/concentration", "Concentration", "Un minuteur libre, sans mission"],
    ["/carnet", "Mon carnet", "Ce que tu as appris, à relire"],
    ["/bilan", "Bilan de la semaine", "Voir ce qui a marché"],
  ]],
  ["À plusieurs", [
    ["/binome", "Binôme", "Avancer à deux et s'encourager"],
    ["/equipes", "Équipes", "Partager des projets à plusieurs"],
  ]],
  ["Mon compte", [
    ["/rappels", "Rappels", "Choisir ce qui te prévient, et quand"],
    ["/profil", "Profil", "Prénom, apparence et données"],
    ["/offre", "Mon offre", "Ce que ton offre permet"],
    ["/securite", "Sécurité du compte", "Mot de passe et activité récente"],
  ]],
] as const;
const ADMIN = ["/administration", "Administration", "Personnes, offres et signalements"] as const;

export default async function Plus() {
  const [courrier, avis, m, admin] = await Promise.all([nonLus(), nombreAvis(), monOffre(), accesAdmin()]);
  return (
    <>
      <h1>Plus</h1>
      {GROUPES.map(([titre, liens], i) => <section key={titre} className="flex flex-col gap-2"><h2>{titre}</h2><ul className="carte divide-y divide-trait py-1">{[...liens, ...(i === 2 && admin !== "non" ? [ADMIN] : [])].map(([href, nom, aide]) => (
        <li key={href}><Link href={href} className="flex min-h-16 items-center gap-3 py-3">
          <span className="min-w-0 flex-1"><strong className="block">{nom}</strong><span className="text-sm text-doux">{href === "/binome" && courrier ? <span className="font-bold text-vent">{courrier.prenom} t'a écrit</span> : href === "/notifications" && avis ? <span className="font-bold text-vent">{avis > 1 ? `${avis} nouvelles` : "1 nouvelle"}</span> : href === "/offre" ? m.offre.nom : aide}</span></span>
          <span aria-hidden="true" className="text-doux">→</span></Link></li>))}</ul></section>)}
    </>
  );
}
