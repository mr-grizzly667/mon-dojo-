export function ChoixFuseau({ valeur = "Africa/Abidjan" }: { valeur?: string }) {
  const zones = [...new Set(["Africa/Abidjan", valeur, ...Intl.supportedValuesOf("timeZone")])];
  return (
    <div>
      <label className="etiquette" htmlFor="fuseau">Fuseau horaire</label>
      <select id="fuseau" name="fuseau" className="champ" defaultValue={valeur} key={valeur}>
        {zones.map((z) => <option key={z} value={z}>{z.replaceAll("_", " ").replace("/", " : ")}</option>)}
      </select>
      <p className="mt-1 text-sm text-doux">Il sert à savoir quand ta journée commence.</p>
    </div>
  );
}
