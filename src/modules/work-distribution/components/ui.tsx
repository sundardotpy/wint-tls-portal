// Building blocks for the Work distribution views: Card and Empty.
import { cn } from "@/core/ui/cn";

export function Card({ title, hint, children, className }: { title?: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[24px] border border-line bg-surface p-5 md:p-6", className)}>
      {title && (
        <header className="mb-4">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {hint && <p className="mt-0.5 text-[12px] leading-5 text-ink-2">{hint}</p>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[14px] bg-sunken px-4 py-6 text-center text-sm text-ink-2">{children}</p>;
}
