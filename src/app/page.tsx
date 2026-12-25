"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Genie } from "@/components/Genie";
import { useMe } from "@/components/useMe";

export default function Home() {
  const { me } = useMe();
  const router = useRouter();
  useEffect(() => { if (me === null) router.replace("/login"); }, [me, router]);
  if (!me) return <div className="flex h-full items-center justify-center text-stone-400">Loading…</div>;
  return (
    <Genie
      me={me}
      onLogout={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.replace("/login");
      }}
    />
  );
}
