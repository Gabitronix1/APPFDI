-- ─────────────────────────────────────────────────────────────────────────────
-- Administración del departamento (solo jefes: users.rol = 'admin')
--
-- Cada jefe administra a los usuarios y las áreas de SU departamento. Los
-- permisos se revisan aquí, en la base, y no sólo en la pantalla.
--
-- Requiere 20261231_reuniones.sql. Es idempotente.
-- Correr en: Supabase → SQL Editor del proyecto de la app.
-- ─────────────────────────────────────────────────────────────────────────────
begin;

-- Departamento del jefe que llama; falla si no es un jefe activo
create or replace function public.depto_que_administro()
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_depto text;
begin
  select departamento into v_depto from public.users
   where id = auth.uid() and rol::text = 'admin' and activo is not false;
  if v_depto is null then
    raise exception 'Solo los jefes de departamento pueden hacer esto' using errcode = '42501';
  end if;
  return v_depto;
end $$;

-- ── Personas ─────────────────────────────────────────────────────────────────
-- Lo que hay que traspasar si se desactiva a alguien
create or replace function public.pendientes_de_persona(p_user uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_depto text := public.depto_que_administro();
begin
  if not exists (select 1 from public.users where id = p_user and departamento = v_depto) then
    raise exception 'Esa persona no es de tu departamento' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'tareas', (select count(*) from public.tasks
                where responsable_id = p_user and estado::text in ('pendiente', 'en_progreso', 'con_atraso')),
    'plantillas', (select count(*) from public.task_templates
                    where responsable_id = p_user and activo is not false),
    'otros_deptos', (select count(*) from public.tasks
                      where responsable_id = p_user and estado::text in ('pendiente', 'en_progreso', 'con_atraso')
                        and departamento is distinct from v_depto),
    'entregables', (select count(distinct r.deliverable_id)
                      from public.project_deliverable_responsables r
                      join public.project_deliverables d on d.id = r.deliverable_id
                     where r.user_id = p_user and coalesce(d.pct_real, 0) < 100)
  );
end $$;

create or replace function public.desactivar_persona(p_user uuid, p_reemplazo uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_depto      text := public.depto_que_administro();
  v_tareas     integer;
  v_plantillas integer;
  v_bloqueado  boolean := true;
begin
  if p_user = auth.uid() then
    raise exception 'No puedes desactivarte a ti mismo';
  end if;
  perform 1 from public.users
   where id = p_user and departamento = v_depto and rol::text = 'usuario' for update;
  if not found then
    raise exception 'Solo puedes desactivar a integrantes de tu departamento' using errcode = '42501';
  end if;

  if p_reemplazo is not null and not exists (
    select 1 from public.users
     where id = p_reemplazo and id <> p_user and departamento = v_depto and activo is not false
  ) then
    raise exception 'El reemplazo debe ser una persona activa de tu departamento';
  end if;

  if p_reemplazo is null and (
    exists (select 1 from public.tasks where responsable_id = p_user
             and estado::text in ('pendiente', 'en_progreso', 'con_atraso'))
    or exists (select 1 from public.task_templates where responsable_id = p_user and activo is not false)
  ) then
    raise exception 'Elige quién recibe sus tareas pendientes';
  end if;

  update public.tasks
     set responsable_id = p_reemplazo, reasignado_por = auth.uid(), reasignado_at = now()
   where responsable_id = p_user and estado::text in ('pendiente', 'en_progreso', 'con_atraso');
  get diagnostics v_tareas = row_count;

  update public.task_templates set responsable_id = p_reemplazo
   where responsable_id = p_user and activo is not false;
  get diagnostics v_plantillas = row_count;

  -- Sale de las reuniones que vienen; las pasadas quedan como registro
  delete from public.reunion_participantes rp using public.reuniones r
   where r.id = rp.reunion_id and rp.user_id = p_user and r.fecha >= current_date;

  update public.users set activo = false where id = p_user;

  -- Bloquea el inicio de sesión y cierra las sesiones abiertas
  begin
    update auth.users set banned_until = now() + interval '100 years' where id = p_user;
    delete from auth.sessions where user_id = p_user;
  exception when insufficient_privilege or undefined_table or undefined_column then
    v_bloqueado := false;
  end;

  return jsonb_build_object('tareas', v_tareas, 'plantillas', v_plantillas, 'acceso_bloqueado', v_bloqueado);
end $$;

create or replace function public.reactivar_persona(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_depto text := public.depto_que_administro();
begin
  update public.users set activo = true
   where id = p_user and departamento = v_depto and rol::text = 'usuario';
  if not found then
    raise exception 'Solo puedes reactivar a integrantes de tu departamento' using errcode = '42501';
  end if;
  begin
    update auth.users set banned_until = null where id = p_user;
  exception when insufficient_privilege or undefined_table or undefined_column then
    null;
  end;
end $$;

-- ── Áreas ────────────────────────────────────────────────────────────────────
-- Las tareas y plantillas guardan el nombre del área como texto, así que al
-- renombrar se actualizan juntas para no partir el historial en dos.
create or replace function public.crear_area(p_nombre text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_depto  text := public.depto_que_administro();
  v_nombre text := btrim(p_nombre);
begin
  if coalesce(v_nombre, '') = '' then raise exception 'Escribe un nombre para el área'; end if;
  if exists (select 1 from public.areas where departamento = v_depto and lower(nombre) = lower(v_nombre)) then
    raise exception 'Ya existe un área con ese nombre (puede estar archivada)';
  end if;
  insert into public.areas (nombre, departamento, activo) values (v_nombre, v_depto, true);
end $$;

create or replace function public.renombrar_area(p_area text, p_nombre text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_depto  text := public.depto_que_administro();
  v_nombre text := btrim(p_nombre);
  v_previo text;
  v_tareas integer;
begin
  if coalesce(v_nombre, '') = '' then raise exception 'Escribe un nombre para el área'; end if;
  select nombre into v_previo from public.areas
   where id::text = p_area and departamento = v_depto for update;
  if v_previo is null then
    raise exception 'Esa área no es de tu departamento' using errcode = '42501';
  end if;
  if exists (select 1 from public.areas
              where departamento = v_depto and id::text <> p_area and lower(nombre) = lower(v_nombre)) then
    raise exception 'Ya existe un área con ese nombre (puede estar archivada)';
  end if;
  update public.areas set nombre = v_nombre where id::text = p_area;
  update public.task_templates set area = v_nombre where departamento = v_depto and area = v_previo;
  update public.tasks set area = v_nombre where departamento = v_depto and area = v_previo;
  get diagnostics v_tareas = row_count;
  return v_tareas;
end $$;

create or replace function public.archivar_area(p_area text, p_archivar boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_depto text := public.depto_que_administro();
begin
  update public.areas set activo = not p_archivar where id::text = p_area and departamento = v_depto;
  if not found then
    raise exception 'Esa área no es de tu departamento' using errcode = '42501';
  end if;
end $$;

revoke execute on function
  public.depto_que_administro(), public.pendientes_de_persona(uuid),
  public.desactivar_persona(uuid, uuid), public.reactivar_persona(uuid),
  public.crear_area(text), public.renombrar_area(text, text), public.archivar_area(text, boolean)
from public, anon;
grant execute on function
  public.depto_que_administro(), public.pendientes_de_persona(uuid),
  public.desactivar_persona(uuid, uuid), public.reactivar_persona(uuid),
  public.crear_area(text), public.renombrar_area(text, text), public.archivar_area(text, boolean)
to authenticated;

commit;

notify pgrst, 'reload schema';
