import type { MetadataRoute } from "next";
import { SITE } from "@/domain/site";

/** Les pages privées demandent une connexion : un moteur de recherche n'y entre pas. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/", "/invitation/"] }, sitemap: new URL("/sitemap.xml", SITE).href };
}
