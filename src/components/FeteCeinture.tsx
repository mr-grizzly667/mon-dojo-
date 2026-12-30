"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { CEINTURES } from "@/domain/progression/ceintures";
import { rangerFete } from "@/server/actions";
import { Kaze } from "./Kaze";
import { Message } from "./Message";

const MOTS = [
  "", "Première couleur ! Le vent t'a repéré, et il a bon goût.", "Orange ! Tu chauffes, et ce n'est pas le soleil.", "Verte ! Tu pousses droit, même par grand vent.",
  "Bleue ! Le ciel a demandé où tu as trouvé cette couleur.", "Marron ! Solide comme le parquet du dojo. Que tu as bien usé.", "Noire ! Je m'incline. Attention, je ne fais ça que deux fois par siècle.",
];

export function FeteCeinture({ id, objectif, niveau, lien }: { id: string; objectif: string; niveau: number; lien?: boolean }) {
  const [occupe, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string>();
  return (
    <section className="carte arrive flex flex-col items-center gap-3 bg-teinte text-center" role="status">
      <Kaze className="size-24" />
      <div className="h-4 w-40 rounded border-2 border-encre" style={{ background: CEINTURES[niveau].couleur }} aria-hidden="true" />
      <div><p className="text-sm text-doux">{objectif}</p><h2>Ceinture {CEINTURES[niveau].nom} !</h2></div>
      <p>{MOTS[niveau]}</p>
      <Message retour={{ erreur }} />
      <button className="btn w-full" disabled={occupe} onClick={() => demarrer(async () => setErreur((await rangerFete(id)).erreur))}>Merci, Sensei !</button>
      {lien && <Link className="btn-texte" href={`/objectifs/${id}`}>Voir ma ceinture</Link>}
    </section>
  );
}
