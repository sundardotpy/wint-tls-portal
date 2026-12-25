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

export type CheckPerson = TeamPerson & { /** Last day up to today the sheet had them. */ lastOn: string | null };
/** gone: not on the sheet. moved: in another TL's team. noTeam: on the sheet, but in nobody's team. */
export type PeopleChange = { id: number; name: string } & ({ kind: "gone"; lastOn: string } | { kind: "moved"; tlId: number; tl: string } | { kind: "noTeam" });

/** What the sheet says has changed. Only associates and TLs, and only people the sheet has had before: a new joiner may not be on it yet. */
export function peopleChanges(onSheet: Set<number>, pods: Pod[], people: CheckPerson[]): PeopleChange[] {
  const inPod = new Set(pods.flatMap((p) => p.members.map((m) => matchPerson(m, people)?.person.id)));
  const floor = people.filter((p) => p.team === "ir" || p.team === "tl");
  const gone = floor.filter((p) => p.lastOn && !onSheet.has(p.id)); // even if a team table, which is redone monthly, still lists them
  const noTeam = pods.length ? floor.filter((p) => p.team === "ir" && p.tlId !== null && onSheet.has(p.id) && !inPod.has(p.id)) : [];
  return [
    ...gone.map((p) => ({ id: p.id, name: p.name, kind: "gone" as const, lastOn: p.lastOn! })),
    ...tlChanges(pods, people).filter((c) => onSheet.has(c.id)).map((c) => ({ ...c, kind: "moved" as const })),
    ...noTeam.map((p) => ({ id: p.id, name: p.name, kind: "noTeam" as const })),
  ];
}

/** Drops what has been dealt with since the check. `people` are the active ones. */
export const stillOpen = (items: PeopleChange[], people: Pick<TeamPerson, "id" | "tlId">[]) => items.filter((i) => {
  const p = people.find((x) => x.id === i.id);
  return p && (i.kind === "gone" || (i.kind === "moved" ? p.tlId !== i.tlId : p.tlId !== null));
});
