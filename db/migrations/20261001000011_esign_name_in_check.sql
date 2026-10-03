-- migrate:up
-- The check for "Fix user name to match the Esign" also shows the name Digio returned (latest e-signed document),
-- so the person running it can copy it and compare it with the saved name.
update sql_templates set check_sql = $q$select u.userid, u.usermobilenumber, m.address_proof_name as current_name, e.esign_name from master_address_details m join usertable u on u.userid = m.userid left join lateral (select ued.vendor_webhook_response::jsonb->'payload'->'document'->'signing_parties'->0->'pki_signature_details'->>'name' as esign_name from user_esigned_documents ued where ued.userid = u.userid order by ued.created_at desc limit 1) e on true where u.usermobilenumber = '{{user_phone_number}}';$q$
where key = 'fix_esign_name';

-- migrate:down
update sql_templates set check_sql = $q$select u.userid, u.usermobilenumber, m.address_proof_name as current_name from master_address_details m join usertable u on u.userid = m.userid where u.usermobilenumber = '{{user_phone_number}}';$q$
where key = 'fix_esign_name';
