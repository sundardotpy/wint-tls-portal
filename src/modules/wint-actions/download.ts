// Signed document links Wint returns (S3 presigned URLs) become same-origin links the portal downloads for the TL.
export type DownloadLink = { key: string; url: string; fileName: string };

/** Only follow an https link on Amazon's storage. */
export function allowedDownloadUrl(raw: unknown): URL | null {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && /\.amazonaws\.com$/.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

export function fileNameFromUrl(url: URL, fallback = "document"): string {
  const last = url.pathname.split("/").filter(Boolean).pop();
  if (!last) return fallback;
  try { return decodeURIComponent(last); } catch { return last; }
}

/** Every https S3 link in a JSON answer, with the key it came from. */
export function downloadLinksFromJson(j: unknown): DownloadLink[] {
  const out: DownloadLink[] = [];
  const seen = new Set<string>();
  const walk = (v: unknown, key: string) => {
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, key ? `${key}[${i}]` : String(i))); return; }
    if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, key ? `${key}.${k}` : k);
      return;
    }
    const url = allowedDownloadUrl(v);
    if (url && !seen.has(url.href)) {
      seen.add(url.href);
      out.push({ key, url: url.href, fileName: fileNameFromUrl(url) });
    }
  };
  walk(j, "");
  return out;
}

export const downloadHref = (url: string) => `/api/wint/download?url=${encodeURIComponent(url)}`;

const DOC_LABELS: Record<string, string> = { preSignedUrlForPan: "PAN document", preSignedUrlForBank: "Bank document", preSignedUrlForAadhaar: "Aadhaar document" };

export function linkLabel(key: string): string {
  const leaf = key.split(".").pop() ?? "";
  if (DOC_LABELS[leaf]) return DOC_LABELS[leaf];
  const words = leaf.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1).toLowerCase() : "Document";
}
