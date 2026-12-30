import type { Retour } from "@/server/types";

export function Message({ retour }: { retour: Retour }) {
  return (
    <div aria-live="polite">
      {retour.erreur && <p className="rounded-xl border-2 border-alerte px-4 py-3 font-semibold text-alerte">{retour.erreur}</p>}
      {retour.ok && <p className="rounded-xl bg-teinte px-4 py-3 font-semibold">{retour.ok}</p>}
    </div>
  );
}
