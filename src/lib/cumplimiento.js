// Cumplimiento y desempeño de un grupo de tareas. Sólo cuentan las exigibles:
// con fecha límite hasta hoy y ya disponibles.
export function calcularCumplimiento(tareas) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const exigibles = tareas.filter(t => {
    const bloqueada = t.serie_id && t.fecha_inicio && new Date(t.fecha_inicio + 'T00:00:00') > hoy
    const debida    = t.fecha_termino && new Date(t.fecha_termino + 'T00:00:00') <= hoy
    return !bloqueada && debida
  })
  const terminadas = exigibles.filter(t => t.estado === 'completada' || t.estado === 'completada_con_atraso').length
  const conNota    = exigibles.filter(t => t.porcentaje_cumplimiento !== null)
  return {
    total: exigibles.length,
    terminadas,
    alertas: exigibles.filter(t => t.estado === 'con_atraso' || t.estado === 'no_completada').length,
    cumplimiento: exigibles.length ? Math.round((terminadas / exigibles.length) * 100) : null,
    desempeno: conNota.length
      ? Math.round(conNota.reduce((s, t) => s + t.porcentaje_cumplimiento, 0) / conNota.length)
      : null,
  }
}
