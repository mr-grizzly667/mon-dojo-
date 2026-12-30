import { analyser, type Source } from "@/domain/analyse";
import { decoderTexte } from "@/domain/analyse/fichier";
import { enTexte } from "@/domain/analyse/document";
import { MAX_CARACTERES, type Bloc } from "@/domain/analyse/types";
import { FichierRefuse, ILLISIBLE, lireExtension, verifierContenu } from "./verifier";

/** Lit un fichier contrôlé et le comprend. Rien n'y est jamais exécuté : ni macro, ni formule, ni script. */
export async function lireFichier(nom: string, o: Buffer, jour: string) {
  const ext = lireExtension(nom), contenu = verifierContenu(o, ext);
  let source: Source, texte: string, avertissements: string[] = [];
  if (ext === "csv" || ext === "txt") {
    const r = decoderTexte(nom, o);
    if (!r.ok) throw new FichierRefuse(r.erreur);
    texte = r.texte;
    source = { type: ext === "csv" ? "csv" : "texte", contenu: texte };
  } else {
    let blocs: Bloc[];
    try {
      // Chaque lecteur n'est chargé que s'il sert.
      if (ext === "pdf") ({ blocs, avertissements } = await (await import("./pdf")).lirePdf(o));
      else if (ext === "docx") blocs = await (await import("./word")).lireWord(o);
      else blocs = await (await import("./excel")).lireExcel(o, contenu!);
    } catch (e) { throw e instanceof FichierRefuse ? e : new FichierRefuse(ILLISIBLE); }
    texte = enTexte(blocs);
    if (texte.length > MAX_CARACTERES) throw new FichierRefuse("Ce programme est trop long. Colle seulement la partie que tu veux suivre.");
    if (!texte.trim()) throw new FichierRefuse("Ce fichier ne contient pas de texte. Si ton programme est une image, recopie-le ici.");
    source = { type: "document", blocs };
  }
  const programme = await analyser(source, jour);
  return { programme: { ...programme, avertissements: [...avertissements, ...programme.avertissements] }, ext, texte: texte.replaceAll("\0", "") };
}
