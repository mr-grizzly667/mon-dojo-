import Link from "next/link";
export default function Absente() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 p-5">
      <h1>Cette page n'existe pas</h1>
      <p>Le lien est peut-être ancien, ou l'élément a été supprimé.</p>
      <Link className="btn" href="/">Revenir à aujourd'hui</Link>
    </main>
  );
}
