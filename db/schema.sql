-- FolioDesk schema (PostgreSQL).
-- Everything lives in a dedicated `foliodesk` schema so the app can share a
-- database with unrelated applications without any chance of a name clash.
create schema if not exists foliodesk;
create extension if not exists "pgcrypto";

create table if not exists foliodesk.users (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  email      text not null unique,
  role_title text not null default 'Member',
  accent     text not null default 'indigo',
  created_at timestamptz not null default now()
);

create table if not exists foliodesk.documents (
  id         uuid primary key default gen_random_uuid(),
  title      text not null default 'Untitled document',
  content    jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  owner_id   uuid not null references foliodesk.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Added after the first cut: version history needs to know who wrote the
-- state it is about to replace, so a handover between editors can preserve
-- the outgoing person's work under their name.
alter table foliodesk.documents
  add column if not exists last_edited_by uuid references foliodesk.users(id) on delete set null;

create table if not exists foliodesk.document_shares (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references foliodesk.documents(id) on delete cascade,
  user_id     uuid not null references foliodesk.users(id) on delete cascade,
  permission  text not null default 'edit' check (permission in ('view','edit')),
  created_at  timestamptz not null default now(),
  constraint document_shares_unique_pair unique (document_id, user_id)
);

create index if not exists documents_owner_id_idx      on foliodesk.documents(owner_id);
create index if not exists documents_updated_at_idx    on foliodesk.documents(updated_at desc);
create index if not exists document_shares_user_id_idx on foliodesk.document_shares(user_id);
create index if not exists document_shares_doc_id_idx  on foliodesk.document_shares(document_id);

create or replace function foliodesk.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists documents_touch_updated_at on foliodesk.documents;
create trigger documents_touch_updated_at
  before update on foliodesk.documents for each row execute function foliodesk.touch_updated_at();

-- An owner is implicitly privileged; never also store them as a collaborator.
create or replace function foliodesk.reject_owner_share() returns trigger language plpgsql as $$
begin
  if exists (select 1 from foliodesk.documents d
             where d.id = new.document_id and d.owner_id = new.user_id)
  then raise exception 'owner_cannot_be_collaborator'; end if;
  return new;
end; $$;

drop trigger if exists document_shares_reject_owner on foliodesk.document_shares;
create trigger document_shares_reject_owner
  before insert or update on foliodesk.document_shares
  for each row execute function foliodesk.reject_owner_share();

-- ---------------------------------------------------------------------------
-- Version history
--
-- A snapshot of a document's title and content at a point in time. We do NOT
-- snapshot every autosave: a burst of typing would produce dozens of
-- near-identical rows. Instead a snapshot is taken when the previous one is
-- older than the checkpoint interval, or when a different person is editing —
-- so the history reads as "who changed what, and roughly when".
-- ---------------------------------------------------------------------------
create table if not exists foliodesk.document_versions (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references foliodesk.documents(id) on delete cascade,
  title       text not null,
  content     jsonb not null,
  word_count  integer not null default 0,
  saved_by    uuid references foliodesk.users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists document_versions_doc_idx
  on foliodesk.document_versions(document_id, created_at desc);
