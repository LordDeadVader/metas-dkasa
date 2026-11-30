-- =====================================================================
-- Metas DKasa — schema inicial
-- Rode no Supabase: SQL Editor → cole este arquivo → Run
-- (ou `supabase db push` com a CLI ligada ao projeto)
-- =====================================================================

-- ---------- Allowlist: só estes e-mails podem criar conta ----------
create table if not exists public.allowed_emails (
  email text primary key check (email = lower(email)),
  display_name text
);
alter table public.allowed_emails enable row level security;
-- Sem policies: ninguém lê/escreve pelo app. Gerencie pelo SQL Editor.

create or replace function public.enforce_allowlist()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is null or not exists (select 1 from public.allowed_emails where email = lower(new.email)) then
    raise exception 'EMAIL_NAO_AUTORIZADO';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_allowlist on auth.users;
create trigger enforce_allowlist
  before insert on auth.users
  for each row execute function public.enforce_allowlist();

-- ---------- Casa e membros ----------
create table if not exists public.houses (
  id uuid primary key,
  name text not null default 'Nossa Casa',
  people_count int not null default 2 check (people_count between 1 and 20),
  reserve numeric(14,2) not null default 0,
  capital numeric(14,2) not null default 0,
  main_goal text check (main_goal in ('emergencia','viagem','investimento','imovel','divida','outro')),
  main_goal_note text,
  extra_debt numeric(14,2) not null default 0,
  onboarded boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table if not exists public.members (
  id uuid primary key references auth.users(id) on delete cascade,
  house_id uuid not null references public.houses(id) on delete cascade,
  name text not null default '',
  net_income numeric(14,2) not null default 0,
  hours_per_week numeric(5,1) not null default 0,
  skills text[] not null default '{}',
  ideas text[] not null default '{}',
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);
create index if not exists members_house_idx on public.members(house_id);

-- No máximo 2 membros por casa
create or replace function public.limit_members()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.members where house_id = new.house_id and id <> new.id) >= 2 then
    raise exception 'CASA_CHEIA';
  end if;
  return new;
end;
$$;
drop trigger if exists limit_members on public.members;
create trigger limit_members before insert on public.members
  for each row execute function public.limit_members();

-- É membro da casa? (security definer evita recursão nas policies)
create or replace function public.is_member(h uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.members m where m.id = auth.uid() and m.house_id = h and not m.deleted);
$$;

-- Entra na casa: cria a casa no 1º acesso e coloca o 2º membro na mesma casa.
create or replace function public.join_house()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  mail text;
  dname text;
  hid uuid;
begin
  if uid is null then raise exception 'NAO_AUTENTICADO'; end if;

  select house_id into hid from public.members where id = uid;
  if hid is not null then return hid; end if;

  select lower(email) into mail from auth.users where id = uid;
  select display_name into dname from public.allowed_emails where email = mail;
  if not found then raise exception 'EMAIL_NAO_AUTORIZADO'; end if;

  -- trava para os dois não criarem casas diferentes ao mesmo tempo
  perform pg_advisory_xact_lock(hashtext('dkasa_join_house'));

  select h.id into hid
  from public.houses h
  where not h.deleted and (select count(*) from public.members m where m.house_id = h.id) < 2
  order by h.created_at
  limit 1;

  if hid is null then
    hid := gen_random_uuid();
    insert into public.houses (id) values (hid);
  end if;

  insert into public.members (id, house_id, name)
  values (uid, hid, coalesce(dname, split_part(mail, '@', 1)));

  return hid;
end;
$$;
revoke all on function public.join_house() from public, anon;
grant execute on function public.join_house() to authenticated;

-- ---------- Tabelas de dados ----------
create table if not exists public.income_sources (
  id uuid primary key,
  house_id uuid not null references public.houses(id) on delete cascade,
  owner_id uuid references public.members(id) on delete set null,
  type text not null,
  name text not null default '',
  amount numeric(14,2) not null default 0,
  frequency text not null default 'mensal',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table if not exists public.fixed_expenses (
  id uuid primary key,
  house_id uuid not null references public.houses(id) on delete cascade,
  owner_id uuid references public.members(id) on delete set null,
  category text not null default 'outros',
  name text not null default '',
  amount numeric(14,2) not null default 0,
  due_day int check (due_day between 1 and 31),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table if not exists public.variable_expenses (
  id uuid primary key,
  house_id uuid not null references public.houses(id) on delete cascade,
  owner_id uuid references public.members(id) on delete set null,
  date date not null,
  category text not null default 'outros',
  description text not null default '',
  amount numeric(14,2) not null default 0,
  source text not null default 'manual',
  import_hash text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);
create index if not exists variable_expenses_date_idx on public.variable_expenses(house_id, date);

create table if not exists public.debts (
  id uuid primary key,
  house_id uuid not null references public.houses(id) on delete cascade,
  owner_id uuid references public.members(id) on delete set null,
  name text not null default '',
  balance numeric(14,2) not null default 0,
  start_balance numeric(14,2) not null default 0,
  rate numeric(8,4) not null default 0,
  rate_period text not null default 'am' check (rate_period in ('am','aa')),
  interest_type text not null default 'composto' check (interest_type in ('composto','simples')),
  min_payment numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table if not exists public.debt_payments (
  id uuid primary key,
  house_id uuid not null references public.houses(id) on delete cascade,
  debt_id uuid not null references public.debts(id) on delete cascade,
  date date not null,
  amount numeric(14,2) not null default 0,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table if not exists public.goals (
  id uuid primary key,
  house_id uuid not null references public.houses(id) on delete cascade,
  owner_id uuid references public.members(id) on delete set null,
  name text not null default '',
  kind text not null default 'outro',
  target numeric(14,2) not null default 0,
  current numeric(14,2) not null default 0,
  deadline date,
  account text,
  priority int not null default 10,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table if not exists public.assets (
  id uuid primary key,
  house_id uuid not null references public.houses(id) on delete cascade,
  owner_id uuid references public.members(id) on delete set null,
  name text not null default '',
  kind text not null default 'outros',
  value numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table if not exists public.net_worth_snapshots (
  id uuid primary key,
  house_id uuid not null references public.houses(id) on delete cascade,
  month text not null,
  assets numeric(14,2) not null default 0,
  liabilities numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table if not exists public.checks (
  id uuid primary key,
  house_id uuid not null references public.houses(id) on delete cascade,
  module text not null,
  key text not null,
  done boolean not null default false,
  done_by uuid,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table if not exists public.ideas (
  id uuid primary key,
  house_id uuid not null references public.houses(id) on delete cascade,
  owner_id uuid references public.members(id) on delete set null,
  name text not null default '',
  scores jsonb not null default '{}'::jsonb,
  chosen boolean not null default false,
  launch_start date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

create table if not exists public.ai_analyses (
  id uuid primary key,
  house_id uuid not null references public.houses(id) on delete cascade,
  module text not null,
  view text not null default 'casa',
  response text not null default '',
  model text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted boolean not null default false
);

-- ---------- Row Level Security ----------
alter table public.houses enable row level security;
alter table public.members enable row level security;

drop policy if exists houses_rw on public.houses;
create policy houses_rw on public.houses for all to authenticated
  using (public.is_member(id)) with check (public.is_member(id));

drop policy if exists members_select on public.members;
create policy members_select on public.members for select to authenticated
  using (public.is_member(house_id));
drop policy if exists members_insert on public.members;
create policy members_insert on public.members for insert to authenticated
  with check (public.is_member(house_id));
drop policy if exists members_update on public.members;
create policy members_update on public.members for update to authenticated
  using (public.is_member(house_id)) with check (public.is_member(house_id));

do $$
declare t text;
begin
  foreach t in array array['income_sources','fixed_expenses','variable_expenses','debts','debt_payments','goals','assets','net_worth_snapshots','checks','ideas','ai_analyses']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_rw', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_member(house_id)) with check (public.is_member(house_id))', t || '_rw', t);
    execute format('create index if not exists %I on public.%I(house_id)', t || '_house_idx', t);
  end loop;
end $$;

-- Permissões: só usuários autenticados (RLS restringe à própria casa)
do $$
declare t text;
begin
  foreach t in array array['houses','members','income_sources','fixed_expenses','variable_expenses','debts','debt_payments','goals','assets','net_worth_snapshots','checks','ideas','ai_analyses']
  loop
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
revoke all on public.allowed_emails from anon, authenticated;

-- ---------- Realtime ----------
do $$
declare t text;
begin
  foreach t in array array['houses','members','income_sources','fixed_expenses','variable_expenses','debts','debt_payments','goals','assets','net_worth_snapshots','checks','ideas','ai_analyses']
  loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
