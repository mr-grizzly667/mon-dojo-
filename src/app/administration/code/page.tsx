import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { telephoneRelie } from "@/server/lecture-administration";
import { accesAdmin } from "@/server/lecture-offre";
import { Code } from "./Code";

export const metadata: Metadata = { title: "Code" };
export default async function PageCode() {
  if ((await accesAdmin()) === "oui") redirect("/administration");
  const relie = await telephoneRelie();
  return <section className="carte mx-auto flex w-full max-w-md flex-col gap-4"><h1>{relie ? "Ton code" : "Protéger l'administration"}</h1><Code relie={relie} /></section>;
}
