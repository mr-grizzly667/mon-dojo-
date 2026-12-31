import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import { cookies } from "next/headers";
import { Decor } from "@/components/Decor";
import { SITE } from "@/domain/site";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin", "latin-ext"], variable: "--manrope", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Mon Dojo", template: "%s · Mon Dojo" },
  description: "Atteins tes objectifs, une mission par jour.",
  applicationName: "Mon Dojo",
  appleWebApp: { capable: true, title: "Mon Dojo" },
  openGraph: { type: "website", locale: "fr_FR", siteName: "Mon Dojo", images: [{ url: "/icone-512.png", width: 512, height: 512, alt: "Mon Dojo" }] },
  icons: { icon: "/icone-192.png", apple: "/icone-180.png" },
};
/** Sombre par défaut. « auto » suit l'appareil, seulement si la personne l'a choisi. */
async function lireTheme() {
  const t = (await cookies()).get("theme")?.value;
  return t === "clair" || t === "auto" ? t : "sombre";
}
const CLAIR = "#e9f3ec", SOMBRE = "#102622";

export async function generateViewport(): Promise<Viewport> {
  const t = await lireTheme();
  return {
    themeColor: t === "auto" ? [{ media: "(prefers-color-scheme: light)", color: CLAIR }, { media: "(prefers-color-scheme: dark)", color: SOMBRE }] : t === "clair" ? CLAIR : SOMBRE,
    viewportFit: "cover",
  };
}

export default async function Racine({ children }: { children: React.ReactNode }) {
  const theme = await lireTheme();
  return (
    <html lang="fr" className={manrope.variable} data-theme={theme === "auto" ? undefined : theme}>
      <body><Decor />{children}</body>
    </html>
  );
}
