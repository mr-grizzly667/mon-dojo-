"use client";
import { useState, useTransition } from "react";
import { Message } from "@/components/Message";
import { changerStatut, supprimerImport, validerEtape } from "@/server/actions";
import type { Retour, Statut } from "@/server/types";

function useAction() {
  const [occupe, demarrer] = useTransition();
  const [retour, setRetour] = useState<Retour>({});
  return { occupe, retour, lancer: (a: () => Promise<Retour>, fin?: () => void) => demarrer(async () => { const r = await a(); setRetour(r); if (!r.erreur) fin?.(); }) };
}

export function ValiderEtape({ id, titre, critere }: { id: string; titre: string; critere: string }) {
  const [ouvert, setOuvert] = useState(false);
  const { occupe, retour, lancer } = useAction();
  if (!ouvert) return <button className="btn" onClick={() => setOuvert(true)}>Valider l'étape « {titre} »</button>;
  return (
    <section className="carte arrive flex flex-col gap-3 border-2 border-indigo">
      <h3>Est-ce que c'est vrai aujourd'hui ?</h3><p className="text-lg">« {critere} »</p>
      <Message retour={retour} />
      <button className="btn" disabled={occupe} onClick={() => lancer(() => validerEtape(id), () => setOuvert(false))}>Oui, étape réussie</button>
      <button className="btn-bord" onClick={() => setOuvert(false)}>Pas encore, je continue</button>
    </section>
  );
}

export function ProgrammeOrigine({ id, nom }: { id: string; nom: string | null }) {
  const [confirmer, setConfirmer] = useState(false);
  const { occupe, retour, lancer } = useAction();
  return (
    <section className="carte flex flex-col gap-3">
      <div><h3>Programme importé</h3><p className="text-sm text-doux">{nom ?? "Texte collé"}. Une copie privée est gardée avec ton objectif.</p></div>
      <Message retour={retour} />
      {confirmer ? <>
        <p>La copie sera effacée pour toujours. Tes missions restent.</p>
        <button className="btn" disabled={occupe} onClick={() => lancer(() => supprimerImport(id))}>Supprimer la copie</button>
        <button className="btn-bord" onClick={() => setConfirmer(false)}>La garder</button>
      </> : <button className="btn-texte self-start" onClick={() => setConfirmer(true)}>Supprimer la copie</button>}
    </section>
  );
}

export function BoutonsStatut({ id, statut, toutValide }: { id: string; statut: Statut; toutValide: boolean }) {
  const [confirmer, setConfirmer] = useState(false);
  const { occupe, retour, lancer } = useAction();
  const passer = (s: Statut) => lancer(() => changerStatut(id, s), () => setConfirmer(false));
  return (
    <div className="flex flex-col gap-3">
      <Message retour={retour} />
      {statut === "actif" && toutValide && <button className="btn" disabled={occupe} onClick={() => passer("atteint")}>J'ai atteint mon objectif !</button>}
      {statut === "actif" && <button className="btn-bord" disabled={occupe} onClick={() => passer("pause")}>Mettre en pause</button>}
      {(statut === "pause" || statut === "abandonne") && <button className="btn" disabled={occupe} onClick={() => passer("actif")}>Reprendre cet objectif</button>}
      {(statut === "actif" || statut === "pause") && (confirmer
        ? <div className="carte flex flex-col gap-3"><p>Changer de cap, c'est aussi avancer. Ta progression reste visible et tu pourras reprendre plus tard.</p>
            <button className="btn" disabled={occupe} onClick={() => passer("abandonne")}>Arrêter cet objectif</button><button className="btn-bord" onClick={() => setConfirmer(false)}>Le garder</button></div>
        : <button className="btn-texte" onClick={() => setConfirmer(true)}>Arrêter cet objectif</button>)}
    </div>
  );
}
