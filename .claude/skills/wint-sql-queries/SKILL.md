---
name: wint-sql-queries
description: Write PostgreSQL queries for Wint Wealth support and ops work on the user database (find a user by mobile, PAN, userid or bank account; fix names; check KYC, e-sign, referral, FD, demat or bank details). Use whenever someone at Wint asks for a SQL query, a lookup of a customer, or a data fix, even if they only paste a list of PANs, mobile numbers or user ids.
---

# Wint SQL queries

Write queries a CX or ops person will paste straight into the Metabase SQL console on the live database. Correct and safe beats clever.

## Before writing

1. Find the key you are given: mobile number, PAN, userid, bank account, order number. Everything joins back to `usertable.userid`.
2. Check `src/modules/sql/` and the `sql_templates` table (migrations `db/migrations/*sql_templates*`) first. If a template already does this job, give that query with the values filled in.
3. Use only tables and columns listed below. If you need one that is not listed (the PAN number column, the email column), **say it is a guess**, give the one-line check (`select * from <table> limit 1;`) and write the query with the guessed name. Never present a guessed column as fact.

## Known tables (confirmed from the team's templates)

| Table | Columns seen | Used for |
|---|---|---|
| `usertable` | `userid`, `usermobilenumber` | the user; start here for any lookup by mobile |
| `user_account_log` | `userid`, `usermobilenumber` | account history |
| `master_address_details` | `userid`, `address_proof_name` | name saved for the user |
| `master_pan_details` | `userid`, `pan_name` | PAN name (the PAN number column name is not confirmed) |
| `user_esigned_documents` | `userid`, `document_type`, `document_count`, `created_at`, `vendor_webhook_response` (text JSON from Digio) | e-sign name: `vendor_webhook_response::jsonb->'payload'->'document'->'signing_parties'->0->'pki_signature_details'->>'name'` |
| `ops_kyc_request_tracker` | `userid`, `status`, `rejection_reason` | KYC requests |
| `referralsignupmapping` | `id`, `userid`, `reward_scheme` | referral program (`STANDARD`, `TWO_X`) |
| `referral_interest_rewards` | `referral_signup_mapping_id` | rewards; delete these before their mapping |
| `modification_change_log` | `id`, `userid`, `modification_task` (`MOBILE_CHANGE`, `EMAIL_CHANGE`), `created_at`, `last_updated` | mobile or email change cooling period |
| `transaction_blocked_mobile_numbers` | `mobile_number` | TRAI blocked numbers |
| `user_bank_details` / `bank_account_details` | `ub.userid`, `ub.account_ref_id`, `ub.product_type`, `ub.status`; `bad.id`, `account_number`, `account_holder_name`, `ifsc`, `product_type`, `created_at`, `last_updated` | bank account; join `bad.id = ub.account_ref_id` |
| `fd_partner_user` | `userid`, `partner` | FD partner users (`UPSWING`) |
| `dematdetailsofuser` | `userid` | demat |

For anything else (FD orders and applications, AUM, grace periods) copy the shape of the matching template in the `sql_templates` migrations rather than inventing columns.

## Rules

- **Postgres syntax.** Dates in IST: `(ts AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date`.
- **Lookups:** `select` only the columns asked for, never `select *` on a big table without a `where`. For a list of values use `in (...)`; trim and upper-case PANs (`upper(trim(col)) in (...)`).
- **Types:** `userid` is numeric in most tables but some templates compare it as text (`'{{userid}}'`). Follow the template; if a comparison errors, cast it.
- **Mobile numbers:** stored as the user typed them in most tables. The "Fix user name to match the Esign" query is the exception: its number gets a trailing `.` (`'9876543210.'`). Do not add the `.` anywhere else unless told.
- **Never invent values** (PANs, mobiles, ids). Use the ones given, or a clear placeholder like `<userid>`.

## Updates and deletes

Only when the person explicitly asks for a fix. Always give, in this order:

1. A **check query** (`select`) that returns exactly the rows the fix will touch.
2. The **update/delete**, scoped to one user: `where userid = <id>` or `where userid in (select userid from usertable where usermobilenumber = '<number>')`. Never an update or delete with no `where`, and never a bulk fix from a pasted list unless asked.
3. One line saying what to expect: "check returns 1 row; update changes 1 row. If the check returns more, stop."

Do not run anything yourself against the live database. Give the query and let the person run it.

## Output format

- The query in one `sql` block, then at most three short lines: what it returns, anything guessed, what to check if it comes back empty.
- When working from a file of PANs or mobiles, extract the distinct values (watch for shifted CSV headers: confirm by looking at the values, not the header) and put them straight into the `in (...)` list. Save a `.sql` file next to the input if it is long.

## Adding to the team's list

If a query will be reused, offer to add it as a template: a new numbered migration that inserts into `sql_templates` (params, `sql_text`, `check_sql`, risk `read` or `update`). Placeholders look like `'{{user_mobile_number}}'` and text or phone values must sit inside single quotes.
