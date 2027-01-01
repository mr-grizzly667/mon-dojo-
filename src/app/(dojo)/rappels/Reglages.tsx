"use client";
import { useEffect, useState, useTransition } from "react";
import { brancherAppareil, lireAppareil, type EtatAppareil } from "@/components/appareil";
import { Message } from "@/components/Message";
import { definirRappel, essayerRappel, retirerAppareil } from "@/server/rappels";
import type { Retour } from "@/server/types";

const COUPE = { erreur: "Pas de connexion. Réessaie dans un instant." };

export function HeureRappel({ id, nom, heure }: { id: string; nom: string; heure: string | null }) {
  const [valeur, setValeur] = useState(heure ?? "18:00"), [actif, setActif] = useState(!!heure);
  const [retour, setRetour] = useState<Retour>({}), [occupe, demarrer] = useTransition();
  const regler = (h: string | null) => demarrer(async () => { const r = await definirRappel(id, h).catch(() => COUPE); setRetour(r); if (!("erreur" in r && r.erreur)) setActif(!!h); });
  return (
    <li className="flex flex-col gap-2 py-3">
      <h3 className="wrap-anywhere">{nom}</h3>
      <div className="flex items-end gap-2">
        <div className="flex-1"><label className="etiquette text-sm" htmlFor={`h-${id}`}>Heure du rappel</label><input id={`h-${id}`} type="time" className="champ" value={valeur} onChange={(e) => setValeur(e.target.value)} /></div>
        <button className="btn" disabled={occupe || !valeur || (actif && valeur === heure)} onClick={() => regler(valeur)}>{actif ? "Changer" : "Activer"}</button>
      </div>
      {actif && <button className="btn-texte self-start px-0" disabled={occupe} onClick={() => regler(null)}>Retirer ce rappel</button>}
      <Message retour={retour} />
    </li>
  );
}

export function CetAppareil({ cle }: { cle: string | null }) {
  const [etat, setEtat] = useState<EtatAppareil | "attente">("attente"), [retour, setRetour] = useState<Retour>({}), [occupe, setOccupe] = useState(false);
  useEffect(() => { lireAppareil().then(setEtat); }, []);

  const faire = async (f: () => Promise<Retour>) => { setOccupe(true); setRetour({}); try { setRetour(await f()); } catch { setRetour({ erreur: "L'activation n'a pas abouti. Vérifie ta connexion et réessaie." }); } setOccupe(false); };
  const activer = () => faire(async () => {
    const { refuse, ...r } = await brancherAppareil(cle!);
    if (refuse) setEtat("refuse"); else if (!r.erreur) setEtat("actif");
    return r;
  });
  const couper = () => faire(async () => {
    const abo = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (abo) { const r = await retirerAppareil(abo.endpoint); if (r.erreur) return r; await abo.unsubscribe(); }
    setEtat("eteint");
    return { ok: "Rappels coupés sur cet appareil." };
  });

  return (
    <section className="carte flex flex-col gap-3"><h2>Cet appareil</h2>
      {!cle ? <p>Les notifications ne sont pas encore disponibles. Tes heures sont gardées et serviront dès leur mise en route.</p>
        : etat === "attente" ? <p className="text-doux">Vérification…</p>
        : etat === "iphone" ? <><p>Sur iPhone et iPad, les rappels marchent seulement si Mon Dojo est sur l'écran d'accueil.</p>
            <ol className="list-decimal pl-5"><li>Ouvre cette page dans Safari.</li><li>Touche le bouton de partage (un carré avec une flèche).</li><li>Choisis « Sur l'écran d'accueil ».</li><li>Ouvre Mon Dojo depuis sa nouvelle icône, puis reviens ici.</li></ol><p className="text-sm text-doux">Il faut iOS 16.4 ou plus récent.</p></>
        : etat === "absent" ? <p>Ce navigateur ne permet pas les rappels. Essaie avec Chrome, Edge ou Firefox.</p>
        : etat === "refuse" ? <p>Les notifications sont bloquées pour Mon Dojo. Autorise-les dans les réglages de ton navigateur, puis recharge la page.</p>
        : etat === "eteint" ? <><p>Autorise les notifications pour recevoir tes rappels ici.</p><button className="btn" disabled={occupe} onClick={activer}>Activer les rappels</button></>
        : <><p className="font-semibold">Les rappels sont activés ici.</p><button className="btn-bord" disabled={occupe} onClick={() => faire(essayerRappel)}>Envoyer un essai</button><button className="btn-texte" disabled={occupe} onClick={couper}>Couper sur cet appareil</button></>}
      <Message retour={retour} />
    </section>
  );
}
