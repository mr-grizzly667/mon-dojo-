"use client";
import { useState } from "react";
import { Champ, Formulaire } from "@/components/Formulaire";
import { direPrix, fcfa, total, type CodeOffre, type Offre } from "@/domain/offre";
import { demanderOffre } from "@/server/offre";

export function DemandeOffre({ offres, depart }: { offres: Offre[]; depart: CodeOffre }) {
  const [code, setCode] = useState(depart), [places, setPlaces] = useState("5"), o = offres.find((x) => x.code === code)!, n = Number(places);
  return (
    <Formulaire action={demanderOffre} bouton="Envoyer ma demande">
      <fieldset><legend className="etiquette">Offre</legend><div className="grid gap-2 sm:grid-cols-2">{offres.map((x) => (
        <label key={x.code} className="choix flex-col"><input type="radio" name="plan" value={x.code} className="sr-only" checked={x.code === code} onChange={() => setCode(x.code)} />{x.nom}<span className="text-sm font-normal">{direPrix(x)}</span></label>))}</div></fieldset>
      {o.par_membre && <Champ nom="places" label="Combien de personnes en tout, avec toi ?" type="number" inputMode="numeric" min={2} max={250} value={places} onChange={(e) => setPlaces(e.target.value)} required
        aide={n >= 2 ? `Total : ${fcfa(total(o, n))} par mois. Une personne présente dans deux équipes compte une seule fois.` : undefined} />}
      <div><label className="etiquette" htmlFor="message">Un message ? (facultatif)</label><textarea id="message" name="message" className="champ min-h-24" maxLength={500} /></div>
    </Formulaire>
  );
}
