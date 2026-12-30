"use client";
import { useEffect } from "react";
/** Retient l'invitation pendant la création du compte. */
export function GarderInvitation({ code }: { code: string }) {
  useEffect(() => { document.cookie = `invitation=${code}; max-age=604800; path=/; samesite=lax`; }, [code]);
  return null;
}
