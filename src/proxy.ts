import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = /^\/(connexion|inscription|mot-de-passe|auth|invitation|api\/rappels)(\/|$)/;

/** Prolonge la session et protège les pages privées. */
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (liste) => {
        liste.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        liste.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await sb.auth.getClaims();
  if (!data?.claims && !PUBLIC.test(req.nextUrl.pathname)) {
    const redirection = NextResponse.redirect(new URL("/connexion", req.url));
    res.cookies.getAll().forEach((c) => redirection.cookies.set(c));
    return redirection;
  }
  return res;
}

export const config = { matcher: ["/((?!_next/|manifest.webmanifest|sw.js|.*\\.(?:svg|png|ico|csv)$).*)"] };
