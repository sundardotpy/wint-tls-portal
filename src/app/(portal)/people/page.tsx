// Route /people (Current CX): the people on the CX floor, with add, edit and turn off.
import { todayIST } from "@/core/dates";
import { getPeople } from "@/modules/people/queries";
import { PeopleView } from "@/modules/people/components/PeopleView";
import { openSuggestions } from "@/modules/roster/sheet/people-check";
import { canManagePods } from "@/modules/people/access";

export const dynamic = "force-dynamic";

export default async function PeoplePage() {
  const [people, canManage, changes] = await Promise.all([getPeople(), canManagePods(), openSuggestions()]);
  return <PeopleView people={people} today={todayIST()} canManage={canManage} changes={changes} />;
}
