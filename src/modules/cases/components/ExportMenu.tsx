"use client";
// Export button: downloads every case as Excel or CSV.

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import type { CaseRow } from "../queries";
import { downloadCsv, downloadXlsx } from "../export";

/** Downloads every case (open and closed) as CSV or Excel. */
export function ExportMenu({ cases }: { cases: CaseRow[] }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const go = async (f: () => void | Promise<void>) => { setOpen(false); setBusy(true); try { await f(); } finally { setBusy(false); } };
  const item = "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-sunken";
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} disabled={busy || cases.length === 0}
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink-2 transition-colors hover:bg-sunken disabled:opacity-50">
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}Export<ChevronDown className="size-3.5" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1.5 w-48 rounded-xl border border-line bg-surface p-1 shadow-lg">
          <button role="menuitem" className={item} onClick={() => go(() => downloadXlsx(cases))}><FileSpreadsheet className="size-4 text-ink-3" />Excel (.xlsx)</button>
          <button role="menuitem" className={item} onClick={() => go(() => downloadCsv(cases))}><FileText className="size-4 text-ink-3" />CSV (.csv)</button>
        </div>
      )}
    </div>
  );
}
