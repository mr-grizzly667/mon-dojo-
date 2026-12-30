"use client";
import { useTransition } from "react";
import { deconnecter } from "@/server/compte";
import { retirerAppareil } from "@/server/rappels";

/** Coupe aussi les rappels ici : la personne suivante ne doit pas les recevoir. */
export function Deconnexion() {
  const [occupe, demarrer] = useTransition();
  return <button className="btn-bord w-full" disabled={occupe} onClick={() => demarrer(async () => {
    try {
      const abo = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription();
      if (abo) { await retirerAppareil(abo.endpoint); await abo.unsubscribe(); }
    } catch {}
    await deconnecter();
  })}>Me déconnecter</button>;
}
