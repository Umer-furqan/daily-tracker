-- Run once in the Supabase SQL editor. Put your own email in only_the_owner().
create table public.entries (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  col text not null check (col in ('expenses','log','days','journal','plan')),
  id text not null check (length(id) between 1 and 200),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 262144),
  updated_at timestamptz not null default now(),
  primary key (user_id, col, id)
);
alter table public.entries enable row level security;
revoke all on public.entries from anon, authenticated;
grant select, insert, update, delete on public.entries to authenticated;
create policy "Only your own entries" on public.entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
alter publication supabase_realtime add table public.entries;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create function private.only_the_owner() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if lower(new.email) is distinct from 'owner@example.com' then raise exception 'This app has one owner.'; end if;
  return new;
end $$;
create trigger only_the_owner before insert or update of email on auth.users for each row execute function private.only_the_owner();
