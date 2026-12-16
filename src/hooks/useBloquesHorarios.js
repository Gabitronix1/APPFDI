import { useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

// La vista v_tareas_ciclo_activo no expone las columnas de bloque horario, así
// que las leemos directo desde `tasks` y las mezclamos con las tareas recibidas.
// Así no hay que recrear la vista y todo lo existente sigue funcionando igual.

const CHUNK = 150

function esFaltaColumna(error) {
  if (!error) return false
  return error.code === '42703' || error.code === 'PGRST204' ||
    /hora_inicio|fecha_programada/.test(error.message ?? '')
}

export function useBloquesHorarios(tareas) {
  const ids = useMemo(
    () => [...new Set((tareas ?? []).map(t => t.id).filter(Boolean))].sort(),
    [tareas]
  )

  const query = useQuery({
    queryKey: ['bloques-horarios', ids],
    enabled: ids.length > 0,
    staleTime: 30_000,
    retry: (count, error) => !esFaltaColumna(error) && count < 2,
    queryFn: async () => {
      const mapa = {}
      for (let i = 0; i < ids.length; i += CHUNK) {
        const { data, error } = await supabase
          .from('tasks')
          .select('id, hora_inicio, fecha_programada, duracion_estimada_min')
          .in('id', ids.slice(i, i + CHUNK))
        if (error) throw error
        for (const row of data ?? []) mapa[row.id] = row
      }
      return mapa
    },
  })

  const tareasConBloque = useMemo(() => {
    const mapa = query.data ?? {}
    return (tareas ?? []).map(t => {
      const b = mapa[t.id]
      if (!b) return { ...t, hora_inicio: t.hora_inicio ?? null, fecha_programada: t.fecha_programada ?? null }
      return {
        ...t,
        hora_inicio:           b.hora_inicio,
        fecha_programada:      b.fecha_programada,
        duracion_estimada_min: b.duracion_estimada_min ?? t.duracion_estimada_min,
      }
    })
  }, [tareas, query.data])

  return {
    tareas: tareasConBloque,
    isLoading: query.isLoading && ids.length > 0,
    faltaMigracion: esFaltaColumna(query.error),
    error: query.error,
  }
}

// Guarda uno o varios bloques.
//   cambios: [{ tarea, hora_inicio?, fecha_programada?, duracion?, aplicarSerie? }]
//   - hora_inicio: 'HH:MM' | null (null = quitar horario)
//   - aplicarSerie: replica la hora (y duración) a toda la serie del ciclo y a
//     la plantilla, para que los próximos meses nazcan con ese horario.
export function useGuardarBloques() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (cambios) => {
      for (const c of cambios) {
        const { tarea } = c
        const upd = {}
        if ('hora_inicio' in c)      upd.hora_inicio      = c.hora_inicio
        if ('fecha_programada' in c) upd.fecha_programada = c.fecha_programada
        if (c.duracion)              upd.duracion_estimada_min = c.duracion
        if (Object.keys(upd).length === 0) continue

        const { error } = await supabase.from('tasks').update(upd).eq('id', tarea.id)
        if (error) throw error

        if (!c.aplicarSerie) continue

        const updSerie = {}
        if ('hora_inicio' in c) updSerie.hora_inicio = c.hora_inicio
        if (c.duracion)         updSerie.duracion_estimada_min = c.duracion
        if (Object.keys(updSerie).length === 0) continue

        // Resto de la serie del mismo ciclo (semanal / quincenal), sin tocar
        // las ya terminadas
        if (tarea.serie_id) {
          const { error: errSerie } = await supabase
            .from('tasks')
            .update(updSerie)
            .eq('serie_id', tarea.serie_id)
            .not('estado', 'in', '(completada,completada_con_atraso,no_completada)')
          if (errSerie) throw errSerie
        }

        // Plantilla → los ciclos futuros heredan el horario
        if (tarea.template_id) {
          const { error: errTpl } = await supabase
            .from('task_templates')
            .update(updSerie)
            .eq('id', tarea.template_id)
          if (errTpl) throw errTpl
        }
      }
    },
    onSuccess: (_data, cambios) => {
      queryClient.invalidateQueries({ queryKey: ['bloques-horarios'] })
      // Si cambió la duración, refrescar también las listas de tareas
      if (cambios.some(c => c.duracion)) {
        queryClient.invalidateQueries({
          predicate: q => typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith('tareas'),
        })
      }
    },
  })
}
