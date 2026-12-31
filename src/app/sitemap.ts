import type { MetadataRoute } from "next";
import { SITE } from "@/domain/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["bienvenue", "tarifs", "questions", "contact", "inscription", "connexion", "conditions", "confidentialite"].map((p) => ({ url: new URL(`/${p}`, SITE).href }));
}
