import { Onglets } from "@/components/Onglets";

export const OngletsProjets = ({ actif }: { actif: "projets" | "equipes" }) =>
  <Onglets nom="Projets et équipes" liens={[{ href: "/projets", nom: "Projets", actif: actif === "projets" }, { href: "/equipes", nom: "Équipes", actif: actif === "equipes" }]} />;
