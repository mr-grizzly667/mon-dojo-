import Link from "next/link";
import { risques } from "@/domain/assistant/regles";
import { donneesAssistant } from "@/server/lecture-assistant";
import { Risques } from "./assistant/Conseils";

/** Les retards à venir, calculés par le site. Un problème ici ne doit pas casser l'accueil. */
export async function ConseilsDuJour() {
  const liste = await donneesAssistant().then(risques, () => null);
  if (!liste) return null;
  return <div className="flex flex-col gap-2">{liste.length > 0 && <Risques liste={liste.slice(0, 2)} />}<Link className="btn-bord" href="/assistant">Demander conseil à Sensei Kaze</Link></div>;
}
