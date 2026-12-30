/** Sensei Kaze, esprit du vent. Dessin original. */
export function Kaze({ className = "size-16" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={`kaze ${className} shrink-0`} aria-hidden="true">
      <path d="M50 10C62-2 82 6 78 19c-3 9-15 6-13-2-7 1-8 7-4 11 18 5 27 19 26 36-1 20-16 30-38 30S13 82 13 63c0-19 13-32 30-35-4-7 0-13 7-18Z" fill="#8fd3e8" stroke="#141d35" strokeWidth="3" strokeLinejoin="round" />
      <path d="M22 45c6-10 16-9 23-1M56 44c7-8 17-9 23 1" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
      <circle className="oeil" cx="36" cy="54" r="4" fill="#141d35" /><circle className="oeil" cx="65" cy="54" r="4" fill="#141d35" />
      <path d="M40 63q10 12 21 0Z" fill="#fff" stroke="#141d35" strokeWidth="3" strokeLinejoin="round" />
      <path d="M15 76q35 9 70 0v9q-35 9-70 0Z" fill="#141d35" />
      <path d="M50 80l-9 17m9-17 11 16" stroke="#141d35" strokeWidth="7" strokeLinecap="round" />
      <circle cx="50" cy="82" r="5" fill="#ffc61a" />
    </svg>
  );
}

export function MotDuSensei({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Kaze />
      <p className="flex-1 rounded-3xl rounded-bl-md bg-teinte px-5 py-4"><span className="sr-only">Sensei Kaze : </span>{children}</p>
    </div>
  );
}
