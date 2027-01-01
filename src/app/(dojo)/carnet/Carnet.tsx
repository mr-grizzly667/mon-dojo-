"use client";
import { useState, useTransition } from "react";
import { Message } from "@/components/Message";
import { dire } from "@/domain/dates";
import { filtrerNotes, type NoteCarnet } from "@/domain/motivation/carnet";
import { corrigerNote } from "@/server/actions";

const PAGE = 20;

export function Carnet({ notes, objectifs }: { notes: NoteCarnet[]; objectifs: { id: string; nom: string; icone: string }[] }) {
  const [texte, setTexte] = useState(""), [objectif, setObjectif] = useState(""), [nombre, setNombre] = useState(PAGE);
  const trouvees = filtrerNotes(notes, texte, objectif), noms = new Map(objectifs.map((o) => [o.id, `${o.icone} ${o.nom}`]));
  return (
    <>
      {notes.length > 3 && <label><span className="etiquette">Chercher dans mes notes</span><input className="champ" type="search" value={texte} onChange={(e) => { setTexte(e.target.value); setNombre(PAGE); }} /></label>}
      {objectifs.length > 1 && <label><span className="etiquette">Objectif</span><select className="champ" value={objectif} onChange={(e) => { setObjectif(e.target.value); setNombre(PAGE); }}>
        <option value="">Tous mes objectifs</option>{objectifs.map((o) => <option key={o.id} value={o.id}>{o.icone} {o.nom}</option>)}</select></label>}
      <p role="status" className="text-doux">{trouvees.length === 0 ? "Aucune note trouvée." : trouvees.length === 1 ? "1 note" : `${trouvees.length} notes`}</p>
      {trouvees.length > 0 && <ul className="flex flex-col gap-3">{trouvees.slice(0, nombre).map((n) => <Note key={n.id} n={n} objectif={noms.get(n.objectif) ?? ""} />)}</ul>}
      {trouvees.length > nombre && <button className="btn-bord" onClick={() => setNombre(nombre + PAGE)}>Voir plus de notes</button>}
    </>
  );
}

function Note({ n, objectif }: { n: NoteCarnet; objectif: string }) {
  const [ouvert, setOuvert] = useState(false), [note, setNote] = useState(n.note), [erreur, setErreur] = useState<string>(), [occupe, demarrer] = useTransition();
  const enregistrer = () => demarrer(async () => { const r = await corrigerNote(n.id, note).catch(() => ({ erreur: "Pas de connexion. Réessaie dans un instant." })); setErreur(r.erreur); if (!r.erreur) setOuvert(false); });
  return (
    <li className="carte flex flex-col gap-2">
      <p className="text-sm text-doux wrap-anywhere"><span className="inline-block first-letter:uppercase">{dire(n.date, true)}</span> · {objectif}</p>
      <h2 className="text-base wrap-anywhere">{n.titre}</h2>
      {ouvert ? <>
        <label><span className="etiquette">Ma note</span><textarea className="champ" rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {!note.trim() && <p className="text-sm text-doux">Sans texte, cette note sera effacée pour de bon.</p>}
        <Message retour={{ erreur }} />
        <button className="btn-bord" disabled={occupe || note.trim() === n.note} onClick={enregistrer}>{occupe ? "Un instant…" : note.trim() ? "Enregistrer la note" : "Effacer la note"}</button>
        <button className="btn-texte" onClick={() => { setNote(n.note); setErreur(undefined); setOuvert(false); }}>Annuler</button>
      </> : <>
        <p className="whitespace-pre-wrap wrap-anywhere">{n.note}</p>
        <button className="btn-texte -ml-3 self-start" onClick={() => { setNote(n.note); setOuvert(true); }}>Modifier<span className="sr-only"> la note : {n.titre}</span></button>
      </>}
    </li>
  );
}
