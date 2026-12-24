import { describe, expect, it } from "vitest";
import { fillSql, placeholders, sqlProblem, unknownTables } from "./query";

describe("the database check", () => {
  it("allows one read, whatever its text or column names say", () => {
    expect(sqlProblem("select status, updated_at from t where task = 'delete account';")).toBeNull();
    expect(sqlProblem("with x as (select 1) select * from x")).toBeNull();
  });
  it("refuses writes, a second statement and masked values", () => {
    expect(sqlProblem("update usertable set a = 1")).toBeTruthy();
    expect(sqlProblem("with d as (delete from t returning *) select * from d")).toBeTruthy();
    expect(sqlProblem("select 1; select 2")).toBeTruthy();
    expect(sqlProblem("select 1 from t where m = '…5983'")).toContain("{{");
  });
  it("names tables nobody has confirmed, not CTEs or functions", () => {
    const sql = "with u as (select userid from usertable) select extract(epoch from now()) from u join bond_orders b on b.userid = u.userid";
    expect(unknownTables(sql, "`usertable`: userid")).toEqual(["bond_orders"]);
  });
  it("fills known values safely and leaves the rest to ask for", () => {
    const sql = "select 1 from t where m = '{{mobile}}' and u = {{userid}}";
    expect(placeholders(sql)).toEqual(["mobile", "userid"]);
    expect(fillSql(sql, { mobile: "x' or '1", userid: " " })).toBe("select 1 from t where m = 'x'' or ''1' and u = {{userid}}");
  });
});
