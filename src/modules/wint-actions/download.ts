// The signed KYC document links Wint returns: which ones the portal may fetch, and what to call them. Pure, so the browser and the server share it.
export type DownloadLink = { key: string; url: string; fileName: string };

/** The one place KYC documents are kept. The server fetches nothing else: other Amazon hosts include machines anyone can rent. */
const DOCUMENT_HOST = "wobp-user-kyc-documents.s3.ap-south-1.amazonaws.com";

export function documentUrl(raw: unknown): URL | null {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.host === DOCUMENT_HOST ? url : null;
  } catch {
    return null;
  }
}

export function fileNameFromUrl(url: URL, fallback = "document"): string {
  const last = url.pathname.split("/").filter(Boolean).pop();
  if (!last) return fallback;
  try { return decodeURIComponent(last); } catch { return last; }
}

/** Every document link in a JSON answer, with the key it came from, and how many links point somewhere the portal will not fetch from. */
export function documentLinks(j: unknown): { links: DownloadLink[]; unknown: number } {
  const links: DownloadLink[] = [];
  let unknown = 0;
  const seen = new Set<string>();
  const walk = (v: unknown, key: string) => {
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, key ? `${key}[${i}]` : String(i))); return; }
    if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) walk(x, key ? `${key}.${k}` : k);
      return;
    }
    const url = documentUrl(v);
    if (!url && typeof v === "string" && /^https?:/i.test(v)) unknown++;
    if (url && !seen.has(url.href)) {
      seen.add(url.href);
      links.push({ key, url: url.href, fileName: fileNameFromUrl(url) });
    }
  };
  walk(j, "");
  return { links, unknown };
}

const DOC_LABELS: Record<string, string> = { preSignedUrlForPan: "PAN document", preSignedUrlForBank: "Bank document", preSignedUrlForAadhaar: "Aadhaar document" };

export function linkLabel(key: string): string {
  const leaf = key.split(".").pop() ?? "";
  if (DOC_LABELS[leaf]) return DOC_LABELS[leaf];
  const words = leaf.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1).toLowerCase() : "Document";
}
