"use client";
// Controlled prompt cards inside the RCA chat:
// - AskTlCard (interview-me): clickable quick-reply chips + hypothesis + conclude escape hatch.
// - SqlPromptCard (wint-sql-queries): copyable read-only SQL + Open Metabase + Paste result back to agent.
import { useId, useState } from "react";
import { Check, CheckCheck, Copy, Database, ExternalLink, Pencil, Send, Sparkles } from "lucide-react";
import { Button, buttonClass } from "@/core/ui/Button";
import { DB_CONSOLE_URL } from "@/modules/sql/config";
import type { AskTlCardPayload, SqlCardPayload } from "../harness";
import { renderInlineMarkdown, RichText } from "./RichText";

export function AskTlCard({
  card,
  disabled,
  answered,
  onReply,
}: {
  card: AskTlCardPayload;
  disabled: boolean;
  answered?: boolean;
  onReply: (kind: "option" | "free" | "conclude", body: string) => void;
}) {
  const [custom, setCustom] = useState("");
  const [showCustom, setShowCustom] = useState(false);

  return (
    <div className="mt-3 rounded-[14px] border border-brand-100 bg-brand-50/40 p-4">
      <div className="flex items-start gap-2">
        <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-brand-700" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold leading-6 text-ink">{renderInlineMarkdown(card.question)}</p>
          {card.hypothesis && (
            <div className="mt-1.5 text-[13px] leading-5 text-ink-2">
              <span className="font-medium text-ink">Current hypothesis: </span>
              <span>{renderInlineMarkdown(card.hypothesis)}</span>
            </div>
          )}
        </div>
      </div>

      {!answered && (
        <div className="mt-3 space-y-2.5">
          {card.options.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {card.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={disabled}
                  onClick={() => onReply(/\bconclude\b/i.test(opt) ? "conclude" : "option", opt)}
                  className="rounded-full border border-line-strong bg-surface px-3.5 py-1.5 text-left text-[13px] font-medium text-ink transition-colors hover:border-brand-600 hover:bg-brand-50 disabled:opacity-50"
                >
                  {opt}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {card.allowFreeText && !showCustom && (
              <Button type="button" disabled={disabled} onClick={() => setShowCustom(true)} size="sm">
                <Pencil aria-hidden className="size-3.5" /> Type another answer
              </Button>
            )}
            <Button
              type="button"
              disabled={disabled}
              onClick={() => onReply("conclude", "I don't have more details — please conclude the RCA with the current evidence.")}
              size="sm"
              className="ml-auto"
            >
              <CheckCheck aria-hidden className="size-3.5" /> Conclude with current evidence
            </Button>
          </div>

          {showCustom && (
            <div className="flex gap-2">
              <input
                aria-label="Your answer"
                value={custom}
                disabled={disabled}
                onChange={(e) => setCustom(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && custom.trim()) onReply("free", custom.trim());
                }}
                placeholder="Write your answer…"
                className="min-h-10 flex-1 rounded-[14px] border border-line bg-surface px-3 text-base md:text-sm text-ink outline-none focus:border-brand-600"
              />
              <Button
                variant="primary"
                disabled={disabled || !custom.trim()}
                onClick={() => onReply("free", custom.trim())}
                aria-label="Send answer"
                className="h-10 px-3"
              >
                <Send aria-hidden className="size-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SqlPromptCard({
  card,
  disabled,
  answered,
  onSubmitResult,
  onSkip,
}: {
  card: SqlCardPayload;
  disabled: boolean;
  answered?: boolean;
  onSubmitResult: (resultText: string) => void;
  onSkip: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [resultText, setResultText] = useState("");
  const resultId = useId();
  const sqlToCopy = card.displaySql || card.sql;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sqlToCopy);
    } catch {
      const t = document.createElement("textarea");
      t.value = sqlToCopy;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mt-3 rounded-[14px] border border-line-strong bg-sunken/50 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Database aria-hidden className="size-4 shrink-0 text-brand-700" />
        <p className="text-[14px] font-semibold text-ink">{card.title}</p>
        {card.templateKey && (
          <span className="rounded-full bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-3">
            {card.templateKey}
          </span>
        )}
      </div>
      {card.reason && <RichText text={card.reason} className="mt-1 text-[13px] leading-5 text-ink-2" />}

      {card.guessedColumns.length > 0 && (
        <p className="mt-2 rounded-[10px] bg-extra-bg px-3 py-1.5 text-[12px] text-extra">
          Note: unconfirmed column guess ({card.guessedColumns.join(", ")}). If it errors, run{" "}
          <code className="font-mono">SELECT * FROM &lt;table&gt; LIMIT 1;</code> and share the columns.
        </p>
      )}

      <pre className="mt-2.5 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-[14px] border border-line bg-canvas p-3 font-mono text-[12px] leading-5 text-ink">
        {sqlToCopy}
      </pre>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <Button onClick={() => void copy()} size="sm">
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
          {copied ? "Copied SQL" : "Copy SQL"}
        </Button>
        <a
          href={DB_CONSOLE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass("secondary", undefined, "sm")}
        >
          Open Metabase <ExternalLink className="size-3.5" />
        </a>
        {!answered && (
          <Button type="button" disabled={disabled} onClick={onSkip} size="sm" className="ml-auto">
            <CheckCheck aria-hidden className="size-3.5" /> Conclude without database check
          </Button>
        )}
      </div>

      {!answered && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <label htmlFor={resultId} className="block text-[12px] font-medium text-ink-2">
            Paste the Metabase output below (PII is masked automatically):
          </label>
          <textarea
            id={resultId}
            rows={3}
            disabled={disabled}
            value={resultText}
            onChange={(e) => setResultText(e.target.value)}
            placeholder="Paste rows, JSON, or CSV output from Metabase…"
            className="w-full rounded-[14px] border border-line bg-surface px-3 py-2 font-mono text-base leading-5 text-ink outline-none md:text-[12px] focus:border-brand-600"
          />
          <div className="flex justify-end">
            <Button
              variant="primary"
              disabled={disabled || !resultText.trim()}
              onClick={() => onSubmitResult(resultText.trim())}
              size="sm"
            >
              Send SQL output to agent
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
