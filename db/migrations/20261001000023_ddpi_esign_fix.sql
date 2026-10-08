-- migrate:up
-- DDPI e-sign name mismatch becomes a change query (runs with Shashank), next to "Fix user name to match the Esign" (Aadhaar e-sign).
-- The lookup it used to be is now the check, found by mobile number like its sibling; the update sets the name on the e-sign.
update sql_templates set
  risk        = 'update',
  category    = 'Users',
  position    = 11,
  description = 'DDPI signing fails because the name saved for the user does not match the name Digio returned on the DDPI form. Sets the address proof name to the e-sign name. Same fix as the Aadhaar e-sign one; this is the DDPI version.',
  notes       = 'Run the check first: it lists the DDPI e-sign documents for this number, newest first, with the name on the e-sign next to the saved name. Every row must be the same user. If the numbers or users look wrong, stop and find out why before updating.',
  params      = '[{"key": "user_esign_name", "kind": "text", "label": "Name on the e-sign", "example": "Aditi Rao"}, {"key": "user_phone_number", "kind": "phone", "label": "User mobile number", "example": "9876543210"}]'::jsonb,
  sql_text    = $q$update master_address_details set address_proof_name ='{{user_esign_name}}' where userid in (select userid from usertable where usermobilenumber = '{{user_phone_number}}');$q$,
  check_sql   = $q$select u.userid, u.usermobilenumber, ued.created_at, ued.vendor_webhook_response::jsonb->'payload'->'document'->'signing_parties'->0->'pki_signature_details'->>'name' as esign_name, mad.address_proof_name from usertable u join master_address_details mad on mad.userid = u.userid join user_esigned_documents ued on ued.userid = u.userid where u.usermobilenumber = '{{user_phone_number}}' and ued.document_type = 'DDPI_FORM' order by ued.document_count desc;$q$
 where key = 'ddpi_esign_name';

-- migrate:down
update sql_templates set
  risk        = 'read',
  category    = 'eSign',
  position    = 120,
  description = 'Compares the name in our database with the e-sign name Digio returned, to find a DDPI name mismatch.',
  notes       = null,
  params      = '[{"key": "user_id", "kind": "int", "label": "User id", "example": "1234567"}]'::jsonb,
  sql_text    = $q$SELECT 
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
        ued.document_count DESC$q$,
  check_sql   = null
 where key = 'ddpi_esign_name';
