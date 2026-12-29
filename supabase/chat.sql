-- Comentarios por tarea y chat por lista. Ejecutar una vez en Supabase (SQL Editor).
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.lists(id) on delete cascade,
  task_id uuid,
  author text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists messages_idx on public.messages(list_id, task_id, created_at);
alter table public.messages enable row level security;
drop policy if exists msg_sel on public.messages; create policy msg_sel on public.messages for select
  using (public.is_member(list_id));
drop policy if exists msg_ins on public.messages; create policy msg_ins on public.messages for insert
  with check (public.is_member(list_id) and lower(author) = lower(auth.jwt() ->> 'email'));
drop policy if exists msg_del on public.messages; create policy msg_del on public.messages for delete
  using (lower(author) = lower(auth.jwt() ->> 'email'));
alter publication supabase_realtime add table public.messages;
