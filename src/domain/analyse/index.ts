import Papa from "papaparse";
import type { Jour } from "../dates";
import { analyserDocument } from "./document";
import { analyserTableau } from "./tableau";
import { analyserTexte } from "./texte";
import type { Bloc, Programme } from "./types";

export type Source = { type: "texte" | "csv"; contenu: string } | { type: "document"; blocs: Bloc[] };

/**
 * Point d'entrée unique de l'analyse. Pour utiliser une IA plus tard,
 * il suffit de remplacer cette fonction : elle doit rendre un `Programme`.
 */
export async function analyser(source: Source, aujourdhui: Jour): Promise<Programme> {
  if (source.type === "document") return analyserDocument(source.blocs, aujourdhui);
  const contenu = source.contenu.replace(/^\ufeff/, "");
  // Un tableau copié depuis Excel arrive avec des tabulations.
  const lignes = contenu.split("\n").filter((l) => l.trim());
  const colle = source.type === "texte" && lignes.length > 1 && lignes.filter((l) => l.trim().includes("\t")).length >= lignes.length * 0.7;
  if (source.type === "csv" || colle) {
    const { data } = Papa.parse<string[]>(contenu, { delimiter: colle ? "\t" : "", delimitersToGuess: [";", ",", "\t", "|"], skipEmptyLines: "greedy" });
    return analyserTableau(data, aujourdhui);
  }
  return analyserTexte(contenu, aujourdhui);
}
