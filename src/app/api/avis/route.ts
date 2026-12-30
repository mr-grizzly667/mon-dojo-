import { nombreAvis } from "@/server/lecture-equipes";

/** Nombre de notifications non lues, pour la pastille du menu. */
export async function GET() {
  return Response.json({ n: await nombreAvis() }, { headers: { "cache-control": "no-store" } });
}
