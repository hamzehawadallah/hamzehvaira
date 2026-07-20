-- Open (shareable) activity link.
--
-- Until now an activity could only be joined via a per-participant invite token.
-- This adds an activity-level token so a single link can be posted anywhere; anyone
-- who opens it and enters their name/email is enrolled as a participant of that
-- activity and their attempt is tagged with activity_id.

alter table public.assessment_activities
  add column if not exists public_token text,
  add column if not exists public_link_enabled boolean not null default true;

-- Backfill existing activities before tightening the column.
update public.assessment_activities
   set public_token = encode(gen_random_bytes(24), 'hex')
 where public_token is null;

alter table public.assessment_activities
  alter column public_token set default encode(gen_random_bytes(24), 'hex'),
  alter column public_token set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'assessment_activities_public_token_key'
  ) then
    alter table public.assessment_activities
      add constraint assessment_activities_public_token_key unique (public_token);
  end if;
end $$;

-- Distinguish people who were invited by email from people who self-joined via the link.
alter table public.activity_participants
  add column if not exists source text not null default 'invited';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'activity_participants_source_check'
  ) then
    alter table public.activity_participants
      add constraint activity_participants_source_check
      check (source in ('invited', 'self'));
  end if;
end $$;
