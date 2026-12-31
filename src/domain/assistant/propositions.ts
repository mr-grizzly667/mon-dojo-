/** L'IA propose, ce fichier vérifie. Une proposition impossible n'arrive jamais jusqu'à l'écran. */
import { z } from "zod";
import { dire, duree, estJour, type Jour } from "../dates";
import { heure } from "../productivite/calendrier";
import { cles, PRIORITES } from "../projet/schema";
import type { Reperes } from "./contexte";
import type { Donnees } from "./donnees";

const TYPES = ["creer_tache", "modifier_tache", "creer_sous_tache", "creer_evenement", "deplacer_mission"] as const;

/** La forme exacte que l'IA doit rendre. Les limites de longueur se vérifient après. */
export const schemaReponse = z.object({
  reponse: z.string(),
  propositions: z.array(z.object({
    type: z.enum(TYPES), cible: z.string().nullable(), titre: z.string().nullable(), date: z.string().nullable(), debut: z.string().nullable(), fin: z.string().nullable(),
    echeance: z.string().nullable(), priorite: z.enum(cles(PRIORITES)).nullable(), minutes: z.number().int().nullable(), pourquoi: z.string(),
  })),
});
export type Brute = z.infer<typeof schemaReponse>["propositions"][number];

type Valeurs = Record<string, string | number | null>;
/** Ce qui est gardé dans la base, montré à la personne, puis appliqué tel quel. */
export type Proposition = { type: (typeof TYPES)[number]; cible: string | null; titre: string; dans: string | null; equipe: string | null; avant: Valeurs; apres: Valeurs; pourquoi: string };

export const MAX_PROPOSITIONS = 20;
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
const propre = (s: string | null, max: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function une(b: Brute, d: Donnees, reperes: Reperes): Proposition | null {
  const r = b.cible ? reperes.get(b.cible) : undefined, titre = propre(b.titre, 200), pourquoi = propre(b.pourquoi, 200);
  const valable = (j: string | null): j is Jour => !!j && estJour(j) && j >= d.jour, minutes = b.minutes && b.minutes > 0 && b.minutes <= 60000 ? b.minutes : null;
  if (b.type === "deplacer_mission") {
    const m = r?.type === "mission" && d.missions.find((x) => x.id === r.id);
    if (!m || !valable(b.date) || b.date === m.date) return null;
    return { type: b.type, cible: m.id, titre: m.titre, dans: d.objectifs.find((o) => o.id === m.goal_id)?.nom ?? null, equipe: null, avant: { date: m.date }, apres: { date: b.date }, pourquoi };
  }
  if (b.type === "creer_tache") {
    const p = r?.type === "projet" && d.projets.find((x) => x.id === r.id);
    if (!p || !p.modifiable || !titre || (b.echeance && !valable(b.echeance))) return null;
    return { type: b.type, cible: p.id, titre, dans: p.nom, equipe: p.equipe, avant: {}, apres: { titre, priorite: b.priorite ?? "normale", echeance: b.echeance || null, minutes_estimees: minutes }, pourquoi };
  }
  const t = r?.type === "tache" ? d.taches.find((x) => x.id === r.id) : undefined, p = d.projets.find((x) => x.id === t?.project_id);
  if (b.cible && (!t || !p || !t.modifiable)) return null;
  const lieu = { dans: p?.nom ?? null, equipe: p?.equipe ?? null };
  if (b.type === "creer_evenement") {
    // Des heures incomplètes ou inversées rendraient l'événement faux : on refuse au lieu de deviner.
    if (!titre || !valable(b.date) || !b.debut !== !b.fin || (b.debut && b.fin && (!HEURE.test(b.debut) || !HEURE.test(b.fin) || b.debut >= b.fin))) return null;
    return { type: b.type, cible: t?.id ?? null, titre, ...lieu, avant: {}, apres: { titre, date: b.date, debut: b.debut || null, fin: b.fin || null }, pourquoi };
  }
  if (!t) return null;
  if (b.type === "creer_sous_tache") return titre ? { type: b.type, cible: t.id, titre, ...lieu, dans: t.titre, avant: {}, apres: { titre }, pourquoi } : null;
  const apres: Valeurs = {};
  if (b.echeance) { if (!valable(b.echeance) || (t.debut && b.echeance < t.debut)) return null; apres.echeance = b.echeance; }
  if (b.priorite) apres.priorite = b.priorite;
  if (minutes) apres.minutes_estimees = minutes;
  const avant: Valeurs = {};
  for (const c of Object.keys(apres)) { const v = t[c as "echeance" | "priorite" | "minutes_estimees"]; if (v === apres[c]) delete apres[c]; else avant[c] = v; }
  return Object.keys(apres).length ? { type: b.type, cible: t.id, titre: t.titre, ...lieu, avant, apres, pourquoi } : null;
}

/** Garde les propositions possibles, sans doublon. Deux changements du même élément se contrediraient : le premier gagne. */
export function verifier(brutes: Brute[], d: Donnees, reperes: Reperes) {
  const vues = new Set<string>(), gardees: Proposition[] = [];
  for (const b of brutes) {
    const p = une(b, d, reperes); if (!p) continue;
    const cle = p.type === "modifier_tache" || p.type === "deplacer_mission" ? `${p.type}|${p.cible}` : `${p.type}|${p.cible}|${JSON.stringify(p.apres)}`;
    if (vues.has(cle) || gardees.length >= MAX_PROPOSITIONS) continue;
    vues.add(cle); gardees.push(p);
  }
  return { gardees, retirees: brutes.length - gardees.length };
}

export const NOMS_TYPES: Record<Proposition["type"], string> = { creer_tache: "Nouvelle tâche", modifier_tache: "Changer la tâche", creer_sous_tache: "Nouvelle sous-tâche", creer_evenement: "Nouvel événement", deplacer_mission: "Déplacer la mission" };
const CHAMPS: Record<string, [string, (v: string | number) => string]> = {
  date: ["Jour", (v) => dire(String(v))], echeance: ["Échéance", (v) => dire(String(v))], priorite: ["Priorité", (v) => PRIORITES[v as keyof typeof PRIORITES]], minutes_estimees: ["Temps prévu", (v) => duree(Number(v))],
};
/** « avant → après », en mots simples. */
export function lignes(p: Proposition): { nom: string; avant: string | null; apres: string }[] {
  const l = Object.entries(CHAMPS).filter(([c]) => p.apres[c] != null && !(p.type === "creer_tache" && c === "priorite" && p.apres[c] === "normale"))
    .map(([c, [nom, ecrire]]) => ({ nom, avant: c in p.avant ? (p.avant[c] === null ? "rien" : ecrire(p.avant[c]!)) : null, apres: ecrire(p.apres[c]!) }));
  if (p.apres.debut && p.apres.fin) l.push({ nom: "Heure", avant: null, apres: `${heure(String(p.apres.debut))} à ${heure(String(p.apres.fin))}` });
  return l;
}
