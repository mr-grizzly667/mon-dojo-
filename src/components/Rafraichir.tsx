"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Rafraîchit la page toutes les 20 secondes, seulement quand elle est affichée. */
export function Rafraichir() {
  const router = useRouter();
  useEffect(() => {
    const voir = () => { if (document.visibilityState === "visible" && navigator.onLine) router.refresh(); };
    const t = setInterval(voir, 20_000);
    document.addEventListener("visibilitychange", voir);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", voir); };
  }, [router]);
  return null;
}
