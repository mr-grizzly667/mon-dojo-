import { dire, duree } from "../dates";
import { heure } from "../productivite/calendrier";
import { ROLES, type Role } from "./schema";

export type TypeAvis = "tache_confiee" | "commentaire" | "mention" | "membre_arrive" | "role_change" | "retire" | "equipe_supprimee" | "echeance" | "retard" | "evenement" | "resume" | "demande_offre" | "offre" | "offre_refusee";
export type Avis = {
  type: TypeAvis; titre: string; acteur: string | null; equipe: string | null; workspace_id: string | null; project_id: string | null; task_id: string | null; event_id: string | null;
  donnees: { extrait?: string; role?: Role; date?: string; debut?: string | null; offre?: string; missions?: number; taches?: number; minutes?: number };
};
export type Texte = { titre: string; texte: string; url: string };
const couper = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
const pluriel = (n: number, un: string, des: string) => `${n} ${n > 1 ? des : un}`;

/** Le même texte sert dans l'app et sur l'écran verrouillé. */
export function direAvis(a: Avis): Texte {
  const qui = a.acteur ?? "Quelqu'un", d = a.donnees, t = couper(a.titre, 80), equipe = a.equipe ? `l'équipe ${a.equipe}` : "une équipe";
  const tache = a.project_id && a.task_id ? `/projets/${a.project_id}/taches/${a.task_id}` : "/projets", page = a.workspace_id ? `/equipes/${a.workspace_id}` : "/equipes";
  switch (a.type) {
    case "tache_confiee": return { titre: `${qui} t'a confié une tâche`, texte: t, url: tache };
    case "commentaire": return { titre: `${qui} a commenté « ${t} »`, texte: d.extrait ?? "", url: tache };
    case "mention": return { titre: `${qui} te parle dans « ${t} »`, texte: d.extrait ?? "", url: tache };
    case "membre_arrive": return { titre: `${qui} a rejoint ${equipe}`, texte: d.role ? `Rôle : ${ROLES[d.role]}` : "", url: page };
    case "role_change": return { titre: `Ton rôle a changé dans ${equipe}`, texte: d.role ? `Nouveau rôle : ${ROLES[d.role]}` : "", url: page };
    case "retire": return { titre: `Tu ne fais plus partie de l'équipe ${t}`, texte: "Tes objectifs et ton espace personnel ne changent pas.", url: "/equipes" };
    case "equipe_supprimee": return { titre: `L'équipe ${t} a été supprimée`, texte: "Tes objectifs et ton espace personnel ne changent pas.", url: "/equipes" };
    case "demande_offre": return { titre: `${t} demande une offre`, texte: d.offre ?? "", url: "/administration" };
    case "offre": return { titre: `Ton offre est maintenant : ${d.offre}`, texte: d.date ? `Jusqu'au ${dire(d.date, true)} compris.` : "", url: "/offre" };
    case "offre_refusee": return { titre: `Ta demande d'offre ${d.offre} n'a pas été acceptée`, texte: "Tu peux en faire une autre quand tu veux.", url: "/offre" };
    case "echeance": return { titre: "Échéance proche", texte: `« ${t} » est à finir pour le ${dire(d.date!)}.`, url: tache };
    case "retard": return { titre: "Tâche en retard", texte: `« ${t} » était prévue pour le ${dire(d.date!)}.`, url: tache };
    case "evenement": return { titre: t, texte: `${dire(d.date!).replace(/^./, (l) => l.toUpperCase())}, ${d.debut ? heure(d.debut) : "toute la journée"}`, url: a.event_id ? `/calendrier/${a.event_id}` : "/calendrier" };
    case "resume": {
      const faits = [d.missions && pluriel(d.missions, "mission faite", "missions faites"), d.taches && pluriel(d.taches, "tâche terminée", "tâches terminées"), d.minutes && `${duree(d.minutes)} de travail`].filter(Boolean);
      return { titre: "Ta semaine passée", texte: `${faits.join(", ")}.`, url: "/statistiques" };
    }
  }
}

/** Un événement s'annonce seul, car son heure compte. Le reste arrive en un seul message. */
export function regrouper(avis: Avis[]): (Texte & { sujet: string })[] {
  const evenements = avis.filter((a) => a.type === "evenement"), autres = avis.filter((a) => a.type !== "evenement").map(direAvis);
  return [
    ...evenements.map((a) => ({ ...direAvis(a), sujet: `evenement-${a.event_id}` })),
    ...(autres.length > 1 ? [{ titre: `${autres.length} nouvelles notifications`, texte: couper(autres.map((x) => x.titre).join(", "), 160), url: "/notifications", sujet: "avis" }] : autres.map((x) => ({ ...x, sujet: "avis" }))),
  ];
}
