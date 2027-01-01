"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { brancherAppareil, confirmerAppareil, lireAppareil, type EtatAppareil } from "@/components/appareil";
import { Installer } from "@/components/Installer";
import { Message } from "@/components/Message";
import { definirRappel } from "@/server/rappels";

const CLE = "rappel-plus-tard", SEMAINE = 7 * 86_400_000;
const reporte = () => { try { return Date.now() - Number(localStorage.getItem(CLE) ?? 0) < SEMAINE; } catch { return false; } };

/** Juste après une réussite : une heure, un toucher, et l'app prévient pour la prochaine mission. */
export function RappelDemain({ objectif, cle, demain }: { objectif: string; cle: string; demain: boolean }) {
  const [etat, setEtat] = useState<EtatAppareil | "regle" | "cache">("cache"), [heure, setHeure] = useState("18:00"), [erreur, setErreur] = useState<string>(), [occupe, setOccupe] = useState(false);
  useEffect(() => {
    if (reporte()) return;
    // L'heure où la personne vient de travailler est sans doute la bonne, sauf tard le soir ou la nuit.
    const d = new Date(), h = d.getHours(); if (h >= 7 && h < 21) setHeure(`${String(h).padStart(2, "0")}:${d.getMinutes() < 30 ? "00" : "30"}`);
    lireAppareil().then(setEtat);
  }, []);
  const plusTard = () => { try { localStorage.setItem(CLE, String(Date.now())); } catch {} setEtat("cache"); };

  if (etat === "iphone") return <Installer />;
  if (etat === "regle") return <>
    <p role="status" className="rounded-2xl bg-teinte px-4 py-3"><strong>C'est réglé.</strong> Je te préviens à {heure.replace(":", " h ")}, les jours où tu as une mission. Tu peux changer l'heure dans <Link className="font-semibold text-vent underline underline-offset-4" href="/rappels">Rappels</Link>.</p><Installer /></>;
  if (etat === "refuse" && erreur) return <Message retour={{ erreur }} />;
  if (etat !== "eteint" && etat !== "actif") return null;

  async function activer() {
    setOccupe(true); setErreur(undefined);
    try {
      const r = etat === "actif" ? await confirmerAppareil() : await brancherAppareil(cle);
      if ("refuse" in r && r.refuse) { setErreur("Les notifications sont bloquées. Tu peux les autoriser dans les réglages de ton navigateur."); setEtat("refuse"); }
      else {
        const s = r.erreur ? r : await definirRappel(objectif, heure);
        if (s.erreur) setErreur(s.erreur); else setEtat("regle");
      }
    } catch { setErreur("Le rappel n'est pas activé. Vérifie ta connexion et réessaie."); }
    setOccupe(false);
  }
  return (
    <section className="carte arrive flex flex-col gap-3">
      <label className="text-lg font-bold" htmlFor="heure-rappel">{demain ? "À quelle heure je te rappelle demain ?" : "À quelle heure je te rappelle la prochaine fois ?"}</label>
      <input id="heure-rappel" type="time" className="champ" value={heure} onChange={(e) => setHeure(e.target.value)} />
      <Message retour={{ erreur }} />
      <button className="btn" disabled={occupe || !heure} onClick={activer}>{occupe ? "Un instant…" : "Me rappeler"}</button>
      <button className="btn-texte" onClick={plusTard}>Pas maintenant</button>
    </section>
  );
}
