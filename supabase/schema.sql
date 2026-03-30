create extension if not exists pgcrypto;

create table if not exists public.household_state (
  household_id text primary key,
  roommates jsonb not null default '["Alex","Jamie"]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.chores (
  id uuid primary key default gen_random_uuid(),
  household_id text not null references public.household_state(household_id) on delete cascade,
  title text not null,
  notes text not null default '',
  assignee text not null,
  priority text not null check (priority in ('low', 'medium', 'high')),
  due_date date not null,
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  created_at timestamptz not null default now(),
  completed_at timestamptz null
);

alter table public.household_state enable row level security;
alter table public.chores enable row level security;

-- Demo-friendly policies for anon access. For production security, add auth and tighten policies.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'household_state' and policyname = 'household_state_public_rw'
  ) then
    create policy household_state_public_rw
      on public.household_state
      for all
      to anon
      using (true)
      with check (true);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'chores' and policyname = 'chores_public_rw'
  ) then
    create policy chores_public_rw
      on public.chores
      for all
      to anon
      using (true)
      with check (true);
  end if;
end $$;
