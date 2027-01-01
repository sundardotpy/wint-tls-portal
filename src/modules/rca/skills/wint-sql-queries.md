# Writing the database check

Add a `dataCheck` when the answer sits in the Wint database: KYC status or rejection reason, e-sign and PAN names, bank account, FD orders, demat, AUM, referral mapping, mobile or email change cooling period, a blocked number, account deletion. The team lead runs it in Metabase and pastes the result back.

1. **Start from a tested /sql template** when one fits. Join or trim it; keep its tables and columns.
2. **One read-only statement** (`select`, or `with … select`). When data has to be changed, name the template in a next step instead: "Run /sql template `fix_esign_name` with Shashank".
3. **Identifiers are handles:** `'{{mobile}}'`, `'{{email}}'`, `'{{pan}}'` in quotes, `{{userid}}` for the user ID. Use one even if it is not in the list of identifiers: the team lead is asked to fill it in. Never write a masked value (`…5983`).
4. **Only the tables and columns below or in the templates.** List anything else in `unconfirmed`. For bonds, repayments and orders there are no confirmed tables: point to the Finder tab in `stillUnclear` instead of guessing a query.
5. Select the few columns that settle the question. Dates in IST: `(ts at time zone 'UTC' at time zone 'Asia/Kolkata')::date`.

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
