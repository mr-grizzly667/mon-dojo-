export default function Chargement() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Chargement</span>
      {[16, 40, 24, 24].map((h, i) => <div key={i} className="carte animate-pulse" style={{ height: h * 4 }} />)}
    </div>
  );
}
