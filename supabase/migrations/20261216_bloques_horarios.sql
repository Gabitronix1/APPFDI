-- ─────────────────────────────────────────────────────────────────────────────
-- Bloques horarios para el calendario por integrante
--
-- tasks.hora_inicio           hora en que se trabaja la tarea (null = sin horario)
-- tasks.fecha_programada      día en que se trabaja el bloque, si es distinto al
--                             vencimiento (null = se usa fecha_termino)
-- task_templates.hora_inicio  horario que heredan las tareas de los próximos
--                             ciclos (recurrentes y de cierre)
--
-- Es idempotente: se puede correr más de una vez sin problema.
-- Correr en: Supabase → SQL Editor del proyecto de la app.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.tasks
  add column if not exists hora_inicio      time,
  add column if not exists fecha_programada date;

alter table public.task_templates
  add column if not exists hora_inicio time;

comment on column public.tasks.hora_inicio is
  'Hora de inicio del bloque en el calendario. NULL = tarea sin horario asignado.';
comment on column public.tasks.fecha_programada is
  'Día en que se planifica trabajar la tarea. NULL = se usa fecha_termino.';
comment on column public.task_templates.hora_inicio is
  'Hora de inicio que heredan las tareas generadas desde esta plantilla.';

-- Acelera la consulta de bloques por responsable y día
create index if not exists tasks_responsable_fecha_programada_idx
  on public.tasks (responsable_id, fecha_programada);

-- Refrescar el caché de esquema de PostgREST para que la API vea las columnas
notify pgrst, 'reload schema';
