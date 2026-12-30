-- Avisos de plazo de expedientes (push 7 y 2 días antes, el día y vencido) y lectura de copias diarias desde la app.
-- Sustituye PON_AQUI_LA_CLAVE por la misma clave de los otros scripts.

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
    ),
    'plazos', (
      select coalesce(jsonb_agg(jsonb_build_object('k', 'p:' || t.id || ':' || (t.data->'exp'->>'plazo') || ':' || b.bucket, 'email', l.owner_email,
        'text', b.txt || ': ' || left(coalesce(t.data->>'title', ''), 90))), '[]'::jsonb)
      from tasks t
      join lists l on l.id = t.list_id
      cross join lateral (select case when t.data->'exp'->>'plazo' ~ '^\d{4}-\d\d-\d\d$' then (t.data->'exp'->>'plazo')::date - ahora::date end as d) x
      cross join lateral (select case when x.d <= 0 then 'v' when x.d <= 2 then '2' else '7' end as bucket,
        case when x.d < 0 then 'Plazo VENCIDO' when x.d = 0 then 'Plazo HOY' else 'Plazo en ' || x.d || ' días' end as txt) b
      where x.d between -1 and 7 and extract(hour from ahora) >= 8
        and not coalesce((t.data->>'done')::boolean, false)
        and not exists (select 1 from push_sent p where p.k = 'p:' || t.id || ':' || (t.data->'exp'->>'plazo') || ':' || b.bucket)
    )
  );
end $$;
grant execute on function public.push_pendientes(text) to anon;

-- Copias diarias: solo se leen las tareas de listas de las que se es miembro.
create or replace function public.backup_dias() returns setof date
language sql security definer set search_path = public as $$ select dia from backups order by dia desc $$;
create or replace function public.backup_tareas(p_dia date, p_list uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_member(p_list) then raise exception 'sin acceso'; end if;
  return (select coalesce(jsonb_agg(e), '[]'::jsonb) from backups b, jsonb_array_elements(b.data->'tasks') e where b.dia = p_dia and e->>'list_id' = p_list::text);
end $$;
grant execute on function public.backup_dias() to authenticated;
grant execute on function public.backup_tareas(date, uuid) to authenticated;

-- Historial: guardar quién hizo cada cambio (correo).
alter table public.task_log add column if not exists by_email text default (auth.jwt() ->> 'email');

-- Resumen diario por correo: plazos de expedientes que vencen en 7 días o ya vencidos.
create or replace function public.resumen_plazos(p_clave text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if p_clave is distinct from 'PON_AQUI_LA_CLAVE' then raise exception 'no autorizado'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('t', x.titulo, 'l', x.list_id, 'p', x.p, 'e', x.est) order by x.p), '[]'::jsonb)
    from (select t.data->>'title' titulo, t.list_id, t.data->'exp'->>'plazo' p, t.data->'exp'->>'estado' est,
            case when t.data->'exp'->>'plazo' ~ '^\d{4}-\d\d-\d\d$' then (t.data->'exp'->>'plazo')::date - (now() at time zone 'Atlantic/Canary')::date end d
          from tasks t where not coalesce((t.data->>'done')::boolean, false)) x
    where x.d is not null and x.d <= 7);
end $$;
grant execute on function public.resumen_plazos(text) to anon;
