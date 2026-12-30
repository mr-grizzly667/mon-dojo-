import { Onglets } from "@/components/Onglets";

export function OngletsEvolution({ ici }: { ici: "objectif" | "ensemble" }) {
  return <Onglets nom="Type de statistiques" liens={[{ href: "/evolution", nom: "Par objectif", actif: ici === "objectif" }, { href: "/statistiques", nom: "Vue d'ensemble", actif: ici === "ensemble" }]} />;
}
