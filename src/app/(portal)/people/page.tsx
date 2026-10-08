// Route /people (Current CX): the people on the CX floor, with add, edit and turn off.
import { todayIST } from "@/core/dates";
import { getPeople } from "@/modules/people/queries";
import { PeopleView } from "@/modules/people/components/PeopleView";

export const dynamic = "force-dynamic";

export default async function PeoplePage() {
  const people = await getPeople();
  return <PeopleView people={people} today={todayIST()} />;
}
