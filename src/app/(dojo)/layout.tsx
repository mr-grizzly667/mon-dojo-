import { HorsLigne } from "@/components/HorsLigne";
import { Navigation } from "@/components/Navigation";
import { moi } from "@/server/supabase";

export default async function Dojo({ children }: { children: React.ReactNode }) {
  const { profil } = await moi();
  return (
    <>
      <main className="mx-auto flex max-w-lg flex-col gap-4 p-5 pb-28"><HorsLigne qui={profil.id} />{children}</main>
      <Navigation />
    </>
  );
}
