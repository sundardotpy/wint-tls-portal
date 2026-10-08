// Runs the real templates (read from the database) against throwaway mock tables, inside a transaction that is
// always rolled back. Nothing is created or changed outside that transaction. Only runs when asked:
//   SQL_SANDBOX=1 DATABASE_URL=postgres://... npx vitest run src/modules/sql/sandbox.test.ts
// The mock tables only have the columns the three queries touch; they are a guess at the real Wint schema.
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { render } from "./render";
import type { ParamDef } from "./types";

type Row = { key: string; params: ParamDef[]; sql_text: string; check_sql: string | null };

describe.skipIf(!process.env.SQL_SANDBOX)("templates against mock tables", () => {
  let db: Client;
  let tpl: Record<string, Row>;

  beforeAll(async () => {
    db = new Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    const r = await db.query("select key, params, sql_text, check_sql from sql_templates where is_active");
    tpl = Object.fromEntries((r.rows as Row[]).map((x) => [x.key, x]));
  });
  afterAll(async () => { await db.query("rollback").catch(() => {}); await db.end(); });

  beforeEach(async () => {
    await db.query("rollback").catch(() => {});
    await db.query("begin");
    await db.query(`
      create temp table usertable (userid int primary key, usermobilenumber text);
      create temp table master_address_details (id serial primary key, userid int, address_proof_name text);
      create temp table referralsignupmapping (id serial primary key, userid int, reward_scheme text);
      create temp table referral_interest_rewards (id serial primary key, referral_signup_mapping_id int);
      create temp table modification_change_log (id serial primary key, userid int, modification_task text, created_at timestamptz, last_updated timestamptz);
      create temp table transaction_blocked_mobile_numbers (id serial primary key, mobile_number text);
      create temp table user_esigned_documents (id serial primary key, userid int, document_type text, document_count int, created_at timestamptz, vendor_webhook_response text);
      create temp table master_pan_details (id serial primary key, userid int, pan_name text);
      create temp table ops_kyc_request_tracker (id serial primary key, userid int, status text, rejection_reason text);
      insert into modification_change_log (userid, modification_task, created_at, last_updated) values (101, 'MOBILE_CHANGE', now() - interval '10 days', now() - interval '10 days'), (102, 'MOBILE_CHANGE', now() - interval '20 days', now() - interval '20 days'), (102, 'EMAIL_CHANGE', now(), now()), (103, 'MOBILE_CHANGE', now() - interval '3 days', now() - interval '3 days'), (103, 'MOBILE_CHANGE', now() - interval '1 day', now() - interval '1 day');
      insert into transaction_blocked_mobile_numbers (mobile_number) values ('9876543210'), ('9123456780');
      insert into master_pan_details (userid, pan_name) values (101, 'Old PAN A'), (102, 'Old PAN B'), (103, 'Old PAN C');
      insert into ops_kyc_request_tracker (userid, status, rejection_reason) values (101, 'REJECTED', 'PAN name mismatch'), (101, 'APPROVED', null), (102, 'REJECTED', 'Blurry selfie');
      insert into user_esigned_documents (userid, document_type, created_at, vendor_webhook_response) values (101, 'DDPI_FORM', now() - interval '2 days', '{"payload":{"document":{"signing_parties":[{"pki_signature_details":{"name":"Older Name"}}]}}}'), (101, 'DDPI_FORM', now(), '{"payload":{"document":{"signing_parties":[{"pki_signature_details":{"name":"Aditi Rao"}}]}}}');
      insert into usertable values (101, '9876543210'), (102, '9123456780'), (103, '9000000003');
      insert into master_address_details (userid, address_proof_name) values (101, 'Old A'), (102, 'Old B'), (103, 'Old C');
      insert into referralsignupmapping (userid, reward_scheme) values (101, 'STANDARD'), (102, 'STANDARD');
      insert into referral_interest_rewards (referral_signup_mapping_id)
        select id from referralsignupmapping where userid = 101 union all select id from referralsignupmapping where userid = 101
        union all select id from referralsignupmapping where userid = 102;`);
  });

  const build = (key: string, values: Record<string, string>) => {
    const t = tpl[key];
    const main = render(t.sql_text, t.params, values);
    const check = t.check_sql ? render(t.check_sql, t.params, values, { allowUnused: true }) : null;
    if (!main.ok) throw new Error(JSON.stringify(main.errors));
    return { main: main.sql, check: check && check.ok ? check.sql : null };
  };
  const names = async () => Object.fromEntries((await db.query("select userid, address_proof_name from master_address_details order by userid")).rows.map((r) => [r.userid, r.address_proof_name]));

  it("has all the templates", () => expect(Object.keys(tpl).length).toBe(18));

  it("every template renders with example values, leaves no placeholder behind, and keeps its check query valid", () => {
    const sample = (p: ParamDef) => ({ text: "Aditi Rao", phone: "9876543210", int: "1234567", digits: "123456789012" })[p.kind];
    for (const t of Object.values(tpl)) {
      const v = Object.fromEntries(t.params.map((p) => [p.key, sample(p)]));
      const main = render(t.sql_text, t.params, v);
      expect(main.ok, t.key).toBe(true);
      if (main.ok) expect(main.sql, t.key).not.toContain("{{");
      if (t.check_sql) { const c = render(t.check_sql, t.params, v, { allowUnused: true }); expect(c.ok, t.key + " check").toBe(true); }
    }
  });

  it("kyc_rejection_reason: returns that user's rows only, changes nothing, and needs no check step", async () => {
    const q = build("kyc_rejection_reason", { userid: "101" });
    expect(q.check).toBeNull();
    const r = await db.query(q.main);
    expect(r.rows.map((x) => x.rejection_reason).sort()).toEqual(["PAN name mismatch", null]);
    expect((await db.query("select count(*)::int n from ops_kyc_request_tracker")).rows[0].n).toBe(3);
  });

  it("fix_esign_name: the check finds one user, and the update changes only that user", async () => {
    const q = build("fix_esign_name", { user_esign_name: "Aditi D'Souza", user_phone_number: "98765 43210" });
    const chk = await db.query(q.check!);
    expect(chk.rows).toEqual([{ userid: 101, usermobilenumber: "9876543210", current_name: "Old A", esign_name: "Aditi Rao" }]);
    const upd = await db.query(q.main);
    expect(upd.rowCount).toBe(1);
    expect(await names()).toEqual({ 101: "Aditi D'Souza", 102: "Old B", 103: "Old C" });
  });

  it("ddpi_esign_name: the check lists only that user's DDPI e-signs, and the update changes only that user", async () => {
    const q = build("ddpi_esign_name", { user_esign_name: "Aditi D'Souza", user_phone_number: "98765 43210" });
    const chk = await db.query(q.check!);
    expect(chk.rows.length).toBe(2); // two DDPI forms signed by user 101
    expect(new Set(chk.rows.map((r) => r.userid))).toEqual(new Set([101]));
    expect(await db.query(q.main).then((r) => r.rowCount)).toBe(1);
    expect(await names()).toEqual({ 101: "Aditi D'Souza", 102: "Old B", 103: "Old C" });
  });

  it("fix_esign_name: an injection attempt is stored as plain text and does nothing else", async () => {
    const evil = "x'; delete from usertable; --";
    await db.query(build("fix_esign_name", { user_esign_name: evil, user_phone_number: "9876543210" }).main);
    expect((await db.query("select count(*)::int n from usertable")).rows[0].n).toBe(3);
    expect((await names())[101]).toBe(evil);
  });

  it("fix_esign_name: an unknown phone number changes nothing", async () => {
    const upd = await db.query(build("fix_esign_name", { user_esign_name: "Nobody", user_phone_number: "9999999999" }).main);
    expect(upd.rowCount).toBe(0);
    expect(await names()).toEqual({ 101: "Old A", 102: "Old B", 103: "Old C" });
  });

  it("referral_two_x: sets TWO_X for that referee only", async () => {
    const q = build("referral_two_x", { referee_user_id: "102" });
    expect((await db.query(q.check!)).rows).toEqual([{ id: expect.any(Number), userid: 102, reward_scheme: "STANDARD" }]);
    await db.query(q.main);
    const r = await db.query("select userid, reward_scheme from referralsignupmapping order by userid");
    expect(r.rows).toEqual([{ userid: 101, reward_scheme: "STANDARD" }, { userid: 102, reward_scheme: "TWO_X" }]);
  });

  it("referral_unmap: the check counts the rewards, then both statements remove that referee and nothing else", async () => {
    const q = build("referral_unmap", { referee_user_id: "101" });
    expect((await db.query(q.check!)).rows).toEqual([{ mapping_id: expect.any(Number), userid: 101, reward_rows: "2" }]);
    await db.query(q.main); // two statements in one go, rewards first
    expect((await db.query("select userid from referralsignupmapping")).rows).toEqual([{ userid: 102 }]);
    const left = await db.query("select count(*)::int n from referral_interest_rewards");
    expect(left.rows[0].n).toBe(1); // user 102's reward is still there
  });

  it("referral_unmap: a user with no mapping deletes nothing", async () => {
    await db.query(build("referral_unmap", { referee_user_id: "999" }).main);
    expect((await db.query("select count(*)::int n from referralsignupmapping")).rows[0].n).toBe(2);
    expect((await db.query("select count(*)::int n from referral_interest_rewards")).rows[0].n).toBe(3);
  });

  it("every parameter is rejected when it is not valid, before any SQL exists", () => {
    expect(render(tpl.referral_unmap.sql_text, tpl.referral_unmap.params, { referee_user_id: "1' or '1'='1" }).ok).toBe(false);
    expect(render(tpl.referral_two_x.sql_text, tpl.referral_two_x.params, { referee_user_id: "5; drop table x" }).ok).toBe(false);
  });

  it("remove_mobile_change_cooling: moves only that user's MOBILE_CHANGE back four months", async () => {
    const q = build("remove_mobile_change_cooling", { user_id: "102" });
    expect((await db.query(q.check!)).rows.length).toBe(1);
    await db.query(q.main);
    const r = await db.query("select userid, modification_task, (last_updated < now() - interval '3 months 20 days') as moved from modification_change_log order by id");
    expect(r.rows.map((x) => x.moved)).toEqual([false, true, false, false, false]); // only user 102's MOBILE_CHANGE row
  });

  it("remove_mobile_change_cooling: with two MOBILE_CHANGE rows the check shows two and the update refuses to run", async () => {
    const q = build("remove_mobile_change_cooling", { user_id: "103" });
    expect((await db.query(q.check!)).rows.length).toBe(2);
    await expect(db.query(q.main)).rejects.toThrow(/more than one row/i);
  });

  it("trai_reactivation: unblocks only that number", async () => {
    const q = build("trai_reactivation", { user_mobile_number: "98765 43210" });
    expect((await db.query(q.check!)).rows.length).toBe(1);
    await db.query(q.main);
    expect((await db.query("select mobile_number from transaction_blocked_mobile_numbers")).rows).toEqual([{ mobile_number: "9123456780" }]);
  });

  it("pan_name_after_nsdl: updates only that user's PAN name", async () => {
    const q = build("pan_name_after_nsdl", { user_updated_name: "Conor O'Brien", user_mobile_number: "9123456780" });
    expect((await db.query(q.check!)).rows).toEqual([{ userid: 102, usermobilenumber: "9123456780", current_pan_name: "Old PAN B" }]);
    await db.query(q.main);
    const r = await db.query("select userid, pan_name from master_pan_details order by userid");
    expect(r.rows).toEqual([{ userid: 101, pan_name: "Old PAN A" }, { userid: 102, pan_name: "Conor O'Brien" }, { userid: 103, pan_name: "Old PAN C" }]);
  });

  it("the deletion checks that use usertable only read", async () => {
    for (const [key, v] of [["deletion_user_by_mobile", { user_mobile_number: "9123456780" }], ["deletion_user_by_userid", { user_id: "101" }]] as const) {
      const r = await db.query(build(key, v as Record<string, string>).main);
      expect(r.rows.length).toBe(1);
    }
    expect((await db.query("select count(*)::int n from usertable")).rows[0].n).toBe(3);
  });
});
