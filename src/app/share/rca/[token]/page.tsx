// Route /share/rca/[token]: a shared RCA, readable without signing in. It sits outside (portal) on purpose.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pool } from "@/core/db";
import { RichText } from "@/modules/rca/components/RichText";
import type { SharedSummary, Snapshot } from "@/modules/rca/share";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shared RCA", robots: { index: false, follow: false }, referrer: "no-referrer" };

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h3 className="mb-2 text-sm font-semibold">{title}</h3>{children}</section>;
}

function Summary({ s }: { s: SharedSummary }) {
  return (
    <article className="space-y-6 text-[15px] leading-6">
      <header>
        <h2 className="text-lg font-semibold leading-7">{s.verdict}</h2>
        <p className="text-[13px] text-ink-2">{s.confidence} confidence</p>
      </header>
      <Section title="What happened">
        <ol className="space-y-3">
          {s.whatHappened.map((h, i) => <li key={i}><span className="block text-[13px] text-ink-2">{h.at || "No time given"}</span>{h.what}</li>)}
        </ol>
      </Section>
      {s.whatWentWrong.length > 0 && (
        <Section title="What went wrong"><ul className="list-disc space-y-1.5 pl-5">{s.whatWentWrong.map((w, i) => <li key={i}>{w}</li>)}</ul></Section>
      )}
      {s.nextSteps.length > 0 && (
        <Section title="Next steps">
          <ul className="list-disc space-y-1.5 pl-5">{s.nextSteps.map((n, i) => <li key={i}>{n.owner && <strong className="font-semibold">{n.owner}: </strong>}{n.step}</li>)}</ul>
        </Section>
      )}
      {s.stillUnclear && <Section title="Still unclear"><p className="text-ink-2">{s.stillUnclear}</p></Section>}
    </article>
  );
}

export default async function SharedRcaPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await pool.query(`select share_snapshot as snapshot from rca_sessions where share_token = $1 and status <> 'archived'`, [token]);
  const snapshot = (r.rows[0] as { snapshot: Snapshot } | undefined)?.snapshot;
  if (!snapshot) notFound();

  return (
    <main className="mx-auto w-full max-w-[808px] space-y-5 px-4 py-8 md:px-6">
      <header className="border-b border-line pb-4">
        <h1 className="text-[17px] font-semibold tracking-[-0.01em]">Shared RCA</h1>
        <p className="text-[13px] text-ink-2">A read-only copy. Customer details and source links are left out.</p>
      </header>
      {snapshot.blocks.map((b, i) => {
        if (b.role === "summary") return <Summary key={i} s={b.summary} />;
        if (b.role === "agent") return <RichText key={i} text={b.body} />;
        return <p key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl bg-sunken px-4 py-2.5 text-[15px] whitespace-pre-wrap break-words">{b.body}</p>;
      })}
    </main>
  );
}
