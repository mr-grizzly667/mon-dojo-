import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Mon Dojo", template: "%s · Mon Dojo" },
  description: "Atteins tes objectifs, une mission par jour.",
  applicationName: "Mon Dojo",
  appleWebApp: { capable: true, title: "Mon Dojo" },
  icons: { icon: "/icone-192.png", apple: "/icone-180.png" },
};
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#eef1f7" }, { media: "(prefers-color-scheme: dark)", color: "#0f1527" }],
  viewportFit: "cover",
};

export default async function Racine({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("theme")?.value;
  return (
    <html lang="fr" data-theme={theme === "clair" || theme === "sombre" ? theme : undefined}>
      <body>{children}</body>
    </html>
  );
}
