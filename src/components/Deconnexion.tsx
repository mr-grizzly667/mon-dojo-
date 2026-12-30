"use client";
import { useState, useTransition } from "react";
import { viderAppareil } from "./attente";
import { Message } from "./Message";
import { deconnecter } from "@/server/compte";
import { retirerAppareil } from "@/server/rappels";

/** Coupe aussi les rappels ici : la personne suivante ne doit pas les recevoir. */
export function Deconnexion() {
  const [occupe, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string>();
  return <><Message retour={{ erreur }} /><button className="btn-bord w-full" disabled={occupe} onClick={() => demarrer(async () => {
    if (!navigator.onLine) return setErreur("Il faut du réseau pour te déconnecter.");
    try {
      const abo = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
      if (abo) { await retirerAppareil(abo.endpoint); await abo.unsubscribe(); }
    } catch {}
    await viderAppareil();
    await deconnecter();
  })}>Me déconnecter</button></>;
}
