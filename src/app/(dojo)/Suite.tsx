"use client";
import { useState } from "react";

/** Sur téléphone, ce qui a déjà son onglet attend derrière un bouton. Sur grand écran, tout reste visible. */
export function Suite({ nom, children }: { nom: string | null; children: React.ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  if (!nom) return null;
  return (
    <>
      <button className="btn-bord lg:hidden" aria-expanded={ouvert} aria-controls="suite" onClick={() => setOuvert(!ouvert)}>{ouvert ? "Cacher" : "Voir"} {nom}</button>
      <div id="suite" className={`flex min-w-0 flex-col gap-4 ${ouvert ? "arrive" : "max-lg:hidden"}`}>{children}</div>
    </>
  );
}
