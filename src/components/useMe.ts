"use client";
import { useCallback, useEffect, useState } from "react";

export type Me = {
  id: string; email: string; name: string; diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[]; city: string; address: string; budget: number; isEval: boolean;
};

/** Loads the logged-in user from /api/auth/me. me === null means logged out. */
export function useMe() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const reload = useCallback(async () => {
    const r = await fetch("/api/auth/me", { cache: "no-store" });
    setMe(r.ok ? await r.json() : null);
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { me, reload, setMe };
}
