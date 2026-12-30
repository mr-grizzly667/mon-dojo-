import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mon Dojo", short_name: "Mon Dojo", description: "Atteins tes objectifs, une mission par jour.",
    lang: "fr", start_url: "/", display: "standalone", background_color: "#e9f3ec", theme_color: "#0b6659",
    icons: [
      { src: "/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icone-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
