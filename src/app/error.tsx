"use client";
export default function Erreur({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 p-5">
      <h1>La page ne s'est pas chargée</h1>
      <p>Rien n'est perdu. Vérifie ta connexion, puis réessaie.</p>
      <button className="btn" onClick={reset}>Réessayer</button>
    </main>
  );
}
