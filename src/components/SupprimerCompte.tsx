"use client";
import { useState, useTransition } from "react";
import { supprimerCompte } from "@/server/compte";
import { retirerAttente, lireAttente, viderAppareil } from "./attente";
import { Message } from "./Message";

export function SupprimerCompte() {
  const [ouvert, setOuvert] = useState(false), [mot, setMot] = useState(""), [mdp, setMdp] = useState(""), [erreur, setErreur] = useState<string>();
  const [occupe, demarrer] = useTransition();
  if (!ouvert) return <button className="btn-texte text-alerte" onClick={() => setOuvert(true)}>Supprimer mon compte</button>;
  return (
    <form className="carte flex flex-col gap-3 border-2 border-alerte" onSubmit={(e) => { e.preventDefault(); demarrer(async () => {
      const r = await supprimerCompte(mot, mdp).catch(() => ({ erreur: "Pas de connexion. Rien n'a été supprimé." }));
      if (r.erreur) return setErreur(r.erreur);
      try { await (await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription())?.unsubscribe(); } catch {}
      retirerAttente(lireAttente().map((x) => x.id));
      await viderAppareil();
      location.href = "/connexion?compte=supprime";
    }); }}>
      <h2>Supprimer mon compte</h2>
      <p>Tes objectifs, ta progression, tes notes et tes messages seront effacés pour toujours. Télécharge d'abord tes données si tu veux les garder.</p>
      <div><label className="etiquette" htmlFor="mot">Écris SUPPRIMER pour confirmer</label><input id="mot" className="champ" autoComplete="off" value={mot} onChange={(e) => setMot(e.target.value)} required /></div>
      <div><label className="etiquette" htmlFor="mdp-suppression">Ton mot de passe</label><input id="mdp-suppression" type="password" className="champ" autoComplete="current-password" value={mdp} onChange={(e) => setMdp(e.target.value)} required /></div>
      <Message retour={{ erreur }} />
      <button className="inline-flex min-h-12 items-center justify-center rounded-2xl border-2 border-alerte px-5 py-2 font-bold text-alerte" disabled={occupe}>{occupe ? "Un instant…" : "Supprimer pour toujours"}</button>
      <button type="button" className="btn-bord" onClick={() => setOuvert(false)}>Garder mon compte</button>
    </form>
  );
}
