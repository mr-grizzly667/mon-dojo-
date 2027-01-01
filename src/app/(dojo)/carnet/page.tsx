import type { Metadata } from "next";
import { presenter } from "@/domain/motivation/titre";
import { carnet, objectifs } from "@/server/lecture";
import { Carnet } from "./Carnet";

export const metadata: Metadata = { title: "Mon carnet" };

export default async function Page() {
  const [notes, tous] = await Promise.all([carnet(), objectifs()]);
  const presents = tous.filter((o) => notes.some((n) => n.objectif === o.id)).map((o) => ({ id: o.id, nom: o.nom, icone: o.icone }));
  return (
    <>
      <header><h1>Mon carnet</h1><p className="text-doux">Ce que tu as appris, séance après séance. Personne d'autre ne peut le lire.</p></header>
      {notes.length ? <Carnet notes={notes.map((n) => ({ ...n, titre: presenter(n.titre).titre }))} objectifs={presents} />
        : <section className="carte"><h2>Ta première note s'affichera ici</h2><p>À la fin d'une séance, écris une phrase dans « Ce que j'ai appris ». Je te la rappelle au début de la séance suivante.</p></section>}
    </>
  );
}
