import { inflateRawSync } from "node:zlib";

export const MAX_FICHIER = 10 * 1024 * 1024;
const MAX_DECOMPRESSE = 80 * 1024 * 1024, MAX_ENTREES = 3000;
export type Extension = "pdf" | "docx" | "xlsx" | "csv" | "txt";

/** Erreur dont le message est écrit pour l'utilisateur. */
export class FichierRefuse extends Error {}

const COLLE = "copie le texte de ton programme et colle-le ici.";
export const ILLISIBLE = `Je n'arrive pas à lire ce fichier. Ouvre-le, ${COLLE}`;
export const SCANNE = `Ce PDF contient des images, pas du texte : c'est sûrement un document scanné ou photographié. Je ne peux pas le lire. Si tu as le programme sous une autre forme, ${COLLE}`;
export const PROTEGE = `Ce fichier est protégé par un mot de passe. Enregistre une copie sans mot de passe, ou ${COLLE}`;

export function lireExtension(nom: string): Extension {
  const ext = /\.([a-z0-9]+)$/i.exec(nom)?.[1].toLowerCase();
  if (ext === "doc" || ext === "xls") throw new FichierRefuse(`C'est un ancien format. Dans ${ext === "doc" ? "Word, enregistre-le en .docx" : "Excel, enregistre-le en .xlsx"}, puis réessaie.`);
  if (ext === "docm" || ext === "xlsm") throw new FichierRefuse("Ce fichier contient des macros. Enregistre-le en .docx ou .xlsx, puis réessaie.");
  if (ext === "pdf" || ext === "docx" || ext === "xlsx" || ext === "csv" || ext === "txt") return ext;
  throw new FichierRefuse("Ce type de fichier n'est pas accepté. Choisis un PDF, un document Word, Excel, CSV ou TXT.");
}

/** Contrôle le vrai contenu : une extension se change en deux secondes. */
export function verifierContenu(o: Buffer, ext: Extension): Map<string, Buffer> | null {
  if (!o.length) throw new FichierRefuse("Ce fichier est vide. Choisis-en un autre, ou colle ton texte.");
  if (o.length > MAX_FICHIER) throw new FichierRefuse("Ce fichier dépasse 10 Mo. Colle seulement la partie utile de ton programme.");
  if (ext === "pdf" && !o.subarray(0, 1024).includes("%PDF-")) throw new FichierRefuse(ILLISIBLE);
  if (ext !== "docx" && ext !== "xlsx") return null;
  if (o.readUInt32BE(0) === 0xd0cf11e0) throw new FichierRefuse(PROTEGE); // Word et Excel chiffrés utilisent cette enveloppe
  const contenu = decompresser(o);
  if (!contenu.has("[Content_Types].xml") || ![...contenu.keys()].some((n) => n.startsWith(ext === "docx" ? "word/" : "xl/"))) throw new FichierRefuse(ILLISIBLE);
  return contenu;
}

/** Décompresse avec un plafond réel, pour bloquer les « bombes » : petits fichiers qui deviennent immenses. */
export function decompresser(o: Buffer): Map<string, Buffer> {
  try {
    const fin = o.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    if (fin < 0) throw 0;
    const nombre = o.readUInt16LE(fin + 10);
    let p = o.readUInt32LE(fin + 16), reste = MAX_DECOMPRESSE, compresse = 0;
    if (nombre > MAX_ENTREES || p === 0xffffffff) throw 0;
    const r = new Map<string, Buffer>();
    for (let i = 0; i < nombre; i++) {
      if (o.readUInt32LE(p) !== 0x02014b50) throw 0;
      const methode = o.readUInt16LE(p + 10), taille = o.readUInt32LE(p + 20), n = o.readUInt16LE(p + 28);
      const debut = o.readUInt32LE(p + 42), nom = o.toString("utf8", p + 46, p + 46 + n);
      if (o.readUInt16LE(p + 8) & 1) throw new FichierRefuse(PROTEGE);
      compresse += taille;
      if (compresse > o.length || o.readUInt32LE(debut) !== 0x04034b50) throw 0; // entrées qui se chevauchent
      const donnees = debut + 30 + o.readUInt16LE(debut + 26) + o.readUInt16LE(debut + 28), brut = o.subarray(donnees, donnees + taille);
      if (methode !== 0 && methode !== 8) throw 0;
      const clair = methode === 8 ? inflateRawSync(brut, { maxOutputLength: Math.max(1, reste) }) : brut;
      reste -= clair.length;
      if (reste < 0) throw 0;
      r.set(nom, clair);
      p += 46 + n + o.readUInt16LE(p + 30) + o.readUInt16LE(p + 32);
    }
    return r;
  } catch (e) {
    throw e instanceof FichierRefuse ? e : new FichierRefuse(ILLISIBLE);
  }
}
