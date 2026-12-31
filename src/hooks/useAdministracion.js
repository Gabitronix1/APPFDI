import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

// Administración del departamento (solo jefes). Los cambios pasan por funciones
// de la base que revisan quién llama y de qué departamento es.
// Requiere supabase/migrations/20261231_administracion_departamento.sql

export function mensajeDeError(error) {
  if (error?.code === 'PGRST202') {
    return 'Falta aplicar la migración 20261231_administracion_departamento.sql en la base de datos.'
  }
  return error?.message ?? 'Algo salió mal, intenta de nuevo'
}

async function rpc(nombre, args) {
  const { data, error } = await supabase.rpc(nombre, args)
  if (error) throw error
  return data
}

export function usePersonasDepto(departamento) {
  return useQuery({
    queryKey: ['admin-personas', departamento],
    enabled: !!departamento,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('users').select('id, nombre, cargo, rol, activo')
        .eq('departamento', departamento).order('nombre')
      if (error) throw error
      return data ?? []
    },
  })
}

export function useAreasDepto(departamento) {
  return useQuery({
    queryKey: ['admin-areas', departamento],
    enabled: !!departamento,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('areas').select('id, nombre, activo')
        .eq('departamento', departamento).order('nombre')
      if (error) throw error
      return data ?? []
    },
  })
}

// Tareas, plantillas y entregables que tiene a cargo una persona
export function usePendientesDe(personaId) {
  return useQuery({
    queryKey: ['admin-pendientes', personaId],
    enabled: !!personaId,
    gcTime: 0,
    retry: false,
    queryFn: () => rpc('pendientes_de_persona', { p_user: personaId }),
  })
}

function useAccion(mutationFn) {
  const queryClient = useQueryClient()
  // Personas y áreas aparecen en casi todas las pantallas: refrescar todo
  return useMutation({ mutationFn, onSuccess: () => queryClient.invalidateQueries() })
}

export const useDesactivarPersona = () =>
  useAccion(({ id, reemplazo }) => rpc('desactivar_persona', { p_user: id, p_reemplazo: reemplazo || null }))
export const useReactivarPersona = () => useAccion(id => rpc('reactivar_persona', { p_user: id }))
export const useCrearArea        = () => useAccion(nombre => rpc('crear_area', { p_nombre: nombre }))
export const useRenombrarArea    = () => useAccion(({ id, nombre }) => rpc('renombrar_area', { p_area: String(id), p_nombre: nombre }))
export const useArchivarArea     = () => useAccion(({ id, archivar }) => rpc('archivar_area', { p_area: String(id), p_archivar: archivar }))
