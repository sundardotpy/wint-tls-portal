-- migrate:up
-- SQL Repo: reusable SQL templates with {{placeholders}}. The portal only BUILDS the SQL (fills the values safely
-- and lets the person copy it); it never runs anything against the Wint database.
create type sql_risk as enum ('read', 'update', 'delete');

create table sql_templates (
  id           integer generated always as identity primary key,
  key          text     not null unique check (key ~ '^[a-z0-9_]+$'),
  title        text     not null,
  description  text     not null default '',
  category     text     not null,
  risk         sql_risk not null,
  params       jsonb    not null default '[]',   -- [{key, label, kind: text|phone|int, example?}]
  sql_text     text     not null,                -- the statement(s) with {{key}} placeholders
  check_sql    text,                             -- read-only query to run first, to see who the change will hit
  notes        text,
  position     smallint not null default 0,
  is_active    boolean  not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint params_is_array check (jsonb_typeof(params) = 'array')
);
create trigger sql_templates_touch before update on sql_templates for each row execute function touch_updated_at();

insert into sql_templates (key, title, description, category, risk, params, sql_text, check_sql, notes, position) values
('fix_esign_name',
 'Fix user name to match the Esign',
 'The name saved for the user does not match the name Digio returned after they e-signed, which breaks the e-sign. Sets the address proof name to the e-sign name.',
 'Users', 'update',
 $j$[
  {"key":"user_esign_name","label":"Name on the e-sign","kind":"text","example":"Aditi Rao"},
  {"key":"user_phone_number","label":"User mobile number","kind":"phone","example":"9876543210"}
 ]$j$::jsonb,
 $q$update master_address_details set address_proof_name ='{{user_esign_name}}' where userid in (select userid from usertable where usermobilenumber = '{{user_phone_number}}');$q$,
 $q$select u.userid, u.usermobilenumber, m.address_proof_name as current_name from master_address_details m join usertable u on u.userid = m.userid where u.usermobilenumber = '{{user_phone_number}}';$q$,
 'Run the check first: it should return exactly one row, for the right user. If it returns several, stop and find out why before updating.',
 10),

('referral_two_x',
 'Move a referee to the 2x referral program',
 'Sets the referral reward scheme to TWO_X for a referee, when it did not happen through the normal flow or in an ad hoc case.',
 'Referrals', 'update',
 $j$[
  {"key":"referee_user_id","label":"Referee user id","kind":"int","example":"1234567"}
 ]$j$::jsonb,
 $q$update referralsignupmapping set reward_scheme='TWO_X' where userid = {{referee_user_id}};$q$,
 $q$select id, userid, reward_scheme from referralsignupmapping where userid = {{referee_user_id}};$q$,
 'The check should return one row. If it returns none, this user was never mapped to a referral and the update would change nothing.',
 20),

('referral_unmap',
 'Unmap a referral',
 'Removes the referral for a referee: first the interest reward rows that hang off the mapping, then the mapping itself.',
 'Referrals', 'delete',
 $j$[
  {"key":"referee_user_id","label":"Referee user id","kind":"int","example":"1234567"}
 ]$j$::jsonb,
 $q$DELETE FROM referral_interest_rewards
WHERE referral_signup_mapping_id = (
SELECT id
FROM referralsignupmapping
WHERE userid = '{{referee_user_id}}'
);

DELETE FROM referralsignupmapping
WHERE userid = '{{referee_user_id}}';$q$,
 $q$select m.id as mapping_id, m.userid, (select count(*) from referral_interest_rewards r where r.referral_signup_mapping_id = m.id) as reward_rows from referralsignupmapping m where m.userid = '{{referee_user_id}}';$q$,
 'This cannot be undone. Copy the check result somewhere first, and run both statements together, in this order.',
 30),

('kyc_rejection_reason',
 'Check KYC rejection reason',
 'Shows the KYC request rows for a user, including the reason the KYC was rejected.',
 'KYC', 'read',
 $j$[
  {"key":"userid","label":"User id","kind":"int","example":"1234567"}
 ]$j$::jsonb,
 $q$select * from ops_kyc_request_tracker where userid = {{userid}};$q$,
 NULL,
 NULL,
 40);

-- migrate:down
drop table sql_templates;
drop type sql_risk;
