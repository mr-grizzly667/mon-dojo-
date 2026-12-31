/** Adresse publique du site, pour les moteurs de recherche et les aperçus de liens. */
const { NEXT_PUBLIC_SITE_URL: choisie, VERCEL_PROJECT_PRODUCTION_URL: vercel } = process.env;
export const SITE = choisie || (vercel ? `https://${vercel}` : "http://localhost:3000");
