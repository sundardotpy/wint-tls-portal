"use client";
// The signed-in user menu: the avatar in the left nav opens settings, notifications and sign out.

import { startTransition } from "react";
import { Bell, LogOut, Settings } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Avatar } from "../ui/Avatar";
import { logout } from "@/app/login/actions";
import { openSettings } from "./settings-events";

export function UserMenu({ user, avatarUrl }: { user: string; avatarUrl?: string | null }) {
  return (
    // Not modal: Settings opens a dialog from here, and two locks on the page would fight over it.
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger aria-label="Account menu" className="cursor-pointer rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-sunken transition-shadow hover:ring-brand-600/40 focus-visible:outline-none focus-visible:ring-brand-600 data-[state=open]:ring-brand-600/60">
        <Avatar name={user} src={avatarUrl} size={38} strong className="rounded-full text-[14px]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" sideOffset={10} className="w-60">
        <DropdownMenuLabel className="text-[15px] font-semibold">{user}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => openSettings("account")}><Settings />Settings</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => openSettings("prefs")}><Bell />Notifications</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => startTransition(() => logout())}><LogOut />Logout</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
