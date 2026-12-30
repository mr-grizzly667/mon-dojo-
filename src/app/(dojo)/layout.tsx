import { Navigation } from "@/components/Navigation";

export default function Dojo({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main className="mx-auto flex max-w-lg flex-col gap-4 p-5 pb-28">{children}</main>
      <Navigation />
    </>
  );
}
