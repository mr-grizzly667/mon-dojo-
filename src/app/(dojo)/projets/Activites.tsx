import type { Activite } from "@/server/types";

const ACTIONS = { projet_cree: "Projet créé", tache_creee: "Tâche ajoutée", tache_terminee: "Tâche terminée", tache_rouverte: "Tâche rouverte", jalon_atteint: "Jalon atteint" } as const;

export function Activites({ liste, fuseau, noms }: { liste: Activite[]; fuseau: string; noms: Record<string, string> }) {
  const quand = new Intl.DateTimeFormat("fr", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: fuseau });
  return <ul className="divide-y divide-trait">{liste.map((a) => (
    <li key={a.id} className="py-3"><p className="wrap-anywhere"><span className="font-semibold">{ACTIONS[a.action]} :</span> {a.titre}</p><p className="text-sm text-doux">{a.auteur_id && noms[a.auteur_id] !== "Toi" && `${noms[a.auteur_id] ?? "Ancien membre"} · `}{quand.format(new Date(a.cree_le))}</p></li>))}</ul>;
}
