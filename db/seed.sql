-- Idempotent demo data for FolioDesk.
insert into foliodesk.users (name, email, role_title, accent) values
  ('Alex Rivera',  'alex@foliodesk.dev',  'Product Lead',       'indigo'),
  ('Priya Nair',   'priya@foliodesk.dev', 'Engineering Manager','emerald'),
  ('Sam Okafor',   'sam@foliodesk.dev',   'Design Partner',     'amber')
on conflict (email) do update
  set name = excluded.name,
      role_title = excluded.role_title,
      accent = excluded.accent;

-- A welcome document owned by Alex, shared with Priya, so reviewers land on a
-- workspace that already demonstrates both "owned" and "shared with me".
with alex as (select id from foliodesk.users where email = 'alex@foliodesk.dev'),
     priya as (select id from foliodesk.users where email = 'priya@foliodesk.dev'),
     doc as (
       insert into foliodesk.documents (title, owner_id, content)
       select 'Welcome to FolioDesk', alex.id, $json$
       {"type":"doc","content":[
         {"type":"heading","attrs":{"level":1},"content":[{"type":"text","text":"Welcome to FolioDesk"}]},
         {"type":"paragraph","content":[{"type":"text","text":"This is a live document. Edit anything on this page and watch the save indicator in the header."}]},
         {"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"What you can try"}]},
         {"type":"bulletList","content":[
           {"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"Format text as "},{"type":"text","marks":[{"type":"bold"}],"text":"bold"},{"type":"text","text":", "},{"type":"text","marks":[{"type":"italic"}],"text":"italic"},{"type":"text","text":" or "},{"type":"text","marks":[{"type":"underline"}],"text":"underlined"},{"type":"text","text":"."}]}]},
           {"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"Share this document from the Share button, then switch demo users."}]}]},
           {"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"Import a .txt or .md file from the sidebar."}]}]}
         ]},
         {"type":"paragraph","content":[{"type":"text","text":"Everything is stored in PostgreSQL, so a refresh keeps your formatting."}]}
       ]}
       $json$::jsonb
       from alex
       where not exists (select 1 from foliodesk.documents where title = 'Welcome to FolioDesk')
       returning id
     )
insert into foliodesk.document_shares (document_id, user_id, permission)
select doc.id, priya.id, 'edit' from doc, priya
on conflict (document_id, user_id) do nothing;
