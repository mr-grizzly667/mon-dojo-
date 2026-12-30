import { HorsLigne } from "@/components/HorsLigne";
import { Navigation } from "@/components/Navigation";
import { momentDuJour } from "@/domain/dates";
import { moi } from "@/server/supabase";

export default async function Dojo({ children }: { children: React.ReactNode }) {
  const { profil } = await moi();
  return (
    <div data-moment={momentDuJour(profil.fuseau)} className="lg:pl-32">
      <main className="page"><HorsLigne qui={profil.id} />{children}</main>
      <Navigation />
    </div>
  );
}
