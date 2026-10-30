// Shared by the analytics pages: the switch between them stays put while the page below changes.
import { AnalyticsPicker } from "@/modules/leave-analytics/components/AnalyticsPicker";

export default function AnalyticsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="px-5 pb-4 pt-4 md:px-8 md:pt-5"><AnalyticsPicker /></div>
      {children}
    </>
  );
}
