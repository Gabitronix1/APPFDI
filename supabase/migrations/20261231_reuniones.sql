-- ─────────────────────────────────────────────────────────────────────────────
-- Reuniones en la agenda de bloques
--
-- Van en tablas propias, no en `tasks`: así ocupan tiempo en la agenda pero
-- nunca entran a los indicadores de cumplimiento.
--
-- Una reunión semanal se guarda como varias filas con el mismo serie_id.
--
-- Ven una reunión: quien la creó, sus participantes, la jefatura de esos
-- departamentos y la gerencia. La modifican: quien la creó y el jefe (admin)
-- del departamento de la reunión.
--
-- Es idempotente. Correr en: Supabase → SQL Editor del proyecto de la app.
-- ─────────────────────────────────────────────────────────────────────────────
begin;

create table if not exists public.reuniones (
  id            uuid primary key default gen_random_uuid(),
  titulo        text not null check (length(btrim(titulo)) between 1 and 200),
  descripcion   text,
  fecha         date not null,
  hora_inicio   time not null,
  duracion_min  integer not null default 60 check (duracion_min between 5 and 1440),
  departamento  text,
  serie_id      uuid,
  creado_por    uuid not null references public.users(id),
  created_at    timestamptz not null default now()
);

create table if not exists public.reunion_participantes (
  reunion_id uuid not null references public.reuniones(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  primary key (reunion_id, user_id)
);

create index if not exists reuniones_fecha_idx on public.reuniones (fecha);
create index if not exists reuniones_serie_idx on public.reuniones (serie_id);
create index if not exists reunion_participantes_user_idx on public.reunion_participantes (user_id);

-- ── Permisos ─────────────────────────────────────────────────────────────────
-- SECURITY DEFINER para que las políticas de una tabla puedan mirar la otra sin
-- llamarse en círculo.
create or replace function public.usuario_activo()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.users where id = auth.uid() and activo is not false)
$$;

create or replace function public.puede_editar_reunion(p_reunion uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.reuniones r
    join public.users yo on yo.id = auth.uid() and yo.activo is not false
    where r.id = p_reunion
      and (r.creado_por = yo.id or (yo.rol::text = 'admin' and yo.departamento = r.departamento))
  )
$$;

create or replace function public.puede_ver_reunion(p_reunion uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.reuniones r
    join public.users yo on yo.id = auth.uid() and yo.activo is not false
    where r.id = p_reunion
      and (
        r.creado_por = yo.id
        or yo.rol::text = 'gerente'
        or exists (
          select 1
          from public.reunion_participantes rp
          join public.users u on u.id = rp.user_id
          where rp.reunion_id = r.id
            and (
              u.id = yo.id
              or (yo.rol::text = 'admin' and u.departamento = yo.departamento)
              or (yo.rol::text = 'subgerente' and to_jsonb(yo.deptos_asignados) ? u.departamento::text)
            )
        )
        or (yo.rol::text = 'admin' and r.departamento = yo.departamento)
        or (yo.rol::text = 'subgerente' and to_jsonb(yo.deptos_asignados) ? r.departamento)
      )
  )
$$;

alter table public.reuniones enable row level security;
alter table public.reunion_participantes enable row level security;

drop policy if exists reuniones_ver on public.reuniones;
create policy reuniones_ver on public.reuniones for select to authenticated
  using (public.puede_ver_reunion(id));
drop policy if exists reuniones_crear on public.reuniones;
create policy reuniones_crear on public.reuniones for insert to authenticated
  with check (creado_por = auth.uid() and public.usuario_activo());
drop policy if exists reuniones_editar on public.reuniones;
create policy reuniones_editar on public.reuniones for update to authenticated
  using (public.puede_editar_reunion(id)) with check (public.puede_editar_reunion(id));
drop policy if exists reuniones_eliminar on public.reuniones;
create policy reuniones_eliminar on public.reuniones for delete to authenticated
  using (public.puede_editar_reunion(id));

drop policy if exists participantes_ver on public.reunion_participantes;
create policy participantes_ver on public.reunion_participantes for select to authenticated
  using (public.puede_ver_reunion(reunion_id));
drop policy if exists participantes_agregar on public.reunion_participantes;
create policy participantes_agregar on public.reunion_participantes for insert to authenticated
  with check (public.puede_editar_reunion(reunion_id));
drop policy if exists participantes_quitar on public.reunion_participantes;
create policy participantes_quitar on public.reunion_participantes for delete to authenticated
  using (public.puede_editar_reunion(reunion_id));

-- El creador, el departamento y la serie quedan fijos: sólo se pueden editar
-- los datos de la reunión.
revoke all on public.reuniones, public.reunion_participantes from anon, authenticated;
grant select, insert, delete on public.reuniones, public.reunion_participantes to authenticated;
grant update (titulo, descripcion, fecha, hora_inicio, duracion_min) on public.reuniones to authenticated;

-- ── Crear / editar (todo o nada) ─────────────────────────────────────────────
-- SECURITY INVOKER: se aplican las políticas de arriba.
create or replace function public.crear_reunion(
  p_titulo text, p_descripcion text, p_fechas date[], p_hora time,
  p_duracion integer, p_departamento text, p_participantes uuid[]
) returns integer language plpgsql set search_path = '' as $$
declare
  v_serie uuid := case when cardinality(p_fechas) > 1 then gen_random_uuid() end;
  v_id    uuid;
  v_fecha date;
begin
  if coalesce(cardinality(p_fechas), 0) not between 1 and 60 then
    raise exception 'Elige entre 1 y 60 fechas';
  end if;
  if coalesce(cardinality(p_participantes), 0) = 0 then
    raise exception 'Agrega al menos un participante';
  end if;

  foreach v_fecha in array p_fechas loop
    v_id := gen_random_uuid();
    insert into public.reuniones (id, titulo, descripcion, fecha, hora_inicio, duracion_min, departamento, serie_id, creado_por)
    values (v_id, btrim(p_titulo), nullif(btrim(p_descripcion), ''), v_fecha, p_hora, p_duracion, p_departamento, v_serie, auth.uid());
    insert into public.reunion_participantes (reunion_id, user_id)
    select distinct v_id, x from unnest(p_participantes) x;
  end loop;
  return cardinality(p_fechas);
end $$;

create or replace function public.editar_reunion(
  p_id uuid, p_titulo text, p_descripcion text, p_fecha date, p_hora time,
  p_duracion integer, p_participantes uuid[]
) returns void language plpgsql set search_path = '' as $$
begin
  if coalesce(cardinality(p_participantes), 0) = 0 then
    raise exception 'Agrega al menos un participante';
  end if;
  update public.reuniones
     set titulo = btrim(p_titulo), descripcion = nullif(btrim(p_descripcion), ''),
         fecha = p_fecha, hora_inicio = p_hora, duracion_min = p_duracion
   where id = p_id;
  if not found then
    raise exception 'No tienes permiso para editar esta reunión, o ya no existe';
  end if;
  delete from public.reunion_participantes
   where reunion_id = p_id and user_id <> all (p_participantes);
  insert into public.reunion_participantes (reunion_id, user_id)
  select distinct p_id, x from unnest(p_participantes) x
  on conflict do nothing;
end $$;

revoke execute on function
  public.usuario_activo(), public.puede_editar_reunion(uuid), public.puede_ver_reunion(uuid),
  public.crear_reunion(text, text, date[], time, integer, text, uuid[]),
  public.editar_reunion(uuid, text, text, date, time, integer, uuid[])
from public, anon;
grant execute on function
  public.usuario_activo(), public.puede_editar_reunion(uuid), public.puede_ver_reunion(uuid),
  public.crear_reunion(text, text, date[], time, integer, text, uuid[]),
  public.editar_reunion(uuid, text, text, date, time, integer, uuid[])
to authenticated;

commit;

notify pgrst, 'reload schema';
