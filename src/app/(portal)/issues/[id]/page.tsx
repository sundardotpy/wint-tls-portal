// Route /issues/12: one item. The description on the left, its properties and the controls on the right.
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Avatar } from "@/core/ui/Avatar";
import { fmtStamp } from "@/core/dates";
import { PageHead } from "@/core/shell/PageHead";
import { LinkButton, RichText } from "@/modules/rca/components/RichText";
import { handler } from "@/modules/issues/access";
import { Controls } from "@/modules/issues/components/Controls";
import { StatusIcon, TypeTag } from "@/modules/issues/components/parts";
import { getIssue } from "@/modules/issues/queries";
import { issueKey, STATUS_LABEL } from "@/modules/issues/types";

export const dynamic = "force-dynamic";

function Property({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><dt className="mb-1 text-xs text-ink-3">{label}</dt><dd className="flex items-center gap-2 text-[13px]">{children}</dd></div>;
}

export default async function IssuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [i, me] = await Promise.all([/^\d{1,9}$/.test(id) ? getIssue(Number(id)) : null, handler()]);
  if (!i) notFound();
  return (
    <>
      <PageHead title={issueKey(i.id)}>
        <Link href="/issues" className="order-first flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink"><ArrowLeft aria-hidden className="size-4" />Issues</Link>
      </PageHead>
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-6 md:grid-cols-[minmax(0,1fr)_240px] md:px-10 md:py-10">
        <article>
          <h2 className="mb-5 text-2xl font-semibold tracking-[-0.02em] text-balance">{i.title}</h2>
          <RichText text={i.description || "No description. Open the Slack thread for the details."} />
        </article>
        <aside aria-label="Properties" className="flex flex-col gap-5">
          {me ? <Controls issue={{ id: i.id, status: i.status, type: i.type, notifyError: i.notifyError }} /> : (
            <div className="flex items-center gap-2 text-[13px]"><StatusIcon status={i.status} />{STATUS_LABEL[i.status]}<TypeTag type={i.type} /></div>
          )}
          <dl className="flex flex-col gap-4">
            <Property label="Owner">{i.owner ? <><Avatar name={i.owner} src={i.ownerAvatar} size={24} />{i.owner}</> : "Nobody yet"}</Property>
            <Property label="Raised by">{i.reporter}</Property>
            <Property label="Raised">{fmtStamp(i.raisedAt)}</Property>
            {i.startedAt && <Property label="Started">{fmtStamp(i.startedAt)}</Property>}
            {i.resolvedAt && <Property label="Resolved">{fmtStamp(i.resolvedAt)}</Property>}
            <Property label="Slack"><LinkButton label="Open the thread" href={`https://wint-wealth.slack.com/archives/${i.channelId}/p${i.threadTs.replace(".", "")}`} /></Property>
          </dl>
        </aside>
      </div>
    </>
  );
}
