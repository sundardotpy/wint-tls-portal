// The Wint admin API actions a TL can run, described as data: where each goes, which fields the TL types, and which change data.
// Pure (no secrets, no network), so the browser can build the forms from it and the server can build the request from it.

export type Host = "elb" | "api" | "liquid";
/** The only places a request can go. A field value is never part of the host or of a path segment other than a validated number. */
export const HOSTS: Record<Host, string> = { elb: "https://elb.api.wintwealth.com", api: "https://api.wintwealth.com", liquid: "https://liquidlabs.wintwealth.com" };

export type FieldKind = "id" | "mobile" | "email" | "int" | "text";
export type Field = {
  key: string; label: string; kind: FieldKind;
  /** Where the value goes in the request. */
  to: "path" | "query" | "body";
  placeholder?: string; min?: number; max?: number;
};

export type Group = "reports" | "kyc" | "sip" | "account";
export const GROUPS: { key: Group; label: string }[] = [
  { key: "reports", label: "Reports" }, { key: "kyc", label: "KYC and forms" }, { key: "sip", label: "SIP" }, { key: "account", label: "Account" },
];

export const parseGroup = (raw: string | undefined): Group => GROUPS.find((g) => g.key === raw)?.key ?? "reports";

export type ActionDef = {
  key: string; group: Group; label: string; blurb: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; host: Host;
  /** The path; {userId} and the like are filled from path fields. */
  path: string;
  fields: Field[];
  /** Fixed query parameters besides agentId. */
  query?: Record<string, string>;
  /** Changes the customer's data (the button is red, and it does not run without an audit row). Reports have none. */
  changes?: true;
  /** Answers with links to the customer's identity documents: shown as downloads, never as raw text, and not run without an audit row. */
  documents?: true;
  /** Sends the shared admin API secret (kept on the admin page) as the admin-api-secret header. */
  secret?: boolean;
  /** The field recorded in the audit log as who it was done to. */
  target: string;
};

const userId: Field = { key: "userId", label: "User ID", kind: "id", to: "path", placeholder: "2428027" };
const inBody = (f: Field): Field => ({ ...f, to: "body" });
const inQuery = (f: Field): Field => ({ ...f, to: "query" });

export const ACTIONS: ActionDef[] = [
  { key: "taxation", group: "reports", label: "Taxation report", blurb: "The user's taxation report.", method: "GET", host: "elb", path: "/admin/users/{userId}/taxation-report", fields: [userId], target: "userId" },
  { key: "master", group: "reports", label: "Master report", blurb: "The user's master report.", method: "GET", host: "elb", path: "/admin/users/{userId}/master-report", fields: [userId], target: "userId" },

  { key: "kycDocs", group: "kyc", label: "KYC documents", blurb: "Download the user's PAN, Aadhaar and bank documents.", method: "GET", host: "elb", path: "/admin/kyc/users/{userId}/docs", fields: [userId], documents: true, target: "userId" },
  { key: "acf", group: "kyc", label: "Account closing form link", blurb: "Creates the account closing form for a user.", method: "POST", host: "api", path: "/admin/kyc/account-closing-form",
    fields: [inBody({ ...userId }), { key: "accountClosureReason", label: "Closure reason", kind: "text", to: "body", placeholder: "Demat Account not required" }], changes: true, target: "userId" },
  { key: "nominee", group: "kyc", label: "Nominee reset", blurb: "Deletes the user's nominee (product OBP) so they can add it again.", method: "DELETE", host: "elb", path: "/admin/kyc/users/{userId}/delete-nominee", query: { product: "OBP" }, fields: [userId], changes: true, target: "userId" },
  { key: "kyc", group: "kyc", label: "KYC reset", blurb: "Deletes the user's KYC so they can start it again.", method: "DELETE", host: "elb", path: "/admin/kyc/users/{userId}/delete", fields: [userId], changes: true, target: "userId" },
  { key: "form121", group: "kyc", label: "Form 121 reset", blurb: "Deletes a submitted form so the user can submit it again.", method: "DELETE", host: "elb", path: "/admin/form15-submissions",
    fields: [inQuery({ ...userId }), { key: "formId", label: "Form ID", kind: "id", to: "query", placeholder: "173660" }], changes: true, target: "userId" },

  { key: "sipDate", group: "sip", label: "SIP date change", blurb: "Moves a SIP to another day of the month.", method: "POST", host: "elb", path: "/admin/sip/modify",
    fields: [inBody({ ...userId }), { key: "sipId", label: "SIP ID", kind: "id", to: "body", placeholder: "29135" }, { key: "dayOfMonth", label: "Day of month", kind: "int", to: "body", min: 1, max: 31, placeholder: "10" }], changes: true, target: "userId" },
  { key: "sipAmount", group: "sip", label: "SIP amount change", blurb: "Changes what a SIP invests each time.", method: "POST", host: "elb", path: "/admin/sip/modify",
    fields: [inBody({ ...userId }), { key: "sipId", label: "SIP ID", kind: "id", to: "body", placeholder: "39272" }, { key: "amount", label: "Amount (Rs)", kind: "int", to: "body", min: 1, max: 100_000_000, placeholder: "30000" }], changes: true, target: "userId" },
  { key: "sipCancel", group: "sip", label: "SIP cancel", blurb: "Cancels a SIP.", method: "POST", host: "elb", path: "/admin/sip/cancel",
    fields: [inQuery({ ...userId }), { key: "sipId", label: "SIP ID", kind: "id", to: "query" }], changes: true, target: "userId" },
  { key: "sipOrder", group: "sip", label: "SIP order cancel", blurb: "Cancels one order of a SIP.", method: "PATCH", host: "elb", path: "/admin/orders/cancel",
    fields: [inQuery({ ...userId }), { key: "orderId", label: "Order ID", kind: "id", to: "query", placeholder: "3132529" }], changes: true, target: "userId" },

  { key: "otp", group: "account", label: "OTP reset", blurb: "Unblocks a user who is locked out of OTP.", method: "PUT", host: "elb", path: "/admin/users/otp/unblock",
    fields: [{ key: "userMobileNumber", label: "Mobile number", kind: "mobile", to: "query", placeholder: "9845465983" }], changes: true, target: "userMobileNumber" },
  { key: "reactivate", group: "account", label: "Account reactivation", blurb: "Reactivates a closed account.", method: "PUT", host: "liquid", path: "/admin/users/reactivate-user", secret: true,
    fields: [inBody({ ...userId }), { key: "mobileNumber", label: "Mobile number", kind: "mobile", to: "body" }, { key: "email", label: "Email", kind: "email", to: "body" }], changes: true, target: "userId" },
];

/** The label inside a sentence: "Nominee reset" becomes "nominee reset", but "KYC reset" keeps its capitals. */
export const labelInText = (label: string) => label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());

export const actionByKey = (key: string) => ACTIONS.find((a) => a.key === key);

// ---- Validation ----
const KIND_ERROR: Record<FieldKind, string> = {
  id: "must be a number", mobile: "must be a 10 digit mobile number", email: "must be a valid email address", int: "must be a whole number", text: "cannot be empty",
};

/** Checks every field the action declares and returns the clean values (numbers as numbers). Anything not declared is ignored. */
export function validateFields(def: ActionDef, input: Record<string, unknown>): { ok: true; values: Record<string, string | number> } | { ok: false; error: string } {
  const values: Record<string, string | number> = {};
  for (const f of def.fields) {
    const raw = String(input[f.key] ?? "").trim();
    const bad = (why = KIND_ERROR[f.kind]) => ({ ok: false as const, error: `${f.label} ${why}.` });
    if (!raw) return bad("is required");
    if (f.kind === "id") { if (!/^\d{1,12}$/.test(raw)) return bad(); values[f.key] = Number(raw); }
    else if (f.kind === "mobile") { if (!/^\d{10}$/.test(raw)) return bad(); values[f.key] = raw; }
    else if (f.kind === "email") { if (raw.length > 120 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(raw)) return bad(); values[f.key] = raw; }
    else if (f.kind === "int") {
      if (!/^\d{1,9}$/.test(raw)) return bad();
      const n = Number(raw);
      if (n < (f.min ?? 0) || n > (f.max ?? Number.MAX_SAFE_INTEGER)) return bad(`must be between ${f.min ?? 0} and ${f.max}`);
      values[f.key] = n;
    } else { if (raw.length > 200 || /[\u0000-\u001f]/.test(raw)) return bad("must be under 200 characters"); values[f.key] = raw; }
  }
  return { ok: true, values };
}

/** What goes in the audit log as the target: the ID, or the last four digits of a mobile number. */
export function targetOf(def: ActionDef, values: Record<string, string | number>): string {
  const f = def.fields.find((x) => x.key === def.target)!;
  const v = String(values[def.target]);
  return f.kind === "mobile" ? `…${v.slice(-4)}` : v;
}

// ---- The request ----
export type Auth = { agentId: string; token: string };
export type Built = { url: string; method: string; headers: Record<string, string>; body?: string };

/** An agent ID is a number; a token or secret must be one header-safe run of printable characters with no spaces at all. */
export function validateAuth(a: { agentId?: unknown; token?: unknown }): { ok: true; auth: Auth } | { ok: false; error: string } {
  const agentId = String(a.agentId ?? "").trim(), token = String(a.token ?? "").trim();
  if (!/^\d{1,9}$/.test(agentId)) return { ok: false, error: "Add your agent ID (a number) first." };
  if (!token) return { ok: false, error: "Add your auth code first." };
  if (!headerSafe(token)) return { ok: false, error: "That auth code has characters a header cannot carry. Paste it again." };
  return { ok: true, auth: { agentId, token } };
}
export const headerSafe = (v: string) => v.length > 0 && v.length <= 4000 && /^[\x21-\x7e]+$/.test(v);

export function buildRequest(def: ActionDef, values: Record<string, string | number>, auth: Auth, secret?: string): Built {
  const path = def.path.replace(/\{(\w+)\}/g, (_, k: string) => encodeURIComponent(String(values[k])));
  const q = new URLSearchParams({ agentId: auth.agentId, ...def.query });
  for (const f of def.fields) if (f.to === "query") q.set(f.key, String(values[f.key]));
  const bodyFields = def.fields.filter((f) => f.to === "body");
  const headers: Record<string, string> = { "X-AUTH-TOKEN": auth.token, Accept: "application/json, */*", "User-Agent": "wint-tls-portal" };
  if (def.secret && secret) headers["admin-api-secret"] = secret;
  let body: string | undefined;
  if (bodyFields.length) { body = JSON.stringify(Object.fromEntries(bodyFields.map((f) => [f.key, values[f.key]]))); headers["Content-Type"] = "application/json"; }
  else if (def.method !== "GET") headers["Content-Type"] = "application/json";
  return { url: `${HOSTS[def.host]}${path}?${q}`, method: def.method, headers, body };
}
