"use client";
import { NOMS_JOURS } from "@/domain/dates";
import { COULEURS, ICONES } from "@/domain/objectif/schema";

export function ChoixRythme({ jours, minutes, changer }: {
  jours: number[]; minutes: number; changer: (m: { jours?: number[]; minutes?: number }) => void;
}) {
  return (
    <>
      <fieldset>
        <legend className="etiquette">Temps par jour</legend>
        <div className="grid grid-cols-3 gap-2">
          {[15, 30, 45, 60, 90].map((m) => (
            <label key={m} className="choix"><input type="radio" name="minutes" className="sr-only" checked={minutes === m} onChange={() => changer({ minutes: m })} />{m < 60 ? `${m} min` : m === 60 ? "1 h" : "1 h 30"}</label>
          ))}
          <label className="relative"><span className="sr-only">Autre durée en minutes</span>
            <input className="champ px-2 text-center" type="number" inputMode="numeric" min={5} max={600} placeholder="Autre"
              value={[15, 30, 45, 60, 90].includes(minutes) || !minutes ? "" : minutes} onChange={(e) => changer({ minutes: Number(e.target.value) })} /></label>
        </div>
      </fieldset>
      <fieldset>
        <legend className="etiquette">Jours prévus</legend>
        <div className="grid grid-cols-3 gap-2">
          {NOMS_JOURS.map((n, i) => (
            <label key={n} className="choix"><input type="checkbox" className="sr-only" checked={jours.includes(i + 1)}
              onChange={() => changer({ jours: jours.includes(i + 1) ? jours.filter((j) => j !== i + 1) : [...jours, i + 1].sort() })} />{n}</label>
          ))}
        </div>
        <p className="mt-2 text-sm text-doux">Les autres jours sont des jours de repos.</p>
      </fieldset>
    </>
  );
}

export function ChoixApparence({ icone, couleur, changer }: {
  icone: string; couleur: string; changer: (m: { icone?: string; couleur?: keyof typeof COULEURS }) => void;
}) {
  return (
    <>
      <fieldset>
        <legend className="etiquette">Image</legend>
        <div className="grid grid-cols-6 gap-2">
          {ICONES.map((i) => <label key={i} className="choix px-0 text-2xl"><input type="radio" name="icone" className="sr-only" checked={icone === i} onChange={() => changer({ icone: i })} />{i}</label>)}
        </div>
      </fieldset>
      <fieldset>
        <legend className="etiquette">Couleur</legend>
        <div className="grid grid-cols-6 gap-2">
          {Object.entries(COULEURS).map(([nom, hex]) => (
            <label key={nom} className="grid min-h-12 cursor-pointer place-items-center rounded-2xl text-xl font-bold text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-soleil" style={{ background: hex }}>
              <input type="radio" name="couleur" className="sr-only" aria-label={nom} checked={couleur === nom} onChange={() => changer({ couleur: nom as keyof typeof COULEURS })} />
              <span aria-hidden="true">{couleur === nom ? "✓" : ""}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
