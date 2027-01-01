"use client";
// The latest chats of the signed-in TL, on the start screen.
import { useRouter } from "next/navigation";
import type { Chat } from "../queries";
import { ChatRows } from "./ChatRows";

export function Recent({ chats }: { chats: Chat[] }) {
  const router = useRouter();
  if (!chats.length) return null;
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold">Recent</h2>
      <ChatRows chats={chats} onArchived={() => router.refresh()} />
    </section>
  );
}
