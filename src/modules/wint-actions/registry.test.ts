// Checks every action builds the request in Wint's collection, and that bad input never gets as far as a request.
import { describe, expect, it } from "vitest";
import { ACTIONS, actionByKey, buildRequest, parseGroup, targetOf, validateAuth, validateFields, labelInText } from "./registry";

const auth = { agentId: "333", token: "tok_ABC-123" };
function make(key: string, input: Record<string, unknown>, secret?: string) {
  const def = actionByKey(key)!;
  const v = validateFields(def, input);
  if (!v.ok) throw new Error(v.error);
  const r = buildRequest(def, v.values, auth, secret);
  const u = new URL(r.url);
  return { def, values: v.values, r, host: u.host, path: u.pathname, query: Object.fromEntries(u.searchParams), body: r.body ? JSON.parse(r.body) : undefined };
}

describe("buildRequest, one per request in the collection", () => {
  it("reports: GET with the user in the path and the agent in the query", () => {
    const t = make("taxation", { userId: "2428027" });
    expect([t.r.method, t.host, t.path, t.query, t.body]).toEqual(["GET", "elb.api.wintwealth.com", "/admin/users/2428027/taxation-report", { agentId: "333" }, undefined]);
    expect(t.r.headers["X-AUTH-TOKEN"]).toBe("tok_ABC-123");
    expect(make("master", { userId: "1430643" }).path).toBe("/admin/users/1430643/master-report");
  });
  it("KYC documents is a GET with the user in the path", () => {
    const t = make("kycDocs", { userId: "1249422" });
    expect([t.r.method, t.host, t.path, t.query, t.body]).toEqual(["GET", "elb.api.wintwealth.com", "/admin/kyc/users/1249422/docs", { agentId: "333" }, undefined]);
  });
  it("ACF link goes to api.wintwealth.com with a numeric userId and the reason in the body", () => {
    const t = make("acf", { userId: "2515775", accountClosureReason: "Demat Account not required" });
    expect([t.r.method, t.host, t.path, t.query]).toEqual(["POST", "api.wintwealth.com", "/admin/kyc/account-closing-form", { agentId: "333" }]);
    expect(t.body).toEqual({ userId: 2515775, accountClosureReason: "Demat Account not required" });
    expect(t.r.headers["Content-Type"]).toBe("application/json");
  });
  it("nominee and KYC reset are DELETEs, the nominee one with product=OBP", () => {
    const n = make("nominee", { userId: "2186302" });
    expect([n.r.method, n.path, n.query]).toEqual(["DELETE", "/admin/kyc/users/2186302/delete-nominee", { agentId: "333", product: "OBP" }]);
    expect([make("kyc", { userId: "2690082" }).r.method, make("kyc", { userId: "2690082" }).path]).toEqual(["DELETE", "/admin/kyc/users/2690082/delete"]);
  });
  it("OTP reset is a PUT with the mobile in the query; form 121 reset is a DELETE with both ids in the query", () => {
    const o = make("otp", { userMobileNumber: "9845465983" });
    expect([o.r.method, o.path, o.query]).toEqual(["PUT", "/admin/users/otp/unblock", { agentId: "333", userMobileNumber: "9845465983" }]);
    const f = make("form121", { userId: "2620907", formId: "173660" });
    expect([f.r.method, f.path, f.query]).toEqual(["DELETE", "/admin/form15-submissions", { agentId: "333", userId: "2620907", formId: "173660" }]);
  });
  it("SIP date and amount share one endpoint and send only their own field", () => {
    const d = make("sipDate", { userId: "518688", sipId: "29135", dayOfMonth: "10" });
    expect([d.r.method, d.path, d.body]).toEqual(["POST", "/admin/sip/modify", { userId: 518688, sipId: 29135, dayOfMonth: 10 }]);
    expect(make("sipAmount", { userId: "1861665", sipId: "39272", amount: "30000" }).body).toEqual({ userId: 1861665, sipId: 39272, amount: 30000 });
  });
  it("SIP cancel and SIP order cancel carry their ids in the query, with no body", () => {
    const c = make("sipCancel", { userId: "1", sipId: "2" });
    expect([c.r.method, c.path, c.query, c.body]).toEqual(["POST", "/admin/sip/cancel", { agentId: "333", userId: "1", sipId: "2" }, undefined]);
    const o = make("sipOrder", { userId: "1174788", orderId: "3132529" });
    expect([o.r.method, o.path, o.query]).toEqual(["PATCH", "/admin/orders/cancel", { agentId: "333", userId: "1174788", orderId: "3132529" }]);
  });
  it("account reactivation goes to liquidlabs and sends the shared secret only when given one", () => {
    const t = make("reactivate", { userId: "1194006", mobileNumber: "9008226810", email: "a@b.co" }, "s3cret");
    expect([t.r.method, t.host, t.path]).toEqual(["PUT", "liquidlabs.wintwealth.com", "/admin/users/reactivate-user"]);
    expect(t.body).toEqual({ userId: 1194006, mobileNumber: "9008226810", email: "a@b.co" });
    expect(t.r.headers["admin-api-secret"]).toBe("s3cret");
    expect(make("taxation", { userId: "1" }, "s3cret").r.headers["admin-api-secret"]).toBeUndefined();
  });
  it("never sends cookies or session headers", () => {
    for (const def of ACTIONS) {
      const input = Object.fromEntries(def.fields.map((f) => [f.key, f.kind === "mobile" ? "9876543210" : f.kind === "email" ? "a@b.co" : f.kind === "text" ? "x" : "5"]));
      expect(Object.keys(make(def.key, input).r.headers).map((h) => h.toLowerCase())).not.toEqual(expect.arrayContaining(["cookie"]));
    }
  });
});

describe("validateFields", () => {
  const sip = actionByKey("sipAmount")!;
  it("rejects what is not a plain number, a 10 digit mobile or an email, so nothing odd reaches a URL", () => {
    expect(validateFields(actionByKey("taxation")!, { userId: "12/../../admin" })).toMatchObject({ ok: false });
    expect(validateFields(actionByKey("taxation")!, { userId: "12 34" })).toMatchObject({ ok: false });
    expect(validateFields(actionByKey("otp")!, { userMobileNumber: "98454" })).toMatchObject({ ok: false });
    expect(validateFields(actionByKey("reactivate")!, { userId: "1", mobileNumber: "9008226810", email: "no-at-sign" })).toMatchObject({ ok: false });
  });
  it("names the field, enforces the range, and requires every field", () => {
    expect(validateFields(sip, { userId: "1", sipId: "2", amount: "0" })).toEqual({ ok: false, error: "Amount (Rs) must be between 1 and 100000000." });
    expect(validateFields(actionByKey("sipDate")!, { userId: "1", sipId: "2", dayOfMonth: "32" })).toMatchObject({ ok: false });
    expect(validateFields(sip, { userId: "1", sipId: "2" })).toEqual({ ok: false, error: "Amount (Rs) is required." });
  });
  it("ignores anything the action does not declare", () => {
    const v = validateFields(actionByKey("kyc")!, { userId: "5", agentId: "999", extra: "x" });
    expect(v).toEqual({ ok: true, values: { userId: 5 } });
  });
});

describe("changes, target and auth", () => {
  it("marks every action as a change except the reports and KYC documents", () => {
    expect(ACTIONS.filter((a) => !a.changes).map((a) => a.key)).toEqual(["taxation", "master", "kycDocs"]);
  });
  it("logs the user ID, but only the last four digits of a mobile number", () => {
    expect(targetOf(actionByKey("kyc")!, { userId: 2690082 })).toBe("2690082");
    expect(targetOf(actionByKey("otp")!, { userMobileNumber: "9845465983" })).toBe("…5983");
  });
  it("needs a numeric agent ID and a header-safe auth code", () => {
    expect(validateAuth({ agentId: "333", token: "abc.DEF-123_x" })).toEqual({ ok: true, auth: { agentId: "333", token: "abc.DEF-123_x" } });
    expect(validateAuth({ agentId: "x", token: "abc" })).toMatchObject({ ok: false });
    expect(validateAuth({ agentId: "333", token: "" })).toMatchObject({ ok: false });
    expect(validateAuth({ agentId: "333", token: "abc\r\nX-Evil: 1" })).toMatchObject({ ok: false });
    expect(validateAuth({ agentId: "333", token: "has space inside" })).toMatchObject({ ok: false });
    expect(validateAuth({ agentId: "333", token: " padded-token " })).toMatchObject({ ok: true });
  });
});

describe("groups", () => {
  it("falls back to reports, and every action sits in a real group", () => {
    expect(parseGroup("sip")).toBe("sip");
    expect(parseGroup("nonsense")).toBe("reports");
    expect(parseGroup(undefined)).toBe("reports");
    expect(new Set(ACTIONS.map((a) => a.group))).toEqual(new Set(["reports", "kyc", "sip", "account"]));
    expect(ACTIONS).toHaveLength(13);
  });
});

describe("labelInText", () => {
  it("lowers a plain word but keeps abbreviations", () => {
    expect(["KYC documents", "OTP reset", "SIP cancel", "Nominee reset"].map(labelInText)).toEqual(["KYC documents", "OTP reset", "SIP cancel", "nominee reset"]);
  });
});
