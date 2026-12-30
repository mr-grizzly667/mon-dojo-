import { Kaze } from "./Kaze";
export function PageCompte({ titre, intro, children }: { titre: string; intro: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-5">
      <header className="flex items-center gap-4">
        <Kaze className="size-20" />
        <div><p className="font-bold text-indigo">Mon Dojo</p><h1>{titre}</h1></div>
      </header>
      <p>{intro}</p>
      {children}
    </main>
  );
}
