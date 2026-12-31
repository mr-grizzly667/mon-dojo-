import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = /^\/(bienvenue|connexion|inscription|mot-de-passe|auth|invitation|confidentialite|tarifs|api\/rappels)(\/|$)/;

const DEV = process.env.NODE_ENV === "development";
const regles = (nonce: string) => [
  "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${DEV ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:",
  `connect-src 'self' ${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).origin}${DEV ? " ws:" : ""}`, "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

/** Prolonge la session et protège les pages privées. */
export async function proxy(req: NextRequest) {
  // Seuls les scripts de l'app, marqués par ce code à usage unique, peuvent s'exécuter.
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64"), csp = regles(nonce);
  const suite = () => {
    const headers = new Headers(req.headers);
    headers.set("x-nonce", nonce);
    headers.set("content-security-policy", csp);
    const r = NextResponse.next({ request: { headers } });
    r.headers.set("Content-Security-Policy", csp);
    return r;
  };
  let res = suite();
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (liste) => {
        liste.forEach(({ name, value }) => req.cookies.set(name, value));
        res = suite();
        liste.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await sb.auth.getClaims();
  if (!data?.claims && !PUBLIC.test(req.nextUrl.pathname)) {
    // Un visiteur découvre d'abord le dojo ; un lien précis mène à la connexion.
    const redirection = NextResponse.redirect(new URL(req.nextUrl.pathname === "/" ? "/bienvenue" : "/connexion", req.url));
    res.cookies.getAll().forEach((c) => redirection.cookies.set(c));
    return redirection;
  }
  return res;
}

export const config = { matcher: ["/((?!_next/|manifest.webmanifest|sw.js|hors-ligne.html|.*\\.(?:svg|png|ico|csv)$).*)"] };
