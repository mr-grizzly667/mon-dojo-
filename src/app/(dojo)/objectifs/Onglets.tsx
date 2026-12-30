import { Onglets } from "@/components/Onglets";

export function OngletsObjectifs({ ici }: { ici: "programmes" | "cibles" }) {
  return <Onglets nom="Types d'objectifs" liens={[{ href: "/objectifs", nom: "Programmes", actif: ici === "programmes" }, { href: "/objectifs/cibles", nom: "Cibles chiffrées", actif: ici === "cibles" }]} />;
}
