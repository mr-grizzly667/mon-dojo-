export default function Chargement() {
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">Chargement</span>
      {[16, 24, 24].map((h, i) => <div key={i} className="animate-pulse rounded-2xl bg-trait" style={{ height: h * 4 }} />)}
    </div>
  );
}
