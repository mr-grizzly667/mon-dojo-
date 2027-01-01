import Link from "next/link";
import { Kaze } from "./Kaze";

export function PageCompte({ titre, intro, accueil, children }: { titre: string; intro: string; accueil?: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-5">
      {accueil ?? <header className="flex items-center gap-4">
        <Kaze className="size-20" />
        <div><Link className="font-bold text-vent" href="/bienvenue">Mon Dojo</Link><h1>{titre}</h1></div>
      </header>}
      <section className="carte flex flex-col gap-5">{!accueil && <p>{intro}</p>}{children}</section>
    </main>
  );
}
