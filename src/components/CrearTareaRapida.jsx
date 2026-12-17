import { useQueryClient } from '@tanstack/react-query'
import NuevaTareaModal from './NuevaTareaModal'

// Abre "Nueva tarea" prellenada desde un calendario (día, hora y persona) y
// refresca todas las listas de tareas al crearla.
//
//   config:  { ciclo, departamento }  → ciclo y depto donde se crea la tarea
//   inicial: { fecha, hora_inicio, responsable_id, responsable_nombre }
export default function CrearTareaRapida({ config, inicial, onClose, onCreada }) {
  const queryClient = useQueryClient()
  if (!config?.ciclo) return null

  return (
    <NuevaTareaModal
      cicloSeleccionado={config.ciclo}
      departamentoForzado={config.departamento ?? undefined}
      inicial={inicial}
      onClose={onClose}
      onCreada={(tarea) => {
        queryClient.invalidateQueries({
          predicate: q => typeof q.queryKey[0] === 'string' && q.queryKey[0].startsWith('tareas'),
        })
        queryClient.invalidateQueries({ queryKey: ['bloques-horarios'] })
        onCreada?.(tarea)
        onClose()
      }}
    />
  )
}

// Sólo se pueden crear tareas en ciclos activos (igual que en la página Tareas)
export function puedeCrearEn(config) {
  return !!config?.ciclo && config.ciclo.estado === 'activo'
}
