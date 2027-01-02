-- Mis Tareas · endurecimiento (revisión de seguridad 2-1-2027). Pégalo en Supabase → SQL Editor → Run.
-- NO ejecutado todavía. Antes de ejecutarlo, comprueba que tu cuenta y la de cada persona con la que compartes listas ya existen.

-- 1) Las notificaciones solo se pueden enviar a personas con las que se comparte alguna lista (o a uno mismo).
--    Antes, cualquier usuario registrado podía insertar un aviso para cualquier correo.
create or replace function public.comparte_lista(p_otro text) returns boolean
language sql security definer stable set search_path = public as $$
  with yo as (select lower(auth.jwt() ->> 'email') e),
  mis as (
    select id as list_id from public.lists, yo where lower(owner_email) = yo.e
    union select list_id from public.list_members, yo where lower(email) = yo.e)
  select lower(p_otro) = (select e from yo)
      or exists (select 1 from mis m join public.lists l on l.id = m.list_id where lower(l.owner_email) = lower(p_otro))
      or exists (select 1 from mis m join public.list_members x on x.list_id = m.list_id where lower(x.email) = lower(p_otro));
$$;
grant execute on function public.comparte_lista(text) to authenticated;

drop policy if exists nt_ins on public.notifications;
create policy nt_ins on public.notifications for insert
  with check (lower(from_email) = lower(auth.jwt() ->> 'email') and public.comparte_lista(to_email));

-- ATENCIÓN: al compartir una lista, la app avisa a la persona invitada. Si el aviso se insertara ANTES de añadirla
-- como miembro, este cambio lo bloquearía. Prueba a compartir una lista de prueba con otra cuenta tras ejecutarlo;
-- si no llega el aviso, vuelve a la política anterior:
--   create policy nt_ins on public.notifications for insert with check (lower(from_email) = lower(auth.jwt() ->> 'email'));

-- 2) Solo la persona que creó el mensaje puede borrarlo: ya está así (chat.sql). Sin cambios.
-- 3) Las funciones con clave (copia_seguridad, resumen_semanal, push_pendientes…) siguen accesibles con la clave compartida.
--    Rota la clave (ver README/cerebro): cambiarla en estos 6 .sql y ejecutarlos, en el secreto CLAVE de GitHub y en CFG.CLAVE de Apps Script.
