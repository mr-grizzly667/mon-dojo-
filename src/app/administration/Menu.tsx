"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LIENS = [["", "Résumé"], ["/personnes", "Personnes"], ["/equipes", "Équipes"], ["/offres", "Offres et réglages"], ["/signalements", "Signalements"], ["/journal", "Journal"]] as const;
export function Menu() {
  const ici = usePathname().replace("/administration", "");
  return (
    <nav aria-label="Administration"><ul className="flex flex-wrap gap-2">{LIENS.map(([h, nom]) => {
      const actif = h ? ici.startsWith(h) : !ici;
      return <li key={h}><Link href={`/administration${h}`} aria-current={actif ? "page" : undefined} className={`flex min-h-11 items-center rounded-2xl border px-4 ${actif ? "border-vent bg-vent font-bold text-sur" : "border-doux bg-plein"}`}>{nom}</Link></li>;
    })}</ul></nav>
  );
}
