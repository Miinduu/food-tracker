-- Food Tracker: initial schema.
--
-- Every table belongs to one user through user_id, and row level security
-- limits each signed-in user to their own rows. References between tables
-- include user_id, so a row can only point at rows owned by the same user.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles: per-user settings the server needs, e.g. to send reminders at
-- the right local time. One row per user, created on sign-up.
-- ---------------------------------------------------------------------------

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  -- IANA time zone name (e.g. 'Europe/Vilnius'), set by the app from the device.
  timezone text not null default 'UTC',
  -- ISO weekdays (1 = Monday ... 7 = Sunday) that use the workday plan.
  workdays smallint[] not null default '{1,2,3,4,5}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_workdays_valid check (workdays <@ '{1,2,3,4,5,6,7}'::smallint[])
);

create function public.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users created before this migration ran.
insert into public.profiles (user_id)
select id from auth.users
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Targets: daily calorie and protein targets. A new row starts a new target
-- from that date, so past days keep being judged against the target that
-- applied at the time.
-- ---------------------------------------------------------------------------

create table public.targets (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  effective_from date not null,
  kcal integer not null check (kcal > 0),
  protein_g integer not null check (protein_g >= 0),
  created_at timestamptz not null default now(),
  primary key (user_id, effective_from)
);

-- ---------------------------------------------------------------------------
-- Meals: the library of go-to meals. Archive instead of deleting, so past
-- logs and plan slots keep their meal.
-- ---------------------------------------------------------------------------

create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) > 0),
  kcal integer not null check (kcal >= 0),
  protein_g numeric(5, 1) not null default 0 check (protein_g >= 0),
  notes text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index meals_user_id_idx on public.meals (user_id);

-- ---------------------------------------------------------------------------
-- Plan slots: the weekly plan. A slot applies either to a day type
-- (workday / weekend, using profiles.workdays) or to one specific weekday.
-- If a weekday has any weekday-specific slots, those replace its day-type
-- slots for that day.
-- ---------------------------------------------------------------------------

create table public.plan_slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day_type text check (day_type in ('workday', 'weekend')),
  weekday smallint check (weekday between 1 and 7),
  time_of_day time not null,
  meal_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint plan_slots_one_day_kind check ((day_type is null) <> (weekday is null)),
  foreign key (meal_id, user_id) references public.meals (id, user_id)
);

create index plan_slots_user_id_idx on public.plan_slots (user_id);

-- ---------------------------------------------------------------------------
-- Meal logs: what was eaten. kcal and protein_g are filled in by a trigger
-- from the eaten meal and portion, so editing a meal later doesn't change
-- past days.
-- ---------------------------------------------------------------------------

create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The user's local date this log counts toward.
  eaten_on date not null,
  eaten_at timestamptz not null default now(),
  -- The plan slot this log fulfils; null for unplanned extras.
  slot_id uuid,
  -- The planned meal, or the extra that was eaten.
  meal_id uuid not null,
  -- Set when something else was eaten instead of the planned meal.
  swapped_meal_id uuid,
  portion numeric(3, 2) not null default 1 check (portion > 0 and portion <= 5),
  kcal integer not null,
  protein_g numeric(5, 1) not null,
  created_at timestamptz not null default now(),
  foreign key (meal_id, user_id) references public.meals (id, user_id),
  foreign key (swapped_meal_id, user_id) references public.meals (id, user_id),
  foreign key (slot_id, user_id) references public.plan_slots (id, user_id)
    on delete set null (slot_id)
);

create index meal_logs_user_day_idx on public.meal_logs (user_id, eaten_on);

-- One log per slot per day, so taps on two devices can't log a meal twice.
create unique index meal_logs_one_per_slot_per_day
  on public.meal_logs (user_id, slot_id, eaten_on)
  where slot_id is not null;

create function public.fill_meal_log_nutrition() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  eaten record;
begin
  if tg_op = 'INSERT'
    or new.meal_id is distinct from old.meal_id
    or new.swapped_meal_id is distinct from old.swapped_meal_id
    or new.portion is distinct from old.portion
  then
    select m.kcal, m.protein_g into eaten
    from public.meals m
    where m.id = coalesce(new.swapped_meal_id, new.meal_id)
      and m.user_id = new.user_id;

    new.kcal := round(eaten.kcal * new.portion);
    new.protein_g := round(eaten.protein_g * new.portion, 1);
  else
    -- The snapshot only changes with the meal or portion.
    new.kcal := old.kcal;
    new.protein_g := old.protein_g;
  end if;
  return new;
end;
$$;

create trigger meal_logs_fill_nutrition
  before insert or update on public.meal_logs
  for each row execute function public.fill_meal_log_nutrition();

-- ---------------------------------------------------------------------------
-- Weigh-ins: at most one per day.
-- ---------------------------------------------------------------------------

create table public.weigh_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_on date not null,
  kg numeric(5, 2) not null check (kg between 20 and 400),
  source text not null default 'manual' check (source in ('manual', 'health_connect')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, measured_on)
);

-- ---------------------------------------------------------------------------
-- Devices: where reminders are sent, and when each device may receive them.
-- The window is in the user's time zone; notify_from > notify_until means it
-- runs past midnight. No window means any time.
-- ---------------------------------------------------------------------------

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  platform text not null check (platform in ('android', 'web')),
  fcm_token text unique,
  web_push_subscription jsonb,
  notify_days smallint[] not null default '{1,2,3,4,5,6,7}',
  notify_from time,
  notify_until time,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint devices_notify_days_valid check (notify_days <@ '{1,2,3,4,5,6,7}'::smallint[]),
  constraint devices_window_complete check ((notify_from is null) = (notify_until is null))
);

create index devices_user_id_idx on public.devices (user_id);
create unique index devices_web_push_endpoint_key
  on public.devices ((web_push_subscription ->> 'endpoint'));

-- ---------------------------------------------------------------------------
-- Streak freezes: earned for streaks, spent on a missed day.
-- ---------------------------------------------------------------------------

create table public.streak_freezes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  earned_on date not null,
  used_on date,
  created_at timestamptz not null default now(),
  constraint streak_freezes_used_after_earned check (used_on is null or used_on >= earned_on)
);

create index streak_freezes_user_id_idx on public.streak_freezes (user_id);
create unique index streak_freezes_one_per_day
  on public.streak_freezes (user_id, used_on)
  where used_on is not null;

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger meals_set_updated_at before update on public.meals
  for each row execute function public.set_updated_at();
create trigger plan_slots_set_updated_at before update on public.plan_slots
  for each row execute function public.set_updated_at();
create trigger weigh_ins_set_updated_at before update on public.weigh_ins
  for each row execute function public.set_updated_at();
create trigger devices_set_updated_at before update on public.devices
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security: each signed-in user sees and changes only their rows.
-- Signed-out requests (the anon role) have no policies, so they see nothing.
-- Table privileges come from the project setting "Grant API access to new
-- tables automatically", which must be on.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.targets enable row level security;
alter table public.meals enable row level security;
alter table public.plan_slots enable row level security;
alter table public.meal_logs enable row level security;
alter table public.weigh_ins enable row level security;
alter table public.devices enable row level security;
alter table public.streak_freezes enable row level security;

create policy "Users manage their own profile" on public.profiles
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their own targets" on public.targets
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their own meals" on public.meals
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their own plan slots" on public.plan_slots
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their own meal logs" on public.meal_logs
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their own weigh-ins" on public.weigh_ins
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their own devices" on public.devices
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users manage their own streak freezes" on public.streak_freezes
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Daily totals: calories and protein per day, against the target in effect
-- that day. A day counts toward the streak at 90% of the calorie target.
-- security_invoker makes the view apply the caller's row level security.
-- ---------------------------------------------------------------------------

create view public.daily_totals
with (security_invoker = true)
as
with totals as (
  select user_id, eaten_on, sum(kcal)::integer as kcal, sum(protein_g) as protein_g
  from public.meal_logs
  group by user_id, eaten_on
)
select
  totals.user_id,
  totals.eaten_on,
  totals.kcal,
  totals.protein_g,
  target.kcal as kcal_target,
  target.protein_g as protein_target_g,
  coalesce(totals.kcal >= 0.9 * target.kcal, false) as counts_for_streak
from totals
left join lateral (
  select t.kcal, t.protein_g
  from public.targets t
  where t.user_id = totals.user_id and t.effective_from <= totals.eaten_on
  order by t.effective_from desc
  limit 1
) as target on true;

-- ---------------------------------------------------------------------------
-- Realtime: changes made on one device show up on the others.
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table
  public.profiles,
  public.targets,
  public.meals,
  public.plan_slots,
  public.meal_logs,
  public.weigh_ins;
