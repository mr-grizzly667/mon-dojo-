/** Premiers dossiers de l'adresse. Un test vérifie que chaque dossier de src/app est rangé ici. */
export const PUBLICS = ["bienvenue", "conditions", "confidentialite", "connexion", "contact", "inscription", "invitation", "mot-de-passe", "auth", "questions", "tarifs", "robots.txt", "sitemap.xml"];
export const PRIVES = ["administration", "api", "assistant", "bilan", "binome", "calendrier", "carnet", "concentration", "demarrage", "equipes", "evolution", "import", "notifications", "nouveau-mot-de-passe", "objectifs", "offre", "plus",
  "profil", "projets", "rappels", "seance", "securite", "statistiques", "suspendu"];

/** « absent » : l'adresse n'existe pas, la page introuvable peut s'afficher sans connexion. */
export function acces(chemin: string): "public" | "prive" | "absent" {
  const [, dossier, suite] = chemin.split("/");
  if (PUBLICS.includes(dossier) || (dossier === "api" && suite === "rappels")) return "public";
  return !dossier || PRIVES.includes(dossier) ? "prive" : "absent";
}
