"use client";
import Link from "next/link";
import { useEffect } from "react";
import { Message } from "@/components/Message";
import { marquerAvis, reglerAvis } from "@/server/equipes";
import { useAction } from "../projets/Actions";

/** Prévient le menu, qui recompte sa pastille. */
const recompter = () => window.dispatchEvent(new Event("avis"));
const lire = (quoi?: Parameters<typeof marquerAvis>[0]) => marquerAvis(quoi).then((r) => { recompter(); return r; });

export function LienAvis({ id, href, lu, children }: { id: number; href: string; lu: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex items-start gap-3 py-3" onClick={() => { if (!lu) lire({ id }).catch(() => {}); }}>
      <span aria-hidden="true" className={`mt-2 size-2.5 shrink-0 rounded-full ${lu ? "" : "bg-vent"}`} /><span className="min-w-0 flex-1">{children}</span></Link>
  );
}

export function ToutLire() {
  const { occupe, erreur, faire } = useAction();
  return <><button className="btn-texte px-0" disabled={occupe} onClick={() => faire(() => lire())}>Tout marquer comme lu</button>{erreur && <Message retour={{ erreur }} />}</>;
}

/** Ouvrir la tâche ou l'événement suffit pour lire ses notifications. */
export function LuIci(quoi: { task_id?: string; event_id?: string }) {
  const { task_id, event_id } = quoi;
  useEffect(() => { lire(task_id ? { task_id } : { event_id }).catch(() => {}); }, [task_id, event_id]);
  return null;
}

export function ReglageAvis({ actif }: { actif: boolean }) {
  const { occupe, erreur, faire } = useAction(), coche = occupe ? !actif : actif;
  return (
    <>
      <label className="flex min-h-12 cursor-pointer items-center gap-3 font-semibold"><input type="checkbox" className="size-6 shrink-0 accent-(--vent)" checked={coche} disabled={occupe} onChange={(e) => { const v = e.target.checked; faire(() => reglerAvis(v)); }} />Les recevoir aussi sur mes appareils</label>
      {erreur && <Message retour={{ erreur }} />}
    </>
  );
}
