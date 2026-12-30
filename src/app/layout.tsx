import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { cookies } from "next/headers";
import { Decor } from "@/components/Decor";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin", "latin-ext"], variable: "--manrope", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Mon Dojo", template: "%s · Mon Dojo" },
  description: "Atteins tes objectifs, une mission par jour.",
  applicationName: "Mon Dojo",
  appleWebApp: { capable: true, title: "Mon Dojo" },
  icons: { icon: "/icone-192.png", apple: "/icone-180.png" },
};
export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#e9f3ec" }, { media: "(prefers-color-scheme: dark)", color: "#0e1f1d" }],
  viewportFit: "cover",
};

export default async function Racine({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("theme")?.value;
  return (
    <html lang="fr" className={manrope.variable} data-theme={theme === "clair" || theme === "sombre" ? theme : undefined}>
      <body><Decor />{children}</body>
    </html>
  );
}
