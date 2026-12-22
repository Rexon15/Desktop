create extension if not exists pgcrypto;
create schema if not exists extensions;
create extension if not exists vector with schema extensions;

create type public.app_role as enum ('student', 'guardian', 'tutor', 'admin');
create type public.booking_status as enum ('requested', 'confirmed', 'cancelled', 'completed', 'no_show');
create type public.consent_status as enum ('pending', 'approved', 'revoked');
create type public.session_status as enum ('scheduled', 'live', 'ended', 'cancelled');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'student',
  display_name text,
  country text,
  timezone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.guardian_relationships (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  status public.consent_status not null default 'pending',
  consent_version text,
  consent_recorded_at timestamptz,
  verified_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (guardian_id, student_id),
  check (guardian_id <> student_id)
);

create table public.tutor_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  bio text,
  subjects text[] not null default '{}',
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'expired', 'rejected')),
  verification_provider text,
  verified_at timestamptz,
  verification_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.availability_slots (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.profiles(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null,
  recurrence_rule text,
  status text not null default 'available' check (status in ('available', 'held', 'booked', 'cancelled')),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles(id) on delete set null,
  guardian_id uuid references public.profiles(id) on delete set null,
  student_id uuid references public.profiles(id) on delete set null,
  tutor_id uuid references public.profiles(id) on delete set null,
  contact_name text not null,
  contact_email text not null,
  contact_phone text not null,
  contact_consent boolean not null default false,
  consent_recorded_at timestamptz,
  student_name text,
  country text not null,
  timezone text not null,
  subject text not null,
  level text not null,
  exam_board text,
  referral_code text,
  requested_at timestamptz not null default now(),
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  status public.booking_status not null default 'requested',
  idempotency_key text not null unique,
  created_at timestamptz not null default now(),
  check (contact_consent),
  check (length(contact_email) <= 254),
  check (scheduled_end is null or scheduled_start is null or scheduled_end > scheduled_start)
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete restrict,
  livekit_room text not null unique,
  status public.session_status not null default 'scheduled',
  scheduled_start timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  recording_status text not null default 'disabled'
    check (recording_status in ('disabled', 'awaiting_consent', 'consented', 'recording', 'available', 'deleted')),
  created_at timestamptz not null default now(),
  check (ended_at is null or started_at is null or ended_at >= started_at)
);

create table public.session_participants (
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  participant_role public.app_role not null,
  joined_at timestamptz,
  left_at timestamptz,
  primary key (session_id, user_id)
);

create table public.session_recording_consents (
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  guardian_id uuid references public.profiles(id) on delete set null,
  consented_at timestamptz,
  revoked_at timestamptz,
  primary key (session_id, user_id)
);

create table public.lesson_notes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete restrict,
  body text not null default '',
  visibility text not null default 'private' check (visibility in ('private', 'shared')),
  updated_at timestamptz not null default now()
);

create table public.credit_packages (
  id text primary key,
  name text not null,
  lesson_credits integer not null check (lesson_credits > 0),
  amount_minor integer not null check (amount_minor > 0),
  currency text not null,
  stripe_price_id text unique,
  active boolean not null default false
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete restrict,
  package_id text not null references public.credit_packages(id) on delete restrict,
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  amount_minor integer not null,
  currency text not null,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'refunded', 'disputed', 'failed')),
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.stripe_webhook_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);

create table public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete restrict,
  amount integer not null check (amount <> 0),
  reason text not null,
  booking_id uuid references public.bookings(id) on delete set null,
  payment_id uuid references public.payments(id) on delete set null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid not null references public.profiles(id) on delete restrict,
  student_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  title text not null,
  instructions text not null default '',
  due_at timestamptz,
  rubric jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  submission_path text,
  answers jsonb not null default '{}'::jsonb,
  score numeric,
  feedback text,
  submitted_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);

create table public.moderation_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  session_id uuid references public.sessions(id) on delete set null,
  message_reference text,
  category text not null,
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);

create table public.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.lumina_documents (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  curriculum text,
  source_title text not null,
  source_url text,
  content text not null,
  embedding extensions.vector(1536) not null,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.api_rate_limits (
  key_digest text not null,
  window_start timestamptz not null,
  request_count integer not null default 0,
  primary key (key_digest, window_start)
);

create index bookings_requester_idx on public.bookings (created_by, created_at desc);
create index bookings_student_idx on public.bookings (student_id, scheduled_start desc);
create index sessions_schedule_idx on public.sessions (scheduled_start);
create index session_participants_user_idx on public.session_participants (user_id, session_id);
create index availability_tutor_time_idx on public.availability_slots (tutor_id, starts_at, ends_at);
create index assignments_student_due_idx on public.assignments (student_id, due_at);
create index lumina_documents_embedding_idx on public.lumina_documents
  using ivfflat (embedding extensions.vector_cosine_ops) with (lists = 100);

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create or replace function public.prevent_client_role_changes()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.role is distinct from new.role and auth.uid() is not null then
    raise exception 'Profile roles can only be changed by trusted server operations';
  end if;
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_role_guard
  before update on public.profiles
  for each row execute function public.prevent_client_role_changes();

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

create or replace function public.is_approved_guardian_of(target_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.guardian_relationships
    where guardian_id = (select auth.uid())
      and student_id = target_student
      and status = 'approved'
  );
$$;

create or replace function public.is_session_participant(target_session uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.session_participants
    where session_id = target_session and user_id = (select auth.uid())
  );
$$;

create or replace function public.consume_public_rate_limit(
  requested_digest text,
  window_seconds integer,
  max_requests integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_window timestamptz;
  current_count integer;
begin
  if window_seconds < 1 or max_requests < 1 or length(requested_digest) < 32 then
    raise exception 'Invalid rate limit parameters';
  end if;
  current_window := to_timestamp(
    floor(extract(epoch from now()) / window_seconds) * window_seconds
  );
  insert into public.api_rate_limits (key_digest, window_start, request_count)
  values (requested_digest, current_window, 1)
  on conflict (key_digest, window_start)
  do update set request_count = public.api_rate_limits.request_count + 1
  returning request_count into current_count;
  return current_count <= max_requests;
end;
$$;

create or replace function public.apply_stripe_checkout(
  stripe_event_id text,
  payment_row_id uuid,
  checkout_session_id text,
  payment_intent_id text,
  paid_minor integer,
  paid_currency text,
  checkout_student_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  payment_row public.payments%rowtype;
  package_credits integer;
  claimed_event text;
begin
  select p, c.lesson_credits
    into payment_row, package_credits
    from public.payments p
    join public.credit_packages c on c.id = p.package_id
    where p.id = payment_row_id
    for update of p;
  if not found
    or payment_row.stripe_checkout_session_id is distinct from checkout_session_id
    or payment_row.stripe_payment_intent_id is not null
      and payment_row.stripe_payment_intent_id is distinct from payment_intent_id
    or payment_intent_id is null
    or payment_row.amount_minor <> paid_minor
    or lower(payment_row.currency) <> lower(paid_currency)
    or payment_row.student_id <> checkout_student_id then
    raise exception 'Payment session does not match';
  end if;

  insert into public.stripe_webhook_events (event_id, event_type)
  values (stripe_event_id, 'checkout.session.completed')
  on conflict do nothing
  returning event_id into claimed_event;
  if claimed_event is null then return false; end if;

  if payment_row.status <> 'paid' then
    update public.payments
      set status = 'paid', stripe_payment_intent_id = payment_intent_id
      where id = payment_row.id;
    insert into public.credit_ledger (
      student_id, amount, reason, payment_id, idempotency_key
    ) values (
      payment_row.student_id, package_credits, 'package_purchase',
      payment_row.id, 'stripe:' || stripe_event_id
    );
  end if;
  return true;
end;
$$;

create or replace function public.apply_stripe_adjustment(
  stripe_event_id text,
  stripe_event_type text,
  payment_intent_id text,
  adjustment_minor integer
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  payment_row public.payments%rowtype;
  package_credits integer;
  claimed_event text;
  credits_to_revoke integer;
  credits_already_reversed integer;
  credits_target integer;
begin
  if stripe_event_type not in ('charge.refunded', 'charge.dispute.created') then
    raise exception 'Unsupported Stripe adjustment event';
  end if;

  select p, c.lesson_credits
    into payment_row, package_credits
    from public.payments p
    join public.credit_packages c on c.id = p.package_id
    where p.stripe_payment_intent_id = payment_intent_id
    order by p.created_at desc
    limit 1
    for update of p;
  if not found then raise exception 'Payment was not found'; end if;

  insert into public.stripe_webhook_events (event_id, event_type)
  values (stripe_event_id, stripe_event_type)
  on conflict do nothing
  returning event_id into claimed_event;
  if claimed_event is null then return false; end if;

  if stripe_event_type = 'charge.dispute.created' then
    credits_target := package_credits;
    update public.payments set status = 'disputed' where id = payment_row.id;
  else
    if adjustment_minor < 1 or adjustment_minor > payment_row.amount_minor then
      raise exception 'Invalid refund amount';
    end if;
    credits_target := least(
      package_credits,
      greatest(1, ceil(package_credits::numeric * adjustment_minor / payment_row.amount_minor)::integer)
    );
    if adjustment_minor >= payment_row.amount_minor then
      update public.payments
        set status = case when status = 'disputed' then status else 'refunded' end
        where id = payment_row.id;
    end if;
  end if;

  select coalesce(sum(-amount), 0)::integer into credits_already_reversed
    from public.credit_ledger
    where payment_id = payment_row.id
      and amount < 0
      and reason in ('charge.refunded', 'charge.dispute.created');
  credits_to_revoke := greatest(0, credits_target - credits_already_reversed);

  if credits_to_revoke > 0 then
    insert into public.credit_ledger (
      student_id, amount, reason, payment_id, idempotency_key
    ) values (
      payment_row.student_id,
      -credits_to_revoke,
      stripe_event_type,
      payment_row.id,
      'stripe:' || stripe_event_id
    );
  end if;
  return true;
end;
$$;

create or replace function public.match_lumina_documents(
  query_embedding extensions.vector(1536),
  match_count integer default 5,
  subject_filter text default null,
  curriculum_filter text default null
)
returns table (source_title text, source_url text, content text, similarity real)
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  select d.source_title, d.source_url, d.content, (1 - (d.embedding <=> query_embedding))::real
  from public.lumina_documents d
  where d.published
    and (subject_filter is null or d.subject = subject_filter)
    and (curriculum_filter is null or d.curriculum is null or d.curriculum = curriculum_filter)
  order by d.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 8);
$$;

revoke all on function public.consume_public_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_public_rate_limit(text, integer, integer) to service_role;
revoke all on function public.apply_stripe_checkout(text, uuid, text, text, integer, text, uuid) from public, anon, authenticated;
grant execute on function public.apply_stripe_checkout(text, uuid, text, text, integer, text, uuid) to service_role;
revoke all on function public.apply_stripe_adjustment(text, text, text, integer) from public, anon, authenticated;
grant execute on function public.apply_stripe_adjustment(text, text, text, integer) to service_role;
revoke all on function public.match_lumina_documents(extensions.vector, integer, text, text) from public, anon, authenticated;
grant execute on function public.match_lumina_documents(extensions.vector, integer, text, text) to service_role;

alter table public.profiles enable row level security;
alter table public.guardian_relationships enable row level security;
alter table public.tutor_profiles enable row level security;
alter table public.availability_slots enable row level security;
alter table public.bookings enable row level security;
alter table public.sessions enable row level security;
alter table public.session_participants enable row level security;
alter table public.session_recording_consents enable row level security;
alter table public.lesson_notes enable row level security;
alter table public.credit_packages enable row level security;
alter table public.payments enable row level security;
alter table public.stripe_webhook_events enable row level security;
alter table public.credit_ledger enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.moderation_reports enable row level security;
alter table public.audit_events enable row level security;
alter table public.lumina_documents enable row level security;
alter table public.api_rate_limits enable row level security;

create policy "Profiles are visible to their owner or admins"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_app_admin());
create policy "Users may update their own non-role profile fields"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Guardian links are visible to linked parties"
  on public.guardian_relationships for select to authenticated
  using (guardian_id = (select auth.uid()) or student_id = (select auth.uid()) or public.is_app_admin());

create policy "Tutors and admins manage their tutor profile"
  on public.tutor_profiles for select to authenticated
  using (user_id = (select auth.uid()) or public.is_app_admin());

create policy "Tutors manage their availability"
  on public.availability_slots for all to authenticated
  using (tutor_id = (select auth.uid()) or public.is_app_admin())
  with check (tutor_id = (select auth.uid()) or public.is_app_admin());

create policy "Bookings are visible to authorized participants"
  on public.bookings for select to authenticated
  using (
    created_by = (select auth.uid())
    or student_id = (select auth.uid())
    or guardian_id = (select auth.uid())
    or tutor_id = (select auth.uid())
    or public.is_app_admin()
  );

create policy "Session participants can read sessions"
  on public.sessions for select to authenticated
  using (public.is_session_participant(id) or public.is_app_admin());
create policy "Users can read their own session membership"
  on public.session_participants for select to authenticated
  using (user_id = (select auth.uid()) or public.is_app_admin());
create policy "Participants can read recording consent state"
  on public.session_recording_consents for select to authenticated
  using (user_id = (select auth.uid()) or public.is_session_participant(session_id) or public.is_app_admin());
create policy "Participants can read shared notes and authors can read private notes"
  on public.lesson_notes for select to authenticated
  using (
    author_id = (select auth.uid())
    or public.is_app_admin()
    or (visibility = 'shared' and public.is_session_participant(session_id))
  );
create policy "Authors can create notes for their sessions"
  on public.lesson_notes for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_session_participant(session_id));
create policy "Authors can update their notes"
  on public.lesson_notes for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

create policy "Active credit packages are public"
  on public.credit_packages for select to anon, authenticated
  using (active);
create policy "Users can view their payment records"
  on public.payments for select to authenticated
  using (user_id = (select auth.uid()) or public.is_app_admin());
create policy "Students and approved guardians can view credit history"
  on public.credit_ledger for select to authenticated
  using (student_id = (select auth.uid()) or public.is_approved_guardian_of(student_id) or public.is_app_admin());

create policy "Students and tutors can view assigned work"
  on public.assignments for select to authenticated
  using (student_id = (select auth.uid()) or tutor_id = (select auth.uid()) or public.is_app_admin());
create policy "Students can view their submissions"
  on public.assignment_submissions for select to authenticated
  using (student_id = (select auth.uid()) or public.is_app_admin());
create policy "Students can submit their own work"
  on public.assignment_submissions for insert to authenticated
  with check (student_id = (select auth.uid()));

create policy "Users can file moderation reports"
  on public.moderation_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));
create policy "Reporters and admins can read moderation reports"
  on public.moderation_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_app_admin());

create policy "Lumina documents are server-only"
  on public.lumina_documents for all to authenticated
  using (false) with check (false);
create policy "Rate limit records are server-only"
  on public.api_rate_limits for all to authenticated
  using (false) with check (false);
