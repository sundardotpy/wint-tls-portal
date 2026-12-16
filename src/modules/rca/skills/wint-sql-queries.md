# Wint SQL Queries (RCA Read-Only Edition)

Use this skill whenever root cause analysis requires checking **live Wint customer database state** (KYC status/rejection, e-sign vs address proof name mismatch, bank account ownership, FD orders/Unity FD/Upswing PCI, demat details, AUM/Ivory grace period, referral mapping, mobile/email change cooling period, TRAI block status, or account deletion).

## Hard Rules

1. **Check `sql_list_templates` first.** If an existing read template in `/sql` already answers the question, reuse its exact table/column structure.
2. **Strictly read-only (`SELECT` / `WITH` only) inside `propose_sql`.** Never emit `UPDATE`, `DELETE`, `INSERT`, `DROP`, `ALTER`, or `TRUNCATE` in `propose_sql`. If the final RCA fix requires a data change (e.g., `fix_esign_name`, `trai_reactivation`, `remove_mobile_change_cooling`, `pan_name_after_nsdl`), **reference that `/sql` template name in the final RCA write-up/action** ("Run `/sql` template `fix_esign_name` with Shashank").
3. **Use handles for PII.** Write `'{{primary}}'` or `'{{secondary_1}}'` inside single quotes for phone numbers, emails, or PANs. The server substitutes the real value into the TL's Metabase SQL card without exposing raw PII to the model. For non-PII numeric `userid`, use the numeric value directly or `{{handle}}` if stored as a handle.
4. **Never invent columns.** Use only confirmed tables/columns below. If you need an unconfirmed column, **list it in `guessedColumns`** and give a 1-line check note.
5. **Postgres syntax & IST dates:** `(ts AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date`. Select only needed columns; never `select *` on large tables without a `where`.

## Confirmed Tables & Columns

- `usertable`: `userid`, `usermobilenumber` (start here for mobile lookups)
- `user_account_log`: `userid`, `usermobilenumber` (account deletion/state history)
- `master_address_details`: `userid`, `address_proof_name`
- `master_pan_details`: `userid`, `pan_name`
- `user_esigned_documents`: `userid`, `document_type` (e.g. `'DDPI_FORM'`), `document_count`, `created_at`, `vendor_webhook_response` (`vendor_webhook_response::jsonb->'payload'->'document'->'signing_parties'->0->'pki_signature_details'->>'name' as esign_name`)
- `ops_kyc_request_tracker`: `userid`, `status`, `rejection_reason`
- `referralsignupmapping`: `id`, `userid`, `reward_scheme` (`'STANDARD'`, `'TWO_X'`)
- `referral_interest_rewards`: `referral_signup_mapping_id`
- `modification_change_log`: `id`, `userid`, `modification_task` (`'MOBILE_CHANGE'`, `'EMAIL_CHANGE'`), `created_at`, `last_updated`
- `transaction_blocked_mobile_numbers`: `mobile_number`
- `user_bank_details` (`ub`) / `bank_account_details` (`bad`): `ub.userid`, `ub.account_ref_id`, `ub.product_type` (`'OBP'`), `ub.status`; `bad.id`, `account_number`, `account_holder_name`, `ifsc`, `product_type`, `created_at`, `last_updated` (join `bad.id = ub.account_ref_id`)
- `fd_partner_user`: `userid`, `partner` (`'UPSWING'`)
- `fd_order`, `fd_payment`, `fd_application`, `fd_application_investment_details`, `fd_bank`, `embedded_fd_order`, `embedded_fd_investment_details` (use `fd_details` / `unity_fd_account` template shapes)
- `dematdetailsofuser`: `userid`
- `ivory_membership`: `userid`, `current_aum`, `grace_start_date`, `status`, `updated_at`, `created_at`
