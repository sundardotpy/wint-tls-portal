"use client";
// Shared safe Markdown & link-button renderer for RCA chat turns, controlled prompt cards, and write-ups.
import { ExternalLink } from "lucide-react";

function friendlyLinkLabel(url: string): string {
  const robylon = url.match(/robylon\.ai\/(?:[^/\s]+\/)?(?:unified-inbox\/share|conversations?)\/([A-Za-z0-9-]+)/i);
  if (robylon) return `Robylon #${robylon[1].slice(0, 12)}`;
  const slack = url.match(/slack\.com\/archives\/([A-Z0-9]+)\/p(\d+)/i);
  if (slack) return `Slack #${slack[1]}`;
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

export function renderInlineMarkdown(line: string) {
  const tokens = line.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)]+\)|https?:\/\/[^\s)<>"]+)/g);
  return tokens.map((part, i) => {
    if (!part) return null;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i} className="font-semibold text-ink">{part.slice(2, -2)}</strong>;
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
    return <span key={i}>{part}</span>;
  });
}

export function RichText({ text, className = "text-[15px] leading-6 text-ink" }: { text: string; className?: string }) {
  const blocks = text.split(/\n{2,}/).filter((b) => b.trim());
  return (
    <div className={`space-y-2.5 ${className}`}>
      {blocks.map((block, i) => {
        const trimmed = block.trim();
        if (/^#{1,3}\s+/.test(trimmed)) {
          return (
            <h3 key={i} className="pt-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">
              {renderInlineMarkdown(trimmed.replace(/^#{1,3}\s+/, ""))}
            </h3>
          );
        }
        const lines = trimmed.split("\n");
        if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{renderInlineMarkdown(l.trim().replace(/^[-*]\s+/, ""))}</li>)}
            </ul>
          );
        }
        if (lines.every((l) => /^\d+\.\s+/.test(l.trim()))) {
          return (
            <ol key={i} className="list-decimal space-y-1 pl-5">
              {lines.map((l, j) => <li key={j}>{renderInlineMarkdown(l.trim().replace(/^\d+\.\s+/, ""))}</li>)}
            </ol>
          );
        }
        return (
          <p key={i} className="whitespace-pre-line break-words">
            {lines.map((l, j) => (
              <span key={j}>
                {j > 0 && "\n"}
                {renderInlineMarkdown(l)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
