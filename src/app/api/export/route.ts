import { connecte } from "@/server/supabase";

/** Toutes les données de la personne, dans un fichier lisible par d'autres outils. */
export async function GET() {
  const { sb, jour } = await connecte();
  const limite = await sb.rpc("limiter", { p_action: "export", p_max: 10 });
  if (limite.error) return new Response("Tu as déjà téléchargé tes données plusieurs fois. Réessaie dans une heure.", { status: 429, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const { data, error } = await sb.rpc("exporter_donnees");
  if (error) return new Response("Le fichier n'a pas pu être préparé. Réessaie dans un instant.", { status: 502, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  await sb.rpc("journaliser", { p_action: "donnees_exportees" });
  // Envoi en continu : un gros programme importé peut dépasser la taille d'une réponse simple.
  return new Response(new Blob([JSON.stringify(data, null, 2)]).stream(), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="mon-dojo-${jour}.json"`, "Cache-Control": "no-store" },
  });
}
