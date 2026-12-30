import Link from "next/link";

/** Onglets qui changent d'adresse : le bouton Retour du téléphone fonctionne. */
export function Onglets({ nom, liens, garderPlace }: { nom: string; liens: { href: string; nom: string; actif: boolean }[]; garderPlace?: boolean }) {
  return (
    <nav aria-label={nom}><ul className="verre grid auto-cols-fr grid-flow-col rounded-full p-1">{liens.map((l) => (
      <li key={l.nom}><Link href={l.href} scroll={!garderPlace} aria-current={l.actif ? "page" : undefined}
        className={`flex min-h-11 items-center justify-center rounded-full px-1 text-center text-sm ${l.actif ? "bg-vent font-bold text-sur" : "font-semibold text-doux"}`}>{l.nom}</Link></li>))}</ul></nav>
  );
}
