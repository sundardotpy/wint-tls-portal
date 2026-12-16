"use client";
// The record the TL corrects: what happened, where it broke, what it caused, what happens next.
import { BREAK_POINTS, BREAK_POINT_LABEL, CAUSES, CAUSE_LABEL, OUTCOMES, OUTCOME_LABEL } from "@/modules/rca/framework";
import type { Draft } from "./types";

const field =
  "w-full min-h-11 rounded-[14px] border border-line bg-surface px-3 text-base md:text-sm text-ink outline-none transition-colors duration-150 focus-visible:border-brand-600";
const label = "block text-[13px] font-medium text-ink-2";
const area = `${field} py-2.5 leading-6 resize-y`;

export function Record({ draft, onChange }: { draft: Draft; onChange: (patch: Partial<Draft>) => void }) {
  const set = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    onChange({ [key]: e.target.value } as Partial<Draft>);

  return (
    <div className="grid gap-3">
      <div>
        <label className={label} htmlFor="rca-problem">The problem, in one line</label>
        <textarea id="rca-problem" rows={2} value={draft.problem} onChange={set("problem")} className={area} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="rca-expected">Expected, per the knowledge base</label>
          <textarea id="rca-expected" rows={3} value={draft.expected} onChange={set("expected")} className={area} />
        </div>
        <div>
          <label className={label} htmlFor="rca-actual">What actually happened</label>
          <textarea id="rca-actual" rows={3} value={draft.actual} onChange={set("actual")} className={area} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="rca-break">Where it broke</label>
          <select id="rca-break" value={draft.breakPoint} onChange={set("breakPoint")} className={field}>
            {BREAK_POINTS.map((b) => <option key={b} value={b}>{BREAK_POINT_LABEL[b]}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="rca-cause">The cause</label>
          <select id="rca-cause" value={draft.cause} onChange={set("cause")} className={field}>
            {CAUSES.map((c) => <option key={c} value={c}>{CAUSE_LABEL[c]}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className={label} htmlFor="rca-break-reason">Why it broke there</label>
        <textarea id="rca-break-reason" rows={2} value={draft.breakReason} onChange={set("breakReason")} className={area} />
      </div>

      <div>
        <label className={label} htmlFor="rca-escalation">What made it escalate</label>
        <textarea id="rca-escalation" rows={2} value={draft.escalationTrigger} onChange={set("escalationTrigger")} className={area} />
      </div>

      <div>
        <label className={label} htmlFor="rca-action">The action that stops it</label>
        <textarea id="rca-action" rows={3} value={draft.action} onChange={set("action")} className={area} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="rca-owner">Owner</label>
          <input id="rca-owner" value={draft.actionOwner} onChange={set("actionOwner")} placeholder="A team, never a person" className={field} />
        </div>
        <div>
          <label className={label} htmlFor="rca-due">Due</label>
          <input id="rca-due" type="date" value={draft.actionDue ?? ""} onChange={set("actionDue")} className={field} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="rca-outcome">Outcome</label>
          <select id="rca-outcome" value={draft.outcome} onChange={set("outcome")} className={field}>
            {OUTCOMES.map((o) => <option key={o} value={o}>{OUTCOME_LABEL[o]}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="rca-confidence">Confidence</label>
          <select id="rca-confidence" value={draft.confidence} onChange={set("confidence")} className={field}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>
    </div>
  );
}
