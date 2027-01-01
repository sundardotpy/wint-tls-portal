// Grey stand-ins for Analytics while Robylon answers, in the shape and size of what replaces them, so nothing jumps.
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const NAMES = ["w-32", "w-24", "w-36", "w-28", "w-32", "w-24", "w-36", "w-28"];

export function TableSkeleton() {
  return (
    <Card role="status" aria-label="Loading" className="gap-0 overflow-hidden py-0">
      <div className="flex items-center gap-2 border-b border-line p-3"><Skeleton className="h-9 w-[260px] max-w-full rounded-lg" /></div>
      <div className="h-[37px] border-b border-line bg-canvas" />
      {NAMES.map((w, i) => (
        <div key={i} className="flex h-[49px] items-center gap-3 border-b border-line px-4 last:border-0">
          <Skeleton className="size-7 shrink-0 rounded-full" />
          <Skeleton className={`h-3 ${w}`} />
          <Skeleton className="ml-auto h-3 w-16" />
          <Skeleton className="hidden h-3 w-24 sm:block" />
          <Skeleton className="hidden h-3 w-12 md:block" />
        </div>
      ))}
    </Card>
  );
}

export function AnalyticsSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <div className="flex gap-1 py-0.5"><Skeleton className="h-[30px] w-[68px] rounded-full" /><Skeleton className="h-[30px] w-[62px] rounded-full" /></div>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i} className="h-[108px] gap-0 px-4 py-3.5"><Skeleton className="h-3 w-24" /><Skeleton className="mt-3 h-6 w-14" /><Skeleton className="mt-3 h-3 w-4/5" /></Card>
          ))}
        </div>
        <div className="flex flex-col gap-3">
          <Skeleton className="h-[38px] w-[340px] max-w-full rounded-lg" />
          <TableSkeleton />
        </div>
      </div>
    </div>
  );
}
