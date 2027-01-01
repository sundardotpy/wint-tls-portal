// Loading screen for /analytics, the one page that waits on Robylon: the last read kept in this browser, or a skeleton on a
// first visit. The other pages have none on purpose: they are ready in well under half a second, and React keeps a loading
// screen up for about 300 ms once it shows, so every click flashed grey. The old page stays until the new one is ready.
import { PageHead } from "@/core/shell/PageHead";
import { AnalyticsSkeleton } from "@/modules/analytics/components/Loading";
import { LastSnapshot } from "@/modules/analytics/components/Snapshot";

export default function Loading() {
  return (
    <LastSnapshot>
      <PageHead title="Analytics" />
      <div className="px-4 pb-10 pt-4 md:px-6"><AnalyticsSkeleton /></div>
    </LastSnapshot>
  );
}
