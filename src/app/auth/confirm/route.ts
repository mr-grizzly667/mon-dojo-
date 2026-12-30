import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { creerClient } from "@/server/supabase";

/** Arrivée depuis un lien reçu par e-mail. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  // Liste fermée : un lien piégé ne peut pas rediriger vers un autre site.
  const suite = q.get("suite") === "/nouveau-mot-de-passe" ? "/nouveau-mot-de-passe" : "/";
  const code = q.get("code"), jeton = q.get("token_hash"), type = q.get("type") as EmailOtpType | null;
  const sb = await creerClient();
  const { error } = code ? await sb.auth.exchangeCodeForSession(code)
    : jeton && type ? await sb.auth.verifyOtp({ token_hash: jeton, type }) : { error: true };
  return NextResponse.redirect(new URL(error ? "/connexion?lien=expire" : suite, req.url));
}
