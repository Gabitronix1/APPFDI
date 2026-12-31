import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

// Reuniones de la agenda. Viven en su propia tabla (no en `tasks`), por eso no
// afectan ningún indicador de cumplimiento.
// Requiere supabase/migrations/20261231_reuniones.sql

function esFaltaTabla(error) {
  return error?.code === 'PGRST205' || error?.code === '42P01'
}

// desde / hasta: 'YYYY-MM-DD'. La base ya filtra las que cada uno puede ver.
export function useReuniones(desde, hasta) {
  const query = useQuery({
    queryKey: ['reuniones', desde, hasta],
    staleTime: 30_000,
    placeholderData: previo => previo,
    retry: (count, error) => !esFaltaTabla(error) && count < 2,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('reuniones')
        .select('*, reunion_participantes(user_id, users(id, nombre, departamento))')
        .gte('fecha', desde)
        .lte('fecha', hasta)
        .order('fecha')
      if (error) throw error
      return data ?? []
    },
  })
  return { reuniones: query.data ?? [], error: query.error, faltaTabla: esFaltaTabla(query.error) }
}

function useMutacionReunion(mutationFn) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['reuniones'] }),
  })
}

export function useGuardarReunion() {
  return useMutacionReunion(async ({ id, titulo, descripcion, fechas, hora, duracion, departamento, participantes }) => {
    const comunes = {
      p_titulo: titulo, p_descripcion: descripcion, p_hora: hora, p_duracion: duracion, p_participantes: participantes,
    }
    const { error } = id
      ? await supabase.rpc('editar_reunion', { ...comunes, p_id: id, p_fecha: fechas[0] })
      : await supabase.rpc('crear_reunion', { ...comunes, p_fechas: fechas, p_departamento: departamento ?? null })
    if (error) throw error
  })
}

export function useMoverReunion() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, fecha, hora_inicio }) => {
      const { data, error } = await supabase
        .from('reuniones').update({ fecha, hora_inicio }).eq('id', id).select('id')
      if (error) throw error
      // Sin permiso la base no da error: simplemente no cambia nada
      if (!data?.length) throw new Error('no tienes permiso para mover esta reunión')
    },
    onMutate: async ({ id, fecha, hora_inicio }) => {
      await queryClient.cancelQueries({ queryKey: ['reuniones'] })
      queryClient.setQueriesData({ queryKey: ['reuniones'] },
        lista => lista?.map(r => (r.id === id ? { ...r, fecha, hora_inicio } : r)))
    },
    // Si falla, esto trae de vuelta la posición real
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['reuniones'] }),
  })
}

// siguientes: elimina también las repeticiones posteriores de la serie
export function useEliminarReunion() {
  return useMutacionReunion(async ({ reunion, siguientes }) => {
    let q = supabase.from('reuniones').delete()
    q = siguientes ? q.eq('serie_id', reunion.serie_id).gte('fecha', reunion.fecha) : q.eq('id', reunion.id)
    const { error } = await q
    if (error) throw error
  })
}

// Personas activas que se pueden invitar
export function usePersonasActivas() {
  return useQuery({
    queryKey: ['personas-activas'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('users').select('id, nombre, departamento').eq('activo', true).order('nombre')
      if (error) throw error
      return data ?? []
    },
  })
}

// Quien la creó, o el jefe del departamento de la reunión
export function puedeEditarReunion(reunion, profile) {
  if (!reunion || !profile) return false
  return reunion.creado_por === profile.id ||
    (profile.rol === 'admin' && !!reunion.departamento && reunion.departamento === profile.departamento)
}

// Convierte cada reunión en un bloque por participante, con la misma forma que
// una tarea, para que la agenda y la carga horaria los traten igual.
export function bloquesDeReuniones(reuniones, incluir) {
  return reuniones.flatMap(r => (r.reunion_participantes ?? [])
    .map(p => ({ id: p.user_id, nombre: p.users?.nombre }))
    .filter(p => p.nombre && incluir(p))
    .map(p => ({
      id: `reunion:${r.id}:${p.id}`,
      reunion: r,
      tipo: 'reunion',
      nombre_tarea: r.titulo,
      area: 'Reuniones',
      responsable_id: p.id,
      responsable_nombre: p.nombre,
      fecha_programada: r.fecha,
      fecha_termino: null,
      hora_inicio: r.hora_inicio,
      duracion_estimada_min: r.duracion_min,
    })))
}
