import type { Metadata } from "next";
import Link from "next/link";
import { accesAdmin } from "@/server/lecture-offre";
import { notFound } from "next/navigation";
import { Menu } from "./Menu";

export const metadata: Metadata = { title: { default: "Administration", template: "%s · Administration" }, robots: { index: false } };

export default async function Administration({ children }: { children: React.ReactNode }) {
  const acces = await accesAdmin();
  if (acces === "non") notFound();
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5 p-5 pb-12">
      <header className="flex flex-wrap items-center justify-between gap-2"><p className="font-bold text-vent">Mon Dojo · Administration</p><Link className="btn-texte px-0" href="/">Retour à l'app</Link></header>
      {acces === "oui" && <Menu />}
      <main className="flex flex-col gap-5">{children}</main>
    </div>
  );
}
