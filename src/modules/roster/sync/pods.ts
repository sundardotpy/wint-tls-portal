// Turns the sheet's "New Team" table (a TL's column of people) into tl_id changes. Pure; the route decides whether to write them.
import { matchPerson, type PersonRef } from "./parse";
import type { Pod } from "./sheet";

export type PodPerson = PersonRef & { tlId: number | null };
export type PodChange = { id: number; name: string; tlId: number; tl: string };

export function podChanges(pods: Pod[], people: PodPerson[]) {
  const changes: PodChange[] = [];
  const unmatched: string[] = [];
  for (const pod of pods) {
    const tl = matchPerson(pod.tl, people)?.person;
    if (!tl) { unmatched.push(`TL ${pod.tl}`); continue; }
    for (const m of pod.members) {
      const p = matchPerson(m, people)?.person as PodPerson | undefined;
      if (!p) unmatched.push(m);
      else if (p.team !== "tl" && p.tlId !== tl.id) changes.push({ id: p.id, name: p.name, tlId: tl.id, tl: tl.name });
    }
  }
  return { changes, unmatched };
}
