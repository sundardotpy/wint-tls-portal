-- migrate:up
-- In usertable the mobile numbers for this lookup are stored with a trailing ".", so the number typed in the form is
-- followed by a "." in both the update and its check.
update sql_templates
   set sql_text   = replace(sql_text,   '{{user_phone_number}}''', '{{user_phone_number}}.'''),
       check_sql  = replace(check_sql,  '{{user_phone_number}}''', '{{user_phone_number}}.''')
 where key = 'fix_esign_name' and sql_text not like '%{{user_phone_number}}.''%';

-- migrate:down
update sql_templates
   set sql_text   = replace(sql_text,   '{{user_phone_number}}.''', '{{user_phone_number}}'''),
       check_sql  = replace(check_sql,  '{{user_phone_number}}.''', '{{user_phone_number}}''')
 where key = 'fix_esign_name';
