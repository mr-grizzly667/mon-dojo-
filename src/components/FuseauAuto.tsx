"use client";
import { useSyncExternalStore } from "react";
import { ChoixFuseau } from "./ChoixFuseau";

const rien = () => () => {};
const duTelephone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "Africa/Abidjan";

/** Le téléphone connaît déjà son fuseau horaire : on le reprend, et on peut toujours le changer. */
export function FuseauAuto() {
  const zone = useSyncExternalStore(rien, duTelephone, () => null);
  if (!zone) return <><input type="hidden" name="fuseau" value="Africa/Abidjan" /><p className="min-h-11 content-center text-sm text-doux">Ta journée suit l'heure de ton téléphone.</p></>;
  return (
    <details>
      <summary className="min-h-11 content-center text-sm text-doux">Ta journée suit l'heure de ton téléphone ({zone.split("/").at(-1)!.replaceAll("_", " ")}). <span className="font-semibold text-vent underline">Changer</span></summary>
      <div className="mt-3"><ChoixFuseau valeur={zone} /></div>
    </details>
  );
}
