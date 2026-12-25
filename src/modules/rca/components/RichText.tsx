"use client";
// Shared safe Markdown & link-button renderer for RCA chat turns, controlled prompt cards, and write-ups.
import { BookOpen, ExternalLink } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { splitCited, type Citation } from "../citations";

function friendlyLinkLabel(url: string): string {
  const robylon = url.match(/robylon\.ai\/(?:[^/\s]+\/)?(?:unified-inbox\/share|conversations?)\/([A-Za-z0-9-]+)/i);
  if (robylon) return `Robylon #${robylon[1].slice(0, 12)}`;
  if (/slack\.com\/archives\//i.test(url)) return "Slack thread";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Open link";
  }
}

export function LinkButton({ href, label }: { href: string; label?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="mx-0.5 inline-flex items-center gap-1 rounded-full border border-brand-100 bg-brand-50 px-2.5 py-0.5 align-baseline text-[12px] font-semibold text-brand-700 no-underline transition-colors hover:bg-brand-100"
    >
      <span>{label || friendlyLinkLabel(href)}</span>
      <ExternalLink aria-hidden className="size-3 shrink-0" />
    </a>
  );
}

/** A knowledge base article a statement rests on. Opens the passage that was read. */
function CiteButton({ citation: { title, text } }: { citation: Citation }) {
  return (
    <Popover>
      <PopoverTrigger aria-label={`Knowledge base: ${title}`} className="ml-1 inline-flex max-w-56 cursor-pointer items-center gap-1 rounded-full border bg-sunken px-2 py-0.5 align-middle text-[12px] leading-4 font-medium text-ink-2 transition-colors hover:bg-fill hover:text-ink focus-visible:outline-2 focus-visible:outline-ring">
        <BookOpen aria-hidden className="size-3 shrink-0" /><span className="truncate">{title}</span>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} className="max-h-80 w-96 max-w-[calc(100vw-24px)] overflow-y-auto p-0">
        <p className="sticky top-0 border-b bg-popover px-4 py-2.5 text-[13px] font-semibold">{title}<span className="block text-xs font-normal text-ink-2">Knowledge base, as read for this answer</span></p>
        <div className="px-4 py-3 text-[13px] leading-5 break-words whitespace-pre-wrap">{text}</div>
      </PopoverContent>
    </Popover>
  );
}

/** Text with its [KB1] tags as buttons. */
export function Cited({ text, citations }: { text: string; citations?: Citation[] }) {
  return splitCited(text, citations).map((p, i) => (typeof p === "string" ? p : <CiteButton key={i} citation={p} />));
}

const URL_RE = /(https?:\/\/[^\s)<>"]+)/g;
export const linksIn = (text: string) => [...new Set(text.match(URL_RE) ?? [])];

/** Typed text as it is, with its links as buttons. */
export function Linked({ text }: { text: string }) {
  return text.split(URL_RE).map((part, i) => (i % 2 ? <LinkButton key={i} href={part} /> : part));
}

function renderInlineMarkdown(line: string, citations?: Citation[]) {
  const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)]+\)|https?:\/\/[^\s)<>"]+)/g);
  return tokens.map((part, i) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i} className="font-semibold text-ink"><Cited text={part.slice(2, -2)} citations={citations} /></strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={i} className="italic">{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={i} className="rounded bg-sunken px-1.5 py-0.5 font-mono text-[12px] text-ink">{part.slice(1, -1)}</code>;
    }
    const mdLink = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
    if (mdLink) {
      return <LinkButton key={i} href={mdLink[2]} label={mdLink[1]} />;
    }
    if (/^https?:\/\/[^\s)<>"]+$/.test(part)) {
      return <LinkButton key={i} href={part} />;
    }
    return <Cited key={i} text={part} citations={citations} />;
  });
}

export function RichText({ text, citations, className = "text-[15px] leading-6 text-ink" }: { text: string; citations?: Citation[]; className?: string }) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim());
  return (
    <div className={`space-y-2.5 ${className}`}>
      {blocks.map((block, i) => {
        const trimmed = block.trim();
        if (/^#{1,3}\s+/.test(trimmed)) {
          return (
            <h3 key={i} className="pt-1 text-[13px] font-semibold text-ink">
              {renderInlineMarkdown(trimmed.replace(/^#{1,3}\s+/, ""), citations)}
            </h3>
          );
        }
        const lines = trimmed.split("\n");
        if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{renderInlineMarkdown(l.trim().replace(/^[-*]\s+/, ""), citations)}</li>)}
            </ul>
          );
        }
        if (lines.every((l) => /^\d+\.\s+/.test(l.trim()))) {
          return (
            <ol key={i} className="list-decimal space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{renderInlineMarkdown(l.trim().replace(/^\d+\.\s+/, ""), citations)}</li>)}
            </ol>
          );
        }
        return (
          <p key={i} className="whitespace-pre-line break-words">
            {lines.map((l, j) => (
              <span key={j}>
                {j > 0 && "\n"}
                {renderInlineMarkdown(l, citations)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
