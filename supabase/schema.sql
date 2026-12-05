-- RévisIA — schéma initial Supabase
-- À exécuter dans Supabase > SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  content jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  mode text not null check (mode in ('quiz', 'test')),
  score numeric(6,2) not null check (score >= 0),
  total integer not null check (total > 0),
  created_at timestamptz not null default now()
);

create index if not exists courses_user_created_idx on public.courses(user_id, created_at desc);
create index if not exists attempts_user_created_idx on public.attempts(user_id, created_at desc);
create index if not exists attempts_course_idx on public.attempts(course_id);

alter table public.courses enable row level security;
alter table public.attempts enable row level security;

drop policy if exists "own courses" on public.courses;
create policy "own courses" on public.courses
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "own attempts" on public.attempts;
create policy "own attempts" on public.attempts
  for all to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.courses
      where courses.id = attempts.course_id
        and courses.user_id = (select auth.uid())
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.courses
      where courses.id = attempts.course_id
        and courses.user_id = (select auth.uid())
    )
  );

grant select, insert, update, delete on public.courses to authenticated;
grant select, insert, update, delete on public.attempts to authenticated;

-- RévisIA 2.0 : profils, offres et fondations des modules avancés.
-- Le plan est modifié uniquement côté serveur après validation d'un paiement.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  plan text not null default 'free' check (plan in ('free', 'premium', 'school')),
  subscription_status text not null default 'active' check (subscription_status in ('active', 'inactive', 'past_due', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_revisia_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, plan, subscription_status)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), 'free', 'active')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_revisia_user_created on auth.users;
create trigger on_revisia_user_created after insert on auth.users
for each row execute procedure public.handle_new_revisia_user();

-- Crée également les profils des comptes qui existaient avant cette migration.
insert into public.profiles (id, display_name, plan, subscription_status)
select id, coalesce(raw_user_meta_data->>'name', split_part(email, '@', 1)), 'free', 'active'
from auth.users on conflict (id) do nothing;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null check (plan in ('premium', 'school')),
  status text not null check (status in ('pending', 'active', 'past_due', 'cancelled', 'expired')),
  provider text,
  provider_reference text,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.study_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id uuid references public.courses(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  body text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  due_at timestamptz,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.study_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  description text default '',
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  created_at timestamptz not null default now()
);

create table if not exists public.study_group_members (
  group_id uuid not null references public.study_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'moderator', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.study_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  subject text,
  starts_at timestamptz not null,
  duration_minutes integer not null default 30 check (duration_minutes between 5 and 600),
  created_at timestamptz not null default now()
);

create index if not exists profiles_plan_idx on public.profiles(plan, subscription_status);
create index if not exists subscriptions_user_created_idx on public.subscriptions(user_id, created_at desc);
create index if not exists study_notes_user_updated_idx on public.study_notes(user_id, updated_at desc);
create index if not exists study_tasks_user_due_idx on public.study_tasks(user_id, due_at);
create index if not exists study_schedules_user_start_idx on public.study_schedules(user_id, starts_at);

alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.study_notes enable row level security;
alter table public.study_tasks enable row level security;
alter table public.study_groups enable row level security;
alter table public.study_group_members enable row level security;
alter table public.study_schedules enable row level security;

drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
-- Aucune politique UPDATE/INSERT client sur profiles : le plan ne doit pas être auto-attribué.

drop policy if exists "own notes" on public.study_notes;
create policy "own notes" on public.study_notes for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own tasks" on public.study_tasks;
create policy "own tasks" on public.study_tasks for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own schedules" on public.study_schedules;
create policy "own schedules" on public.study_schedules for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "group owner manages" on public.study_groups;
create policy "group owner manages" on public.study_groups for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "group member reads membership" on public.study_group_members;
create policy "group member reads membership" on public.study_group_members for select to authenticated using (user_id = (select auth.uid()));
-- Les écritures de memberships doivent passer par une route serveur contrôlée.

 grant select on public.profiles to authenticated;
 grant select, insert, update, delete on public.study_notes to authenticated;
 grant select, insert, update, delete on public.study_tasks to authenticated;
 grant select, insert, update, delete on public.study_schedules to authenticated;
 grant select, insert, update, delete on public.study_groups to authenticated;
 grant select on public.study_group_members to authenticated;
 grant select on public.subscriptions to authenticated;

-- RévisIA 2.0 — modules apprenant, communauté et établissement.
create table if not exists public.study_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.study_groups(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
create table if not exists public.shared_resources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  description text default '',
  resource_type text not null check (resource_type in ('course','flashcards','note','link')),
  resource_url text,
  visibility text not null default 'private' check (visibility in ('private','unlisted','public')),
  created_at timestamptz not null default now()
);
create table if not exists public.study_classes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 140),
  join_code text unique not null default upper(substr(encode(gen_random_bytes(8),'hex'),1,8)),
  created_at timestamptz not null default now()
);
create table if not exists public.class_members (
  class_id uuid not null references public.study_classes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'student' check (role in ('teacher','student')),
  joined_at timestamptz not null default now(),
  primary key(class_id,user_id)
);
create table if not exists public.class_assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.study_classes(id) on delete cascade,
  teacher_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  instructions text default '',
  due_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.class_assignments(id) on delete cascade,
  student_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  answer text not null default '',
  score numeric(6,2),
  feedback text,
  submitted_at timestamptz not null default now(),
  unique(assignment_id,student_id)
);
create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  feature text not null,
  model text,
  input_chars integer not null default 0,
  output_chars integer not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open','in_progress','closed')),
  created_at timestamptz not null default now()
);
create index if not exists study_messages_group_created_idx on public.study_messages(group_id,created_at);
create index if not exists ai_usage_user_created_idx on public.ai_usage(user_id,created_at desc);
create index if not exists assignments_class_due_idx on public.class_assignments(class_id,due_at);

alter table public.study_messages enable row level security;
alter table public.shared_resources enable row level security;
alter table public.study_classes enable row level security;
alter table public.class_members enable row level security;
alter table public.class_assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.ai_usage enable row level security;
alter table public.support_tickets enable row level security;

drop policy if exists "group members read messages" on public.study_messages;
create policy "group members read messages" on public.study_messages for select to authenticated using (exists(select 1 from public.study_group_members m where m.group_id=study_messages.group_id and m.user_id=auth.uid()));
drop policy if exists "group members send messages" on public.study_messages;
create policy "group members send messages" on public.study_messages for insert to authenticated with check (user_id=auth.uid() and exists(select 1 from public.study_group_members m where m.group_id=study_messages.group_id and m.user_id=auth.uid()));
drop policy if exists "resources visibility" on public.shared_resources;
create policy "resources visibility" on public.shared_resources for select to authenticated using (owner_id=auth.uid() or visibility='public');
drop policy if exists "own resources manage" on public.shared_resources;
create policy "own resources manage" on public.shared_resources for all to authenticated using (owner_id=auth.uid()) with check (owner_id=auth.uid());
drop policy if exists "class owners manage" on public.study_classes;
create policy "class owners manage" on public.study_classes for all to authenticated using (owner_id=auth.uid()) with check (owner_id=auth.uid());
drop policy if exists "class members read own" on public.class_members;
create policy "class members read own" on public.class_members for select to authenticated using (user_id=auth.uid() or exists(select 1 from public.study_classes c where c.id=class_members.class_id and c.owner_id=auth.uid()));
drop policy if exists "class teachers manage assignments" on public.class_assignments;
create policy "class teachers manage assignments" on public.class_assignments for all to authenticated using (teacher_id=auth.uid() and exists(select 1 from public.study_classes c where c.id=class_assignments.class_id and c.owner_id=auth.uid())) with check (teacher_id=auth.uid() and exists(select 1 from public.study_classes c where c.id=class_assignments.class_id and c.owner_id=auth.uid()));
drop policy if exists "student own submissions" on public.assignment_submissions;
create policy "student own submissions" on public.assignment_submissions for all to authenticated using (student_id=auth.uid()) with check (student_id=auth.uid());
drop policy if exists "own ai usage read" on public.ai_usage;
create policy "own ai usage read" on public.ai_usage for select to authenticated using (user_id=auth.uid());
drop policy if exists "own support tickets" on public.support_tickets;
create policy "own support tickets" on public.support_tickets for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());

grant select,insert,update,delete on public.study_messages to authenticated;
grant select,insert,update,delete on public.shared_resources to authenticated;
grant select,insert,update,delete on public.study_classes to authenticated;
grant select on public.class_members to authenticated;
grant select,insert,update,delete on public.class_assignments to authenticated;
grant select,insert,update,delete on public.assignment_submissions to authenticated;
grant select on public.ai_usage to authenticated;
grant select,insert,update,delete on public.support_tickets to authenticated;

-- RévisIA 2.0.2 — profil enrichi et préférences utilisateur.
alter table public.profiles
  add column if not exists phone text,
  add column if not exists bio text not null default '',
  add column if not exists institution text not null default '',
  add column if not exists education_level text not null default 'university',
  add column if not exists language text not null default 'fr',
  add column if not exists theme text not null default 'system',
  add column if not exists email_notifications boolean not null default true,
  add column if not exists study_reminders boolean not null default true,
  add column if not exists product_updates boolean not null default false,
  add column if not exists profile_visibility text not null default 'private',
  add column if not exists show_progress boolean not null default false,
  add column if not exists weekly_goal_minutes integer not null default 300,
  add column if not exists daily_reminder_time time not null default '18:00',
  add column if not exists compact_mode boolean not null default false,
  add column if not exists reduce_motion boolean not null default false,
  add column if not exists sound_effects boolean not null default false;

alter table public.profiles drop constraint if exists profiles_language_check;
alter table public.profiles add constraint profiles_language_check check (language in ('fr','en'));
alter table public.profiles drop constraint if exists profiles_theme_check;
alter table public.profiles add constraint profiles_theme_check check (theme in ('system','light','dark'));
alter table public.profiles drop constraint if exists profiles_visibility_check;
alter table public.profiles add constraint profiles_visibility_check check (profile_visibility in ('private','members','public'));
alter table public.profiles drop constraint if exists profiles_weekly_goal_check;
alter table public.profiles add constraint profiles_weekly_goal_check check (weekly_goal_minutes between 60 and 3000);

drop policy if exists "update own profile preferences" on public.profiles;
create policy "update own profile preferences" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Important : aucune permission UPDATE sur plan / subscription_status.
grant update (display_name, phone, bio, institution, education_level, language, theme,
  email_notifications, study_reminders, product_updates, profile_visibility, show_progress,
  weekly_goal_minutes, daily_reminder_time, compact_mode, reduce_motion, sound_effects, updated_at)
on public.profiles to authenticated;

-- RévisIA 2.0.3 : monétisation AlphaPay, droits à l'unité et exports.
alter table public.profiles add column if not exists subscription_ends_at timestamptz;

create table if not exists public.payment_orders (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('subscription','feature','export')),
  plan text check (plan in ('premium','school')),
  feature_id integer check (feature_id between 1 and 70),
  course_id uuid references public.courses(id) on delete cascade,
  amount integer not null check (amount > 0),
  currency text not null default 'XOF' check (currency = 'XOF'),
  provider text not null default 'alphapay',
  provider_reference text,
  provider_transaction_id text,
  checkout_url text,
  status text not null default 'pending' check (status in ('pending','paid','failed','cancelled')),
  metadata jsonb not null default '{}'::jsonb,
  provider_payload jsonb,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists payment_orders_user_created_idx on public.payment_orders(user_id, created_at desc);
create index if not exists payment_orders_provider_reference_idx on public.payment_orders(provider_reference);
alter table public.payment_orders enable row level security;
drop policy if exists "read own payment orders" on public.payment_orders;
create policy "read own payment orders" on public.payment_orders for select to authenticated using (user_id = (select auth.uid()));
grant select on public.payment_orders to authenticated;

create table if not exists public.feature_entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  feature_id integer not null check (feature_id between 1 and 70),
  payment_order_id uuid references public.payment_orders(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(user_id, feature_id)
);
create index if not exists feature_entitlements_user_idx on public.feature_entitlements(user_id, active);
alter table public.feature_entitlements enable row level security;
drop policy if exists "read own feature entitlements" on public.feature_entitlements;
create policy "read own feature entitlements" on public.feature_entitlements for select to authenticated using (user_id = (select auth.uid()));
grant select on public.feature_entitlements to authenticated;

create unique index if not exists subscriptions_provider_reference_unique on public.subscriptions(provider, provider_reference);
