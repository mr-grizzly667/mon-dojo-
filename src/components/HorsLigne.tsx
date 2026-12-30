"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { lireAttente, quiEstLa, retirerAttente, useAttente, viderAppareil } from "./attente";

// Le navigateur propose l'installation très tôt : on garde sa proposition pour la page Profil.
if (typeof window !== "undefined") addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); window.inviteInstallation = e as typeof window.inviteInstallation; });

/** Prépare l'usage sans réseau, prévient la personne, et envoie ce qui attend dès que possible. */
export function HorsLigne({ qui }: { qui: string }) {
  const router = useRouter(), attente = useAttente(), envoi = useRef(false);
  const [coupe, setCoupe] = useState(false), [info, setInfo] = useState("");

  const synchroniser = useCallback(async () => {
    const a = lireAttente().filter((x) => x.qui === qui);
    if (!a.length || envoi.current || !navigator.onLine) return;
    envoi.current = true;
    try {
      const r = await fetch("/api/synchroniser", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ qui, seances: a.slice(0, 50).map(({ qui: _, ...s }) => s) }) });
      if (r.ok && !r.redirected) {
        const { faites, refusees } = await r.json() as { faites: string[]; refusees: string[] };
        retirerAttente([...faites, ...refusees]);
        setInfo(refusees.length ? "Une mission terminée hors ligne n'existe plus. Le reste est enregistré." : "");
        router.refresh();
      }
    } catch {} finally { envoi.current = false; }
  }, [qui, router]);

  useEffect(() => {
    (async () => {
      // Autre compte sur le même appareil : on efface les pages gardées du précédent.
      const avant = quiEstLa();
      if (avant && avant !== qui) await viderAppareil();
      try { localStorage.setItem("qui", qui); } catch {}
      if (process.env.NODE_ENV === "production") await navigator.serviceWorker?.register("/sw.js");
    })().catch(() => {});
    const etat = () => { setCoupe(!navigator.onLine); synchroniser(); };
    etat();
    const t = setInterval(synchroniser, 60_000);
    addEventListener("online", etat); addEventListener("offline", etat);
    return () => { clearInterval(t); removeEventListener("online", etat); removeEventListener("offline", etat); };
  }, [qui, synchroniser]);

  if (!coupe && !attente.length && !info) return null;
  const n = attente.length;
  return (
    <p role="status" className="rounded-2xl bg-teinte px-4 py-3 text-sm font-semibold">
      {coupe && "Tu es hors ligne. Tu peux encore faire et cocher tes missions du jour. "}
      {n > 0 && `${n > 1 ? `${n} missions terminées partiront` : "Une mission terminée partira"} dès le retour du réseau.`}{info}
    </p>
  );
}

/** Garde ces pages sur l'appareil pour pouvoir les ouvrir sans réseau. */
export function GarderPages({ adresses, etat }: { adresses: string[]; etat: string }) {
  const cle = adresses.join() + etat;
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !navigator.onLine) return;
    const eco = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    const t = setTimeout(() => navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ type: "garder", adresses: eco ? adresses.slice(0, 1) : adresses })), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);
  return null;
}
