import { describe, expect, it } from "vitest";
import { lintRisk, lintTemplate, placeholders, previewSql, render, validateParam } from "./render";
import type { ParamDef } from "./types";

const name: ParamDef = { key: "name", label: "Name", kind: "text" };
const phone: ParamDef = { key: "phone", label: "Phone", kind: "phone" };
const uid: ParamDef = { key: "uid", label: "User id", kind: "int" };
const acct: ParamDef = { key: "acct", label: "Account", kind: "digits" };

describe("validateParam", () => {
  it("text: trims, collapses spaces and rejects empty, long, control and backslash input", () => {
    expect(validateParam(name, "  Aditi   Rao ")).toEqual({ ok: true, value: "Aditi Rao" });
    expect(validateParam(name, "   ").ok).toBe(false);
    expect(validateParam(name, undefined).ok).toBe(false);
    expect(validateParam(name, "x".repeat(121)).ok).toBe(false);
    expect(validateParam(name, "a\nb").ok).toBe(false);
    expect(validateParam(name, "a\u0000b").ok).toBe(false);
    expect(validateParam(name, "a\\b").ok).toBe(false);
  });
  it("phone: strips spaces and dashes, wants 8 to 15 digits", () => {
    expect(validateParam(phone, "98765 43210")).toEqual({ ok: true, value: "9876543210" });
    expect(validateParam(phone, "+91-98765-43210")).toEqual({ ok: true, value: "+919876543210" });
    expect(validateParam(phone, "12345").ok).toBe(false);
    expect(validateParam(phone, "98765abc10").ok).toBe(false);
    expect(validateParam(phone, "9876543210'; --").ok).toBe(false);
  });
  it("int: digits only", () => {
    expect(validateParam(uid, " 12345 ")).toEqual({ ok: true, value: "12345" });
    expect(validateParam(uid, "12 OR 1=1").ok).toBe(false);
    expect(validateParam(uid, "-5").ok).toBe(false);
    expect(validateParam(uid, "1.5").ok).toBe(false);
    expect(validateParam(uid, "1".repeat(19)).ok).toBe(false);
  });
});

describe("validateParam: digits", () => {
  it("keeps leading zeros and allows long account numbers", () => {
    expect(validateParam(acct, "0012 3456-7890")).toEqual({ ok: true, value: "001234567890" });
    expect(validateParam(acct, "1".repeat(20))).toEqual({ ok: true, value: "1".repeat(20) });
  });
  it("rejects letters, quotes, short and very long input", () => {
    expect(validateParam(acct, "12345").ok).toBe(false);
    expect(validateParam(acct, "1".repeat(31)).ok).toBe(false);
    expect(validateParam(acct, "123456'; --").ok).toBe(false);
    expect(validateParam(acct, "").ok).toBe(false);
  });
  it("may sit bare or quoted in a template, like a number", () => {
    expect(lintTemplate("where a = '{{acct}}'", [acct])).toEqual([]);
    expect(lintTemplate("where a = {{acct}}", [acct])).toEqual([]);
  });
});

describe("render", () => {
  const sql = "update t set n = '{{name}}' where p = '{{phone}}' and u = {{uid}};";
  const defs = [name, phone, uid];

  it("fills the template", () => {
    expect(render(sql, defs, { name: "Aditi Rao", phone: "9876543210", uid: "42" })).toEqual({
      ok: true, sql: "update t set n = 'Aditi Rao' where p = '9876543210' and u = 42;",
    });
  });
  it("doubles single quotes, so O'Brien is safe", () => {
    const r = render(sql, defs, { name: "Conor O'Brien", phone: "9876543210", uid: "1" });
    expect(r.ok && r.sql).toContain("n = 'Conor O''Brien'");
  });
  it("neutralises an injection attempt inside a text value", () => {
    const r = render(sql, defs, { name: "x'; drop table usertable; --", phone: "9876543210", uid: "1" });
    expect(r.ok && r.sql).toContain("n = 'x''; drop table usertable; --'");
  });
  it("rejects injection through the number and phone fields", () => {
    expect(render(sql, defs, { name: "a", phone: "9876543210", uid: "1 or 1=1" }).ok).toBe(false);
    expect(render(sql, defs, { name: "a", phone: "9876543210' or '1'='1", uid: "1" }).ok).toBe(false);
  });
  it("never expands a value that looks like a placeholder", () => {
    const r = render(sql, defs, { name: "{{phone}}", phone: "9876543210", uid: "1" });
    expect(r.ok && r.sql).toContain("n = '{{phone}}'");
  });
  it("reports every bad field at once", () => {
    const r = render(sql, defs, { name: "", phone: "1", uid: "x" });
    expect(r).toEqual({ ok: false, errors: { name: "Required", phone: expect.any(String), uid: "Digits only" } });
  });
  it("uses a value everywhere its placeholder appears", () => {
    const r = render("delete from a where u = '{{uid}}'; delete from b where u = '{{uid}}';", [uid], { uid: "7" });
    expect(r.ok && r.sql).toBe("delete from a where u = '7'; delete from b where u = '7';");
  });
  it("accepts spaces inside the braces", () => {
    expect(render("select '{{ name }}'", [name], { name: "A" })).toEqual({ ok: true, sql: "select 'A'" });
  });
});

describe("lintTemplate", () => {
  it("lists placeholders once", () => expect(placeholders("{{a}} {{b}} {{a}}")).toEqual(["a", "b"]));
  it("flags an undefined placeholder and an unused parameter", () => {
    expect(lintTemplate("select '{{x}}'", [name]).join(" ")).toMatch(/\{\{x\}\} has no parameter definition/);
    expect(lintTemplate("select 1", [name]).join(" ")).toMatch(/not used/);
  });
  it("insists text and phone values sit inside single quotes", () => {
    expect(lintTemplate("update t set n = {{name}}", [name]).join(" ")).toMatch(/inside single quotes/);
    expect(lintTemplate("update t set n = '{{name}}", [name]).join(" ")).toMatch(/inside single quotes/);
    expect(lintTemplate("update t set n = '{{name}}'", [name])).toEqual([]);
  });
  it("lets numbers be bare or quoted", () => {
    expect(lintTemplate("where u = {{uid}}", [uid])).toEqual([]);
    expect(lintTemplate("where u = '{{uid}}'", [uid])).toEqual([]);
  });
  it("refuses to render an unsafe template at all", () => {
    expect(render("update t set n = {{name}}", [name], { name: "A" }).ok).toBe(false);
  });
});

describe("previewSql", () => {
  it("keeps unfilled fields visible", () => {
    expect(previewSql("where p = '{{phone}}' and n = '{{name}}'", [phone, name], { name: "Aditi" })).toBe("where p = '{{phone}}' and n = 'Aditi'");
  });
});

describe("lintRisk: a lookup must really be a lookup", () => {
  it("accepts a plain select and a with-select", () => {
    expect(lintRisk("select * from ops_kyc_request_tracker where userid = {{userid}};", "read")).toEqual([]);
    expect(lintRisk("with x as (select 1) select * from x", "read")).toEqual([]);
  });
  it("rejects writes, DDL and extra statements filed as lookups", () => {
    expect(lintRisk("update t set a = 1", "read").length).toBeGreaterThan(0);
    expect(lintRisk("delete from t", "read").length).toBeGreaterThan(0);
    expect(lintRisk("select 1; drop table t", "read").length).toBeGreaterThan(0);
    expect(lintRisk("select * from t; select * from u", "read").length).toBeGreaterThan(0);
    expect(lintRisk("with d as (delete from t returning *) select * from d", "read").length).toBeGreaterThan(0);
  });
  it("does not trip on column names that contain a keyword", () => {
    expect(lintRisk("select updated_at, created_by, deleted from t", "read")).toEqual([]);
  });
  it("leaves change queries alone", () => expect(lintRisk("update t set a = 1", "update")).toEqual([]));
});

describe("a fixed dot after a quoted value", () => {
  it("is allowed inside the quotes and kept in the output", () => {
    const r = render("select 1 where m = '{{phone}}.';", [phone], { phone: "9876543210" });
    expect(r).toEqual({ ok: true, sql: "select 1 where m = '9876543210.';" });
  });
  it("still rejects an unquoted value", () => {
    expect(render("select 1 where m = {{phone}}.;", [phone], { phone: "9876543210" }).ok).toBe(false);
    expect(render("select 1 where m = '{{phone}}.x;", [phone], { phone: "9876543210" }).ok).toBe(false);
  });
});
