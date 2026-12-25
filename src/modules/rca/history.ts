// The History panel's list: searched, then split by when each chat was last used (IST).
import { mondayOf, todayIST } from "@/core/dates";
import type { Chat } from "./queries";

export function groupChats(chats: Chat[], query: string, today = todayIST()): { title: string; chats: Chat[] }[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = chats.filter((c) => { const text = `${c.title} ${c.caseKey ?? ""}`.toLowerCase(); return words.every((w) => text.includes(w)); });
  const monday = mondayOf(today);
  return [
    { title: "Today", chats: found.filter((c) => c.day >= today) },
    { title: "This week", chats: found.filter((c) => c.day < today && c.day >= monday) },
    { title: "Older", chats: found.filter((c) => c.day < today && c.day < monday) },
  ].filter((g) => g.chats.length);
}
