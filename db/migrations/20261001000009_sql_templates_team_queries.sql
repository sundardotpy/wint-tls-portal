-- migrate:up
-- SQL Repo: the team's first batch of queries (from the shared sheet). Queries are copied as written; the only
-- edits are placeholders: {{appsmith.store.UserId}} and {{UserId}} became {{user_id}}, a hard-coded sample user id
-- became {{userid}}, and the "Deletion check" row, which held four alternatives, is four lookups.
-- Lookups are queries we run ourselves in Metabase; changes are run with the authorised POC.
insert into sql_templates (key, title, description, category, risk, params, sql_text, check_sql, notes, position) values
('bank_account_owner', $t$Which user a bank account belongs to$t$, $d$Finds the user a bank account number is linked to, with the account holder name, IFSC and status.$d$, $c$Bank$c$, 'read', $j$[
 {
  "key": "user_bank_account_number",
  "label": "Bank account number",
  "kind": "digits",
  "example": "123456789012"
 }
]$j$::jsonb, $q$select ub.userid, bad.account_number, bad.account_holder_name, bad.ifsc, bad.product_type, ub.status, bad.created_at, bad.last_updated
from user_bank_details as ub
left join bank_account_details as bad on bad.id = ub.account_ref_id
where ub.product_type = 'OBP'
and bad.account_number = '{{user_bank_account_number}}';$q$, NULL, NULL, 80),
('deletion_log_by_mobile', $t$Deletion check: account log by mobile number$t$, $d$Checks whether the user's account is deleted, or what state it is in.$d$, $c$Account$c$, 'read', $j$[
 {
  "key": "user_mobile_number",
  "label": "User mobile number",
  "kind": "phone",
  "example": "9876543210"
 }
]$j$::jsonb, $q$select * from user_account_log where usermobilenumber = '{{user_mobile_number}}';$q$, NULL, NULL, 90),
('deletion_user_by_mobile', $t$Deletion check: user record by mobile number$t$, $d$Checks whether the user's account is deleted, or what state it is in.$d$, $c$Account$c$, 'read', $j$[
 {
  "key": "user_mobile_number",
  "label": "User mobile number",
  "kind": "phone",
  "example": "9876543210"
 }
]$j$::jsonb, $q$select * from usertable where usermobilenumber = '{{user_mobile_number}}';$q$, NULL, NULL, 91),
('deletion_log_by_userid', $t$Deletion check: account log by user id$t$, $d$Checks whether the user's account is deleted, or what state it is in.$d$, $c$Account$c$, 'read', $j$[
 {
  "key": "user_id",
  "label": "User id",
  "kind": "int",
  "example": "1234567"
 }
]$j$::jsonb, $q$select * from user_account_log where userid = {{user_id}};$q$, NULL, NULL, 92),
('deletion_user_by_userid', $t$Deletion check: user record by user id$t$, $d$Checks whether the user's account is deleted, or what state it is in.$d$, $c$Account$c$, 'read', $j$[
 {
  "key": "user_id",
  "label": "User id",
  "kind": "int",
  "example": "1234567"
 }
]$j$::jsonb, $q$select * from usertable where userid = {{user_id}};$q$, NULL, NULL, 93),
('fd_pci_upswing', $t$PCI used for FD (Upswing)$t$, $d$Shows the partner client id (PCI) of the user's Upswing account, from their Wint user id.$d$, $c$FD$c$, 'read', $j$[
 {
  "key": "userid",
  "label": "User id",
  "kind": "int",
  "example": "1234567"
 }
]$j$::jsonb, $q$Select * from fd_partner_user where userid = '{{userid}}' and partner = 'UPSWING'$q$, NULL, NULL, 100),
('fd_details', $t$FD details$t$, $d$Lists the user's FD orders: bank, amount, tenure, interest rate, maturity and status.$d$, $c$FD$c$, 'read', $j$[
 {
  "key": "user_id",
  "label": "User id",
  "kind": "int",
  "example": "1234567"
 }
]$j$::jsonb, $q$select application -> 'RecWrapperFD'->'FDRecordsObjList'->0->'objFD_Details'->>'AppFormNo' as applicationId, 
fd_bank.bank_name as BankName, 
fd_order.creation_timestamp as orderCreatedAt, fd_order.amount, fd_order.tenure_in_months as tenure, 
fd_order.interest_rate as interestrate, fd_application_investment_details.maturity_date as maturityDate, 
fd_application_investment_details.total_maturity_amount as maturityAmount,
case when fd_order.payout_frequency = '0' then 'At Maturity' when fd_order.payout_frequency = '1' then 'Annual' when fd_order.payout_frequency = '12' then 'Monthly' when fd_order.payout_frequency = '4' then 'Quarterly' when fd_order.payout_frequency = '2' then 'Haly Yearly' end as payoutFrequency, application_status as applicationStatus
from fd_bank
inner JOIN fd_order using(bank_id)
inner join fd_payment using(order_id)
inner join fd_application using(order_id)
left join fd_application_investment_details using(application_id)
inner join usertable on fd_order.user_id = userid
where userid='{{user_id}}'
union
select null as applicationid, bank_name as bankname, efo.created_at as ordercreatedat, principal_invested as amount,
(maturity_date - open_date) as tenure,
efid.interest_rate as interrestrate,
efid.maturity_date as maturitydate, efid.total_maturity_amount as maturityamount, 
null as payoutfrequency,
efo.status as applicationstatus
from
fd_bank
inner join 
embedded_fd_order as efo using(bank_id)
inner join embedded_fd_investment_details as efid using(order_id)
inner join usertable on efo.userid = usertable.userid
where usertable.userid = '{{user_id}}';$q$, NULL, NULL, 110),
('ddpi_esign_name', $t$DDPI signing error: e-sign name mismatch$t$, $d$Compares the name in our database with the e-sign name Digio returned, to find a DDPI name mismatch.$d$, $c$eSign$c$, 'read', $j$[
 {
  "key": "user_id",
  "label": "User id",
  "kind": "int",
  "example": "1234567"
 }
]$j$::jsonb, $q$SELECT 
        ued.created_at, 
        ued.vendor_webhook_response::jsonb->'payload'->'document'->'signing_parties'->0->'pki_signature_details'->>'name' as esign_name,
        mad.address_proof_name
FROM 
        master_address_details mad 
INNER JOIN
        user_esigned_documents ued USING(userid)
WHERE 
        userid = {{user_id}}
        AND ued.document_type = 'DDPI_FORM'
ORDER BY
        ued.document_count DESC$q$, NULL, NULL, 120),
('old_demat_details', $t$Old demat details$t$, $d$Demat details a user linked earlier, when external demat accounts were allowed, before the move to our in-house demat.$d$, $c$Demat$c$, 'read', $j$[
 {
  "key": "userid",
  "label": "User id",
  "kind": "int",
  "example": "1234567"
 }
]$j$::jsonb, $q$select * from dematdetailsofuser where userid = '{{userid}}'$q$, NULL, NULL, 130),
('user_aum', $t$User AUM (in lakhs)$t$, $d$The user's AUM in lakhs, with the grace period dates, days left and status.$d$, $c$AUM$c$, 'read', $j$[
 {
  "key": "user_id",
  "label": "User id",
  "kind": "int",
  "example": "1234567"
 }
]$j$::jsonb, $q$SELECT
  ROUND(ivory.current_aum / 100000.0, 2) AS "AUM Lakhs",
  (ivory.grace_start_date AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date AS grace_start_date,
  ((ivory.grace_start_date AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date + 75) - (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date AS grace_days_left,
  ivory.status,
  (ivory.updated_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date AS updated_at,
  (ivory.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date AS created_at
FROM
  ivory_membership ivory
  LEFT JOIN usertable u USING (userid)
WHERE
  userid = {{user_id}}$q$, NULL, NULL, 140),
('unity_fd_account', $t$Unity FD account details$t$, $d$Fetches the user's Unity FD details, including the account id and FD account number.$d$, $c$FD$c$, 'read', $j$[
 {
  "key": "user_id",
  "label": "User id",
  "kind": "int",
  "example": "1234567"
 }
]$j$::jsonb, $q$select
account_id as Account_ID,
fd_account_no as FD_Account_Number,
case when (order_payment_type = 'OFFLINE')
       then 'Direct Bank Transfer'
       else 'Razorpay' end as FD_Booking_Payment_Mode,
principal_invested as FD_Amount,
interest_rate as Interest_rate,
tenure_in_days as Tenor_in_Days,
application_status as FD_Status,
open_date as FD_Opening_Date,
maturity_date as FD_Maturity_Date,
payout_frequency,
total_maturity_amount as FD_Maturity_amount,
auto_renewal_option as FD_Maturity_instructions
from fd_application_investment_details 
join fd_application using(application_id) 
join  fd_order using(order_id)
left join usertable on usertable.userid = fd_order.user_id
where fd_order.bank_id = 1108 and usertable.userid = '{{user_id}}'$q$, NULL, NULL, 150),
('remove_mobile_change_cooling', $t$Remove cooling period for a number change$t$, $d$Moves the last updated time of the user's latest mobile number change four months back, so the cooling period no longer blocks a new change.$d$, $c$Mobile$c$, 'update', $j$[
 {
  "key": "user_id",
  "label": "User id",
  "kind": "int",
  "example": "1234567"
 }
]$j$::jsonb, $q$update modification_change_log set last_updated = now() - interval '4 months' where id = ( select id from modification_change_log where userid = {{user_id}} and modification_task = 'MOBILE_CHANGE' order by created_at desc);$q$, $k$select id, userid, modification_task, created_at, last_updated from modification_change_log where userid = {{user_id}} and modification_task = 'MOBILE_CHANGE' order by created_at desc;$k$, $n$The check should return one row. If it returns several, the update fails with "more than one row returned by a subquery". Tell Shashank rather than changing the query.$n$, 50),
('trai_reactivation', $t$TRAI reactivation: unblock a mobile number$t$, $d$Removes a mobile number from the TRAI blocked list that was shared to block inactive numbers, after the user confirmed their number is active.$d$, $c$Mobile$c$, 'delete', $j$[
 {
  "key": "user_mobile_number",
  "label": "User mobile number",
  "kind": "phone",
  "example": "9876543210"
 }
]$j$::jsonb, $q$DELETE FROM transaction_blocked_mobile_numbers WHERE mobile_number = '{{user_mobile_number}}';$q$, $k$select * from transaction_blocked_mobile_numbers where mobile_number = '{{user_mobile_number}}';$k$, $n$Only after the user has confirmed that their number is active. The check should return one row.$n$, 60),
('pan_name_after_nsdl', $t$Update name after the NSDL update$t$, $d$Updates the PAN name in our database after the NSDL update succeeded, when the user asked for it through the form.$d$, $c$PAN$c$, 'update', $j$[
 {
  "key": "user_updated_name",
  "label": "Updated name",
  "kind": "text",
  "example": "Aditi Rao"
 },
 {
  "key": "user_mobile_number",
  "label": "User mobile number",
  "kind": "phone",
  "example": "9876543210"
 }
]$j$::jsonb, $q$update master_pan_details set pan_name = '{{user_updated_name}}' where userid in (select userid from usertable where usermobilenumber = '{{user_mobile_number}}')$q$, $k$select u.userid, u.usermobilenumber, m.pan_name as current_pan_name from master_pan_details m join usertable u on u.userid = m.userid where u.usermobilenumber = '{{user_mobile_number}}';$k$, $n$Only after the NSDL update has succeeded. The check should return exactly one row, for the right user.$n$, 70);

-- migrate:down
delete from sql_templates where key in ('bank_account_owner', 'deletion_log_by_mobile', 'deletion_user_by_mobile', 'deletion_log_by_userid', 'deletion_user_by_userid', 'fd_pci_upswing', 'fd_details', 'ddpi_esign_name', 'old_demat_details', 'user_aum', 'unity_fd_account', 'remove_mobile_change_cooling', 'trai_reactivation', 'pan_name_after_nsdl');
