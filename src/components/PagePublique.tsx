import Link from "next/link";

const LIENS = [["/tarifs", "Tarifs"], ["/questions", "Questions fréquentes"], ["/contact", "Contact"], ["/conditions", "Conditions d'utilisation"], ["/confidentialite", "Confidentialité"]] as const;

export function PiedPublic({ className = "" }: { className?: string }) {
  return (
    <nav aria-label="Informations" className={className}>
      <ul className="flex flex-wrap justify-center gap-x-5">{LIENS.map(([href, nom]) => <li key={href}><Link className="inline-flex min-h-12 items-center text-sm font-semibold underline underline-offset-4" href={href}>{nom}</Link></li>)}</ul>
    </nav>
  );
}

/** Page d'information ouverte à tous : retour, titre, contenu et liens du bas. */
export function PagePublique({ titre, intro, children }: { titre: string; intro: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 p-5 pb-12">
      <header className="flex flex-col gap-2"><Link className="btn-texte self-start px-0" href="/">Mon Dojo</Link><h1>{titre}</h1><p className="text-doux">{intro}</p></header>
      {children}
      <PiedPublic />
    </main>
  );
}
