"use client";
// Reads the page again. Robylon is cached for a minute, so numbers change at most that often.
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/core/ui/Button";

export function Refresh() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return <Button disabled={pending} onClick={() => start(() => router.refresh())}>{pending ? "Reading…" : "Refresh"}</Button>;
}
