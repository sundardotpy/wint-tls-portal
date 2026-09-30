"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { MODULES } from "@/modules/registry";
import { MODULE_ICON } from "./icons";
import { cn } from "../ui/cn";
import { Avatar } from "../ui/Avatar";
import { logout } from "@/app/login/actions";

export function Sidebar({ user, avatarUrl }: { user: string; avatarUrl?: string | null }) {
  const path = usePathname();
  const live = MODULES.filter((m) => m.enabled);
  const later = MODULES.filter((m) => !m.enabled);
  return (
    <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r border-line bg-surface px-4 pb-4 pt-5 md:flex">
      <div className="mb-5 flex items-center gap-2.5 px-2">
        <Image src="/wint-logo-hd.png" alt="Wint Wealth" width={80} height={80} className="size-8 rounded-lg" />
        <div>
          <p className="text-[15px] font-bold leading-5">CX TL Portal</p>
          <p className="text-[11px] font-medium text-ink-3">Wint Wealth · CX</p>
        </div>
      </div>
      <nav className="flex flex-col gap-1" aria-label="Modules">
        {live.map((m) => {
          const Icon = MODULE_ICON[m.icon];
          const active = path.startsWith(m.href);
          return (
            <Link key={m.key} href={m.href} aria-current={active ? "page" : undefined}
              className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm",
                active ? "bg-brand-50 font-semibold text-brand-700" : "font-medium text-ink-2 hover:bg-sunken")}>
              <Icon className={cn("size-5", active ? "text-brand-600" : "text-ink-2")} />
              {m.label}
            </Link>
          );
        })}
        <p className="px-3 pb-1.5 pt-5 text-[10px] font-semibold tracking-wider text-ink-3">COMING LATER</p>
        {later.map((m) => {
          const Icon = MODULE_ICON[m.icon];
          return (
            <span key={m.key} aria-disabled className="flex cursor-default items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-3">
              <Icon className="size-5 opacity-50" />
              {m.label}
              <span className="text-[10px] font-semibold">Soon</span>
            </span>
          );
        })}
      </nav>
      <div className="mt-auto flex items-center gap-2.5 rounded-xl bg-canvas px-3 py-2.5">
        <Avatar name={user} src={avatarUrl} size={32} className="bg-brand-100 text-brand-700" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold">{user}</p>
          <p className="text-[11px] text-ink-3">Signed in with team key</p>
        </div>
        <form action={logout}>
          <button title="Sign out" aria-label="Sign out" className="rounded-md p-1.5 text-ink-3 hover:bg-sunken hover:text-ink"><LogOut className="size-4" /></button>
        </form>
      </div>
    </aside>
  );
}
