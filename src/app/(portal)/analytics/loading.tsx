// Loading screen for /analytics, the one page that waits on Robylon: the last read kept in this browser, or a skeleton on a
// first visit. The other pages have none on purpose: they are ready in well under half a second, and React keeps a loading
// screen up for about 300 ms once it shows, so every click flashed grey. The old page stays until the new one is ready.
import { Skeleton } from "@/components/ui/skeleton";
import { LastSnapshot } from "@/modules/analytics/components/Snapshot";

export default function Loading() {
  return (
    <LastSnapshot>
      <div className="px-5 pb-10 pt-5 md:px-8" aria-busy="true" aria-label="Loading">
        <Skeleton className="mb-5 h-11 w-64 max-w-full" />
        <Skeleton className="h-96" />
      </div>
    </LastSnapshot>
  );
}
