"use client";
import { useState, useTransition } from "react";
import { Champ, Formulaire } from "@/components/Formulaire";
import { Message } from "@/components/Message";
import { relierTelephone, verifierCode } from "@/server/administration";

function Saisie({ facteur }: { facteur: string | null }) {
  return <Formulaire action={verifierCode.bind(null, facteur)} bouton="Entrer"><Champ nom="code" label="Code à 6 chiffres" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required /></Formulaire>;
}

export function Code({ relie }: { relie: boolean }) {
  const [liaison, setLiaison] = useState<{ id: string; image: string; cle: string }>(), [erreur, setErreur] = useState<string>(), [occupe, demarrer] = useTransition();
  if (relie) return <><p>Ouvre ton application d'authentification et écris le code de Mon Dojo.</p><Saisie facteur={null} /></>;
  if (!liaison) return (
    <>
      <p>L'administration demande un code qui change toutes les 30 secondes. Installe d'abord une application d'authentification sur ton téléphone, par exemple Google Authenticator ou Microsoft Authenticator.</p>
      <Message retour={{ erreur }} />
      <button className="btn" disabled={occupe} onClick={() => demarrer(async () => { const r = await relierTelephone().catch(() => ({ erreur: "Pas de connexion. Réessaie dans un instant." })); if ("erreur" in r) setErreur(r.erreur); else setLiaison(r); })}>{occupe ? "Un instant…" : "Relier mon téléphone"}</button>
    </>
  );
  return (
    <>
      <ol className="flex list-decimal flex-col gap-2 pl-5"><li>Dans l'application, choisis d'ajouter un compte.</li><li>Scanne cette image, ou recopie la clé.</li><li>Écris ici le code affiché.</li></ol>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={liaison.image} alt="Image à scanner avec l'application d'authentification" className="size-52 self-center rounded-2xl bg-white p-3" />
      <details><summary className="font-semibold">Je suis sur mon téléphone : voir la clé</summary><p className="mt-2 rounded-2xl bg-teinte p-3 font-mono break-all" data-cle="">{liaison.cle}</p></details>
      <p className="text-sm text-doux">Ne montre cette image et cette clé à personne. Elles ne s'afficheront plus.</p>
      <Saisie facteur={liaison.id} />
    </>
  );
}
