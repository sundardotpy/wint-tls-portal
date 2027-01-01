// Shown inside the portal when a link points at something that is gone, such as a deleted RCA. Next's own 404 page paints the body black.
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty, EmptyTitle } from "@/components/ui/empty";

export default function NotFound() {
  return (
    <div className="px-5 py-10 md:px-8">
      <Empty>
        <EmptyTitle>This page is not here</EmptyTitle>
        <p>It may have been deleted, or the link is wrong.</p>
        <Button asChild variant="outline" className="mt-3"><Link href="/roster">Go to Roster</Link></Button>
      </Empty>
    </div>
  );
}
