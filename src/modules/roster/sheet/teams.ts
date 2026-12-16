// The "New Team" table says who sits under which TL. This turns it into the changes to make. Pure.
import type { Pod } from "./grid";
import { matchPerson, type PersonRef } from "./parse";

export type TeamPerson = PersonRef & { tlId: number | null };
export type TlChange = { id: number; name: string; tlId: number; tl: string };

export function tlChanges(pods: Pod[], people: TeamPerson[]) {
  const changes: TlChange[] = [];
  for (const pod of pods) {
    const tl = matchPerson(pod.tl, people)?.person;
    if (tl?.team !== "tl") continue;
    for (const member of pod.members) {
      const p = matchPerson(member, people)?.person as TeamPerson | undefined;
      // Only associates have a TL in the database; names that match nobody are already reported from the roster itself.
      if (p?.team === "ir" && p.tlId !== tl.id) changes.push({ id: p.id, name: p.name, tlId: tl.id, tl: tl.name });
    }
  }
  return changes;
}
