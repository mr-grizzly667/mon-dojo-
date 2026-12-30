import type { Metadata } from "next";
import { objectifs } from "@/server/lecture";
import { moi } from "@/server/supabase";
import { Importer } from "./Importer";

export const metadata: Metadata = { title: "Importer un programme" };

export const maxDuration = 60; // lecture des gros fichiers

export default async function Import() {
  const [{ jour, profil }, o] = await Promise.all([moi(), objectifs()]);
  return <Importer qui={profil.id} jour={jour} complet={o.filter((x) => x.statut === "actif").length >= 3} />;
}
