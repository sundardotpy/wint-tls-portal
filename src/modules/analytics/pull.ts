// The morning pull list: who is holding chats while off, or with nothing marked in today's roster. Pure, so it can be tested.
import { STATUS_LABEL, isWorking, type Status } from "@/core/channels";
import type { AgentLoad } from "./agents";

/** Null when the roster has nothing for the day: listing every agent as "not marked" would be wrong. */
export function pullList(loads: AgentLoad[], roster: Map<number, Status>) {
  if (!roster.size) return null;
  return loads
    .filter((a) => a.chats > 0)
    .flatMap((a) => {
      const status = roster.get(a.id);
      return status && isWorking(status) ? [] : [{ id: a.id, name: a.name, chats: a.chats, why: status ? STATUS_LABEL[status] : "Not marked" }];
    })
    .sort((a, b) => b.chats - a.chats || a.name.localeCompare(b.name));
}
