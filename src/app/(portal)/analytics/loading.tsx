// Loading screen for /analytics: the last read kept in this browser, or the skeleton on a first visit.
import { LastSnapshot } from "@/modules/analytics/components/Snapshot";
import Skeleton from "../loading";

export default function Loading() {
  return <LastSnapshot><Skeleton /></LastSnapshot>;
}
