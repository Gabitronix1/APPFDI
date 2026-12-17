import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

// Integrantes activos de uno o varios departamentos, ordenados por nombre.
// Se usa para saltar rápido entre las agendas de cada persona.
export function useEquipo(departamentos) {
  const lista = (Array.isArray(departamentos) ? departamentos : [departamentos]).filter(Boolean)
  const clave = [...lista].sort()

  return useQuery({
    queryKey: ['equipo', clave],
    enabled: clave.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('users')
        .select('id, nombre, cargo, departamento, rol')
        .eq('activo', true)
        .in('departamento', clave)
        .order('nombre')
      if (error) throw error
      return data ?? []
    },
  })
}
