-- Protege dirección, urgencia, prioridad, grupo y fase de las listas frente a apps ANTIGUAS.
-- Las versiones nuevas de la app marcan sus datos con "v" (>=2) y pueden borrar esos campos con libertad.
-- Una app antigua no manda "v" ni conoce esos campos: si llegan sin ellos, se conservan los de la nube.
create or replace function public.keep_list_fields() returns trigger language plpgsql as $$
declare k text;
begin
  if new.data ? 'v' then return new; end if;
  foreach k in array array['dir','urg','prio','gp','phase'] loop
    if old.data ? k and not (new.data ? k) then
      new.data := new.data || jsonb_build_object(k, old.data -> k);
    end if;
  end loop;
  return new;
end $$;
create or replace trigger keep_list_fields before update on public.lists
  for each row execute function public.keep_list_fields();
