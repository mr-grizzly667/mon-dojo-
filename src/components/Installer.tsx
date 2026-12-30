"use client";
import { useEffect, useState } from "react";

type Invite = Event & { prompt: () => Promise<void> };
declare global { interface Window { inviteInstallation?: Invite } }

/** Propose d'installer l'app, avec la marche à suivre sur iPhone. */
export function Installer() {
  const [etat, setEtat] = useState<"" | "bouton" | "iphone">("");
  useEffect(() => {
    if (matchMedia("(display-mode: standalone)").matches) return;
    if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return setEtat("iphone");
    if (window.inviteInstallation) setEtat("bouton");
    const f = (e: Event) => { e.preventDefault(); window.inviteInstallation = e as Invite; setEtat("bouton"); };
    addEventListener("beforeinstallprompt", f);
    return () => removeEventListener("beforeinstallprompt", f);
  }, []);
  if (!etat) return null;
  return (
    <section className="carte flex flex-col gap-3"><h2>Installer Mon Dojo</h2>
      {etat === "iphone" ? <p>Dans Safari, touche le bouton de partage, puis « Sur l'écran d'accueil ». C'est aussi nécessaire pour recevoir tes rappels sur iPhone.</p>
        : <><p>L'app s'ouvre alors comme les autres, depuis ton écran d'accueil.</p><button className="btn-bord" onClick={async () => { await window.inviteInstallation?.prompt(); window.inviteInstallation = undefined; setEtat(""); }}>Installer</button></>}
    </section>
  );
}
