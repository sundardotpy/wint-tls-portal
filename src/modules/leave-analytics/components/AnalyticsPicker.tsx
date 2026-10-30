"use client";
// The "which analytics" switch at the top of every analytics page. It lives in the analytics layout, so it stays mounted while the page changes.

import { usePathname } from "next/navigation";
import { NavSegmented } from "@/core/ui/Segmented";

export function AnalyticsPicker() {
  const leave = usePathname().startsWith("/leave-analytics/leave");
  return (
    <NavSegmented label="Choose analytics" value={leave ? "leave" : "work"}
      items={[{ value: "work", label: "Work distribution", href: "/leave-analytics/work-distribution" }, { value: "leave", label: "Leave", href: "/leave-analytics/leave" }]} />
  );
}
