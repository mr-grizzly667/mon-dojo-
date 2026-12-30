/** Cadran ouvert en bas, comme un thermostat. `part` va de 0 à 1. */
export function Anneau({ part, graduations = false, className = "", children }: { part: number; graduations?: boolean; className?: string; children: React.ReactNode }) {
  const p = Math.min(1, Math.max(0, part)), a = ((-135 + 270 * p) * Math.PI) / 180, arc = "M59.3 200.7A100 100 0 1 1 200.7 200.7";
  return (
    <div className={`relative grid aspect-square place-items-center ${className}`}>
      <svg viewBox="0 0 260 260" className="absolute inset-0 size-full overflow-visible" fill="none" strokeLinecap="round" aria-hidden="true">
        <defs><linearGradient id="brise" x1="0" y1="1" x2="1" y2="0"><stop stopColor="#3dc8b4" /><stop offset=".55" stopColor="#75e8c7" /><stop offset="1" stopColor="#d5f58f" /></linearGradient></defs>
        <path d={arc} strokeWidth="22" style={{ stroke: "var(--trait)" }} />
        {graduations && Array.from({ length: 31 }, (_, i) => <path key={i} d={`M130 ${i % 5 ? 56 : 52}V60`} transform={`rotate(${-135 + 9 * i} 130 130)`} strokeWidth={i % 5 ? 1.5 : 2.5} style={{ stroke: "var(--encre)", opacity: i / 30 <= p ? .9 : .3 }} />)}
        {p > 0 && <path d={arc} className="anneau" pathLength={100} strokeDasharray="100 200" strokeDashoffset={100 - p * 100} strokeWidth="22" stroke="url(#brise)" />}
        {graduations && <circle cx={130 + 100 * Math.sin(a)} cy={130 - 100 * Math.cos(a)} r="8" fill="#fff" stroke="#12302b" strokeOpacity=".35" />}
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}
