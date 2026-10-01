-- migrate:up
-- Konnect Insights ticketing view, under the CX collection (icon: public/tool-icons/konnect.png).
insert into tools (collection_id, name, url, kind, icon, position)
select c.id, 'Konnect Insights', 'https://app.konnectinsights.com/TicketingView?PageType=Opened', 'website', 'konnect',
       coalesce((select max(t.position) + 1 from tools t where t.collection_id = c.id), 0)
  from tool_collections c where c.name = 'CX'
on conflict (collection_id, name) do nothing;

-- migrate:down
delete from tools where name = 'Konnect Insights' and collection_id = (select id from tool_collections where name = 'CX');
