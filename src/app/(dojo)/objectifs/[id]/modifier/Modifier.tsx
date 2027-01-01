"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { ChoixApparence, ChoixRythme } from "@/components/ChampsObjectif";
import { EditeurEtapes, type EtapeSaisie } from "@/components/EditeurEtapes";
import { Message } from "@/components/Message";
import { nettoyerActions } from "@/domain/objectif/idees";
import type { Modification } from "@/domain/objectif/schema";
import { modifierObjectif } from "@/server/actions";

type Saisie = Omit<Modification, "etapes"> & { etapes: EtapeSaisie[] };

export function Modifier({ id, importe, depart }: { id: string; importe: boolean; depart: Saisie }) {
  const [d, setD] = useState(depart);
  const [erreur, setErreur] = useState<string>();
  const [occupe, demarrer] = useTransition();
  const maj = (m: Partial<Saisie>) => { setErreur(undefined); setD((x) => ({ ...x, ...m })); };
  const envoyer = () => demarrer(async () => {
    const r = await modifierObjectif(id, { ...d, etapes: d.etapes.map(({ validee: _, ...e }) => ({ ...e, taches: nettoyerActions(e.taches) })) });
    if (r?.erreur) setErreur(r.erreur);
  });
  return (
    <>
      <h1>Modifier l'objectif</h1>
      <label><span className="etiquette">Nom</span><input className="champ" maxLength={120} value={d.nom} onChange={(e) => maj({ nom: e.target.value })} /></label>
      <label><span className="etiquette">Pourquoi c'est important</span><textarea className="champ" rows={3} maxLength={500} value={d.raison} onChange={(e) => maj({ raison: e.target.value })} /></label>
      <label><span className="etiquette">Résultat attendu</span><textarea className="champ" rows={2} maxLength={300} value={d.resultat} onChange={(e) => maj({ resultat: e.target.value })} /></label>
      <label><span className="etiquette">Date (facultatif)</span><input type="date" className="champ" value={d.date_cible ?? ""} onChange={(e) => maj({ date_cible: e.target.value || null })} /></label>
      <ChoixRythme jours={d.jours} minutes={d.minutes} changer={maj} />
      <ChoixApparence icone={d.icone} couleur={d.couleur} changer={maj} />
      <h2>Étapes</h2>
      <EditeurEtapes actions={!importe} etapes={d.etapes} changer={(etapes) => maj({ etapes })} />
      <p className="rounded-2xl bg-teinte px-4 py-3">{importe ? "Si tu changes les jours ou le temps, tes missions à venir sont décalées, dans le même ordre. Une mission plus longue que ton nouveau temps par jour reste entière." : "Si tu changes la date, les jours, le temps, les étapes ou leurs actions, les missions à venir sont recalculées."} Tes missions terminées ne changent jamais.</p>
      <Message retour={{ erreur }} />
      <button className="btn" disabled={occupe} onClick={envoyer}>{occupe ? "Un instant…" : "Enregistrer"}</button>
      <Link className="btn-bord" href={`/objectifs/${id}`}>Annuler</Link>
    </>
  );
}
