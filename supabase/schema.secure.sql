create extension if not exists pgcrypto;

create table if not exists public.households (
  id text primary key,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.household_members (
  household_id text not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create table if not exists public.household_state (
  household_id text primary key references public.households(id) on delete cascade,
  roommates jsonb not null default '["Alex","Jamie"]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.chores (
  id uuid primary key default gen_random_uuid(),
  household_id text not null references public.households(id) on delete cascade,
  title text not null,
  notes text not null default '',
  assignee text not null,
  priority text not null check (priority in ('low', 'medium', 'high')),
  due_date date not null,
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  created_at timestamptz not null default now(),
  completed_at timestamptz null
);

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_state enable row level security;
alter table public.chores enable row level security;

create or replace function public.is_household_member(target_household_id text)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.household_members hm
    where hm.household_id = target_household_id
      and hm.user_id = auth.uid()
  );
$$;

-- Households
create policy households_select_member
  on public.households
  for select
  to authenticated
  using (public.is_household_member(id));

create policy households_insert_creator
  on public.households
  for insert
  to authenticated
  with check (created_by = auth.uid());

-- Household membership
create policy household_members_select_member
  on public.household_members
  for select
  to authenticated
  using (public.is_household_member(household_id));

create policy household_members_insert_owner
  on public.household_members
  for insert
  to authenticated
  with check (public.is_household_member(household_id));

-- Shared state
create policy household_state_select_member
  on public.household_state
  for select
  to authenticated
  using (public.is_household_member(household_id));

create policy household_state_update_member
  on public.household_state
  for update
  to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy household_state_insert_member
  on public.household_state
  for insert
  to authenticated
  with check (public.is_household_member(household_id));

-- Chores
create policy chores_select_member
  on public.chores
  for select
  to authenticated
  using (public.is_household_member(household_id));

create policy chores_insert_member
  on public.chores
  for insert
  to authenticated
  with check (public.is_household_member(household_id));

create policy chores_update_member
  on public.chores
  for update
  to authenticated
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy chores_delete_member
  on public.chores
  for delete
  to authenticated
  using (public.is_household_member(household_id));

-- Optional bootstrap helper for first owner account:
-- insert into public.households (id, created_by) values ('chore-home-main', auth.uid());
-- insert into public.household_members (household_id, user_id, role)
-- values ('chore-home-main', auth.uid(), 'owner');
-- insert into public.household_state (household_id, roommates)
-- values ('chore-home-main', '["Alex", "Jamie"]'::jsonb)
-- on conflict (household_id) do nothing;
