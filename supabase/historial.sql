-- Historial de cambios de tareas (con deshacer), copia diaria y aviso semanal de listas estancadas.
-- Sustituye PON_AQUI_LA_CLAVE por la misma clave de los otros scripts.

-- 1) Historial: cada cambio o borrado de una tarea guarda el estado anterior (45 días).
create table if not exists public.task_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  task_id uuid not null,
  list_id uuid,
  op text not null,
  by_user uuid default auth.uid(),
  old_data jsonb,
  new_data jsonb
);
create index if not exists task_log_list_at on public.task_log (list_id, at desc);
alter table public.task_log enable row level security;
drop policy if exists tl_sel on public.task_log;
create policy tl_sel on public.task_log for select using (list_id is not null and public.is_member(list_id));

create or replace function public.log_task() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if TG_OP = 'UPDATE' and old.data is not distinct from new.data and old.list_id is not distinct from new.list_id then return new; end if;
  insert into task_log(task_id, list_id, op, old_data, new_data)
  values (old.id, old.list_id, TG_OP, old.data, case when TG_OP = 'UPDATE' then new.data end);
  return coalesce(new, old);
end $$;
drop trigger if exists log_task on public.tasks;
create trigger log_task after update or delete on public.tasks for each row execute function public.log_task();

-- 2) Copia diaria de todo (14 días). Solo se puede leer desde el panel de Supabase.
create table if not exists public.backups (dia date primary key, data jsonb not null, at timestamptz not null default now());
alter table public.backups enable row level security;
create or replace function public.snapshot_diario() returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into backups(dia, data)
  values (current_date, jsonb_build_object(
    'lists', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'owner_email', owner_email, 'data', data)), '[]'::jsonb) from lists),
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'list_id', list_id, 'data', data)), '[]'::jsonb) from tasks)))
  on conflict (dia) do update set data = excluded.data, at = now();
  delete from backups where dia < current_date - 14;
  delete from task_log where at < now() - interval '45 days';
end $$;
select public.snapshot_diario();
do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule('snapshot_diario') from cron.job where jobname = 'snapshot_diario';
  perform cron.schedule('snapshot_diario', '0 3 * * *', 'select public.snapshot_diario()');
exception when others then raise notice 'pg_cron no disponible: %', sqlerrm; end $$;

-- 3) Aviso semanal (lunes) de listas de suples sin avance: se añade a push_pendientes como 'stale'.
create or replace function public.push_pendientes(p_clave text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ahora timestamp := now() at time zone 'Atlantic/Canary';
begin
  if p_clave is distinct from 'PON_AQUI_LA_CLAVE' then raise exception 'no autorizado'; end if;
  return jsonb_build_object(
    'subs', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', endpoint, 'user_id', user_id, 'email', email, 'sub', sub)), '[]'::jsonb) from push_subs),
    'reminders', (
      select coalesce(jsonb_agg(jsonb_build_object('k', 'r:' || e.key || ':' || (e.value->>'reminder'), 'user_id', u.user_id, 'title', t.data->>'title', 'task', e.key)), '[]'::jsonb)
      from user_state u
      cross join lateral jsonb_each(coalesce(u.data->'prefs', '{}'::jsonb)) e
      join tasks t on t.id::text = e.key
      where coalesce(e.value->>'reminder', '') ~ '^\d{4}-\d\d-\d\dT\d\d:\d\d'
        and (e.value->>'reminder')::timestamp <= ahora
        and (e.value->>'reminder')::timestamp > ahora - interval '2 days'
        and coalesce((t.data->>'done')::boolean, false) = false
        and not exists (select 1 from push_sent s where s.k = 'r:' || e.key || ':' || (e.value->>'reminder'))
    ),
    'notifs', (
      select coalesce(jsonb_agg(jsonb_build_object('k', 'n:' || n.id, 'email', n.to_email, 'text', n.text, 'task', n.task_id)), '[]'::jsonb)
      from notifications n
      where n.created_at > now() - interval '2 days' and not n.read
        and not exists (select 1 from push_sent s where s.k = 'n:' || n.id)
    ),
    'stale', (
      select coalesce(jsonb_agg(jsonb_build_object('k', 's:' || x.owner_email || ':' || to_char(ahora, 'IYYY-IW'), 'email', x.owner_email,
        'text', x.n || ' listas de suples sin avance en 21+ días: ' || x.nombres)), '[]'::jsonb)
      from (
        select l.owner_email, count(*) n, string_agg(left(l.data->>'name', 28), ', ' order by s.ult) nombres
        from lists l
        join (select t.list_id, max(t.updated_at) ult, bool_or(not coalesce((t.data->>'done')::boolean, false)) pend,
                     bool_or((t.data->>'title') ~ '^\s*[A-K]\s*\.\s*\d') suple
              from tasks t group by t.list_id) s on s.list_id = l.id
        where s.suple and s.pend and s.ult < now() - interval '21 days'
        group by l.owner_email
      ) x
      where extract(isodow from ahora) = 1 and extract(hour from ahora) >= 8
        and not exists (select 1 from push_sent p where p.k = 's:' || x.owner_email || ':' || to_char(ahora, 'IYYY-IW'))
    )
  );
end $$;
grant execute on function public.push_pendientes(text) to anon;
