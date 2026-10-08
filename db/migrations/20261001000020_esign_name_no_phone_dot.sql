-- migrate:up
-- Undo 17: the mobile number in the "Fix user name to match the Esign" query is used as typed, with no trailing ".".
update sql_templates
   set sql_text  = replace(sql_text,  '{{user_phone_number}}.''', '{{user_phone_number}}'''),
       check_sql = replace(check_sql, '{{user_phone_number}}.''', '{{user_phone_number}}''')
 where key = 'fix_esign_name';

-- migrate:down
update sql_templates
   set sql_text  = replace(sql_text,  '{{user_phone_number}}''', '{{user_phone_number}}.'''),
       check_sql = replace(check_sql, '{{user_phone_number}}''', '{{user_phone_number}}.''')
 where key = 'fix_esign_name' and sql_text not like '%{{user_phone_number}}.''%';
