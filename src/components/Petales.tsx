/** Une pluie de pétales, une seule fois, pour fêter une réussite. */
export function Petales() {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 26 }, (_, i) => (
        <i key={i} className="absolute -top-4 h-3 w-4 rounded-[90%_10%] opacity-90"
          style={{ left: `${(i * 37) % 100}%`, background: ["#f3b6bd", "#8ef0d6", "#ffc61a", "#e3fbb0"][i % 4], "--vx": `${((i * 53) % 140) - 70}px`, "--r": `${360 + ((i * 97) % 540)}deg`, animation: `chute ${2.6 + (i % 7) * .35}s ${(i % 9) * .12}s ease-in both` } as React.CSSProperties} />))}
    </div>
  );
}
