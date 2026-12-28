-- Gym tables. They sit next to the bet tracker's tables and use the same logins.
-- Each person can only reach their own rows, and only after the emailed login code.
create table public.gym_profile(
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 start_date date not null, bodyweight numeric, custom jsonb not null default '{}', days jsonb not null default '{}',
 core jsonb not null default '[]', updated_at timestamptz not null default now());
-- exercise is an id from plan.js, or '@endurance' (with no sets) to mark the day as an endurance session
create table public.gym_logs(
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 day date not null, exercise text not null, sets jsonb not null, updated_at timestamptz not null default now(),
 primary key(user_id,day,exercise));
create table public.gym_runs(
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 id text not null, day date not null, km numeric not null check(km>0), sec numeric not null check(sec>0),
 updated_at timestamptz not null default now(), primary key(user_id,id));

alter table public.gym_profile enable row level security;
alter table public.gym_logs enable row level security;
alter table public.gym_runs enable row level security;
revoke all on public.gym_profile,public.gym_logs,public.gym_runs from anon,authenticated;
grant select,insert,update,delete on public.gym_profile,public.gym_logs,public.gym_runs to authenticated;

create policy gym_profile_own on public.gym_profile for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy gym_logs_own on public.gym_logs for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy gym_runs_own on public.gym_runs for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy gym_profile_require_code on public.gym_profile as restrictive for all to authenticated using(login_verified()) with check(login_verified());
create policy gym_logs_require_code on public.gym_logs as restrictive for all to authenticated using(login_verified()) with check(login_verified());
create policy gym_runs_require_code on public.gym_runs as restrictive for all to authenticated using(login_verified()) with check(login_verified());
