"use client";
import { startTransition, useActionState } from "react";
import type { Retour } from "@/server/types";
import { Message } from "./Message";

/** Formulaire avec message d'erreur et bouton bloqué pendant l'envoi. */
export function Formulaire({ action, bouton, children }: {
  action: (e: Retour, f: FormData) => Promise<Retour>; bouton: string; children: React.ReactNode;
}) {
  const [retour, envoyer, occupe] = useActionState(action, {});
  return (
    <form action={envoyer} onSubmit={(e) => {
      // Envoi manuel : React viderait sinon les champs en cas d'erreur.
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      startTransition(() => envoyer(f));
    }} className="flex flex-col gap-4">
      {children}
      <Message retour={retour} />
      <button className="btn" disabled={occupe}>{occupe ? "Un instant…" : bouton}</button>
    </form>
  );
}

export function Champ({ nom, label, aide, ...reste }: { nom: string; label: string; aide?: string } & React.ComponentProps<"input">) {
  return (
    <div>
      <label className="etiquette" htmlFor={nom}>{label}</label>
      <input id={nom} name={nom} className="champ" aria-describedby={aide && `${nom}-aide`} {...reste} />
      {aide && <p id={`${nom}-aide`} className="mt-1 text-sm text-doux">{aide}</p>}
    </div>
  );
}
