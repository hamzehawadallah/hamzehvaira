
create table public.ai_prompts (
  key text primary key,
  template text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
alter table public.ai_prompts enable row level security;
create policy "super_admin_read_ai_prompts" on public.ai_prompts
  for select to authenticated using (public.has_role(auth.uid(), 'super_admin'));
create policy "super_admin_write_ai_prompts" on public.ai_prompts
  for all to authenticated
  using (public.has_role(auth.uid(), 'super_admin'))
  with check (public.has_role(auth.uid(), 'super_admin'));
