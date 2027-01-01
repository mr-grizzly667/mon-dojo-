"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Le téléphone montre cinq entrées et range le reste dans « Plus ». Le grand écran montre tout.
const LIENS = [
  ["/", "Aujourd'hui", "M4 11 12 4l8 7v9h-5.5v-6h-5v6H4Z"],
  ["/calendrier", "Calendrier", "M5 6.500h14v13H5ZM5 10.500h14M9 4v4M15 4v4"],
  ["/projets", "Projets", "M4 6.500h6l2 2.500h8v10H4Z"],
  ["/objectifs", "Objectifs", "M12 4a8 8 0 1 0 8 8M12 8.5a3.5 3.5 0 1 0 3.5 3.5M12 12l7.5-7.5M16 4.5V8h3.5"],
  ["/concentration", "Concentration", "M12 6.500a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM12 10v3.500l2.500 1.500M10 3.500h4"],
  ["/evolution", "Évolution", "M4 20h16M6.5 16v-3.5M12 16V9M17.5 16V4.5"],
  ["/binome", "Binôme", "M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 19c0-3 2.400-5 5.500-5s5.500 2 5.500 5M15.500 5.300a3 3 0 0 1 0 5.400M17 14.300c2.400.6 4 2.300 4 4.700"],
  ["/notifications", "Notifications", "M6.500 16.500V11a5.500 5.500 0 0 1 11 0v5.500l1.500 1.500H5ZM10 20.500h4"],
  ["/assistant", "Sensei", "M5 6h14v10h-7l-4 3.500V16H5ZM9 11h.01M12 11h.01M15 11h.01"],
  ["/profil", "Profil", "M12 11.500a3.700 3.700 0 1 0 0-7.500 3.700 3.700 0 0 0 0 7.500ZM4.500 20c.6-3.600 3.600-5.500 7.500-5.500s6.900 1.900 7.500 5.500"],
  ["/plus", "Plus", "M4.500 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M17.500 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0"],
] as const;
const GRAND = 10, PETIT = [0, 2, 3, 5, 10], DANS_PLUS = ["/plus", "/assistant", "/notifications", "/calendrier", "/concentration", "/binome", "/profil", "/rappels", "/securite", "/bilan", "/carnet", "/offre"];

let dernier = 0;
/** Compte les notifications en arrière-plan : le menu ne ralentit jamais une page. */
function useAvis(chemin: string) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const compter = async () => {
      dernier = Date.now();
      try { const r = await fetch("/api/avis"); if (r.ok && !r.redirected) setN((await r.json()).n); } catch { /* hors ligne : on garde l'ancien nombre */ }
    };
    const siVieux = () => { if (document.visibilityState === "visible" && Date.now() - dernier > 20_000) compter(); };
    siVieux();
    window.addEventListener("avis", compter); document.addEventListener("visibilitychange", siVieux);
    return () => { window.removeEventListener("avis", compter); document.removeEventListener("visibilitychange", siVieux); };
  }, [chemin]);
  return n;
}

export function Navigation() {
  const chemin = usePathname(), avis = useAvis(chemin);
  const ici = chemin.startsWith("/statistiques") ? "/evolution" : chemin.startsWith("/equipes") ? "/projets" : chemin;
  const actif = LIENS.findIndex(([href]) => (href === "/" ? ici === "/" : ici.startsWith(href)));
  const surTelephone = DANS_PLUS.some((c) => ici.startsWith(c)) ? 4 : PETIT.indexOf(actif);
  // Rappels, bilan et sécurité se rangent sous Profil.
  const actifGrand = actif >= 0 && actif < GRAND ? actif : surTelephone === 4 ? GRAND - 1 : -1;
  return (
    <nav aria-label="Menu principal" className="verre fixed inset-x-3 bottom-[max(.75rem,env(safe-area-inset-bottom))] z-10 mx-auto max-w-md rounded-[2rem] p-1.5 lg:inset-x-auto lg:top-1/2 lg:bottom-auto lg:left-6 lg:w-28 lg:-translate-y-1/2">
      <ul className="relative grid grid-cols-5 lg:grid-cols-1">
        {surTelephone >= 0 && <li aria-hidden="true" style={{ "--i": `${surTelephone * 100}%`, "--j": `${actifGrand * 100}%` } as React.CSSProperties}
          className="pointer-events-none absolute top-0 left-0 h-full w-1/5 translate-x-(--i) rounded-[1.6rem] bg-vent transition-transform duration-600 ease-(--ressort) lg:h-1/10 lg:w-full lg:translate-x-0 lg:translate-y-(--j)" />}
        {LIENS.map(([href, nom, trace], i) => (
          <li key={href} className={i === GRAND ? "lg:hidden" : PETIT.includes(i) ? "" : "hidden lg:block"}>
            <Link href={href} aria-current={i === actif || (i === GRAND && surTelephone === 4) ? "page" : undefined}
              className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-[1.6rem] text-[.72rem] transition-colors duration-300 lg:min-h-[min(4.25rem,9vh)] ${i === GRAND ? (surTelephone === 4 ? "font-bold text-sur" : "font-semibold text-doux") : i === actifGrand ? "font-bold text-sur" : "font-semibold text-doux hover:text-encre"}`}>
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={trace} /></svg>{nom}
              {avis > 0 && (i === GRAND || href === "/notifications") && <span className="absolute top-1 left-1/2 ml-1.5 min-w-5 rounded-full border-2 border-plein bg-alerte px-1 text-center text-[.68rem] leading-4 font-bold text-plein">{avis > 99 ? "99+" : avis}<span className="sr-only"> non lues</span></span>}</Link>
          </li>))}
      </ul>
    </nav>
  );
}
