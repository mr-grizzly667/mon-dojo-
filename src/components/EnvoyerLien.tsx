"use client";
import { useState } from "react";

/** Envoie ou copie un lien d'invitation. */
export function EnvoyerLien({ chemin, texte }: { chemin: string; texte: string }) {
  const [info, setInfo] = useState("");
  const lien = () => `${location.origin}${chemin}`;
  const copier = async () => { try { await navigator.clipboard.writeText(lien()); setInfo("Lien copié. Colle-le dans un message."); } catch { setInfo(`Copie ce lien : ${lien()}`); } };
  const envoyer = async () => {
    if (!navigator.share) return copier();
    try { await navigator.share({ title: "Mon Dojo", text: texte, url: lien() }); } catch (e) { if ((e as Error).name !== "AbortError") copier(); }
  };
  return (
    <>
      <button className="btn" onClick={envoyer}>Envoyer le lien</button>
      <button className="btn-bord" onClick={copier}>Copier le lien</button>
      {info && <p role="status" className="wrap-anywhere">{info}</p>}
    </>
  );
}
