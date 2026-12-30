"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Binôme s'ajoutera ici à l'étape e.
const LIENS = [["/", "Aujourd'hui"], ["/objectifs", "Objectifs"], ["/evolution", "Évolution"], ["/profil", "Profil"]] as const;

export function Navigation() {
  const chemin = usePathname();
  return (
    <nav aria-label="Menu principal" className="fixed inset-x-0 bottom-0 z-10 border-t border-trait bg-carte pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-lg">
        {LIENS.map(([href, nom]) => {
          const ici = href === "/" ? chemin === "/" : chemin.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link href={href} aria-current={ici ? "page" : undefined}
                className={`flex min-h-14 items-center justify-center border-t-4 text-sm ${ici ? "border-indigo font-extrabold text-indigo" : "border-transparent text-doux"}`}>{nom}</Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
