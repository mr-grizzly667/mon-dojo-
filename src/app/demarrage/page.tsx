import type { Metadata } from "next";
import { modeles, objectifs } from "@/server/lecture";
import { moi } from "@/server/supabase";
import { Assistant } from "./Assistant";

export const metadata: Metadata = { title: "Nouvel objectif" };

export default async function Demarrage() {
  const [{ jour, profil }, m, o] = await Promise.all([moi(), modeles(), objectifs()]);
  return <Assistant qui={profil.id} modeles={m} jour={jour} premier={!o.length} complet={o.filter((x) => x.statut === "actif").length >= 3} />;
}
