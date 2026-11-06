-- migrate:up
-- SQL repo: the "Run the check first: it should return exactly one row..." note is dropped; the check query is shown anyway.
update sql_templates set notes = null
 where notes = 'Run the check first: it should return exactly one row, for the right user. If it returns several, stop and find out why before updating.';

-- migrate:down
update sql_templates set notes = 'Run the check first: it should return exactly one row, for the right user. If it returns several, stop and find out why before updating.'
 where key = 'fix_esign_name' and notes is null;
