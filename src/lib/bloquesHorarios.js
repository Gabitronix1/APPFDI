// ─────────────────────────────────────────────────────────────────────────────
// Bloques horarios: helpers compartidos por el planificador, los indicadores
// y el calendario existente.
//
// Cada tarea puede tener:
//   hora_inicio       'HH:MM[:SS]' | null   → null = sin horario asignado
//   fecha_programada  'YYYY-MM-DD' | null   → día en que se trabaja el bloque
//                                             (por defecto, fecha_termino)
//   duracion_estimada_min                    → alto del bloque
// ─────────────────────────────────────────────────────────────────────────────
import { getFeriadosDelAnio, esDiaHabil } from './feriados'

export const JORNADA_INICIO_MIN = 8 * 60    // la grilla parte a las 08:00
export const JORNADA_FIN_MIN    = 19 * 60   // y termina a las 19:00
export const JORNADA_MIN        = 8 * 60    // jornada laboral de referencia (8h)
export const HORA_DEFAULT_MIN   = 9 * 60    // primer hueco para autoasignar
export const SNAP_MIN           = 15        // los bloques se alinean cada 15 min
export const DURACION_DEFAULT   = 60

export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
export const MESES_ES    = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
                            'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

export const TIPOS_ACTIVIDAD = [
  { id: 'cierre',         label: 'Cierre',     color: '#3B82F6', bar: 'bg-blue-500',   text: 'text-blue-300' },
  { id: 'recurrente_mes', label: 'Recurrente', color: '#A855F7', bar: 'bg-purple-500', text: 'text-purple-300' },
  { id: 'puntual',        label: 'Puntual',    color: '#F59E0B', bar: 'bg-amber-500',  text: 'text-amber-300' },
  { id: 'reunion',        label: 'Reuniones',  color: '#14B8A6', bar: 'bg-teal-500',   text: 'text-teal-300' },
]

export function tipoDe(tarea) {
  if (['cierre', 'recurrente_mes', 'reunion'].includes(tarea.tipo)) return tarea.tipo
  return 'puntual'
}

// ── Fechas ───────────────────────────────────────────────────────────────────
export function fechaStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function parseFecha(str) {
  const [a, m, d] = str.split('-').map(Number)
  return new Date(a, m - 1, d)
}

// 'YYYY-MM-DD' → 'Mié 16-12'
export function fechaCorta(str) {
  if (!str) return ''
  const d = parseFecha(str)
  return `${DIAS_CORTOS[(d.getDay() + 6) % 7]} ${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function lunesDe(fecha) {
  const d = new Date(fecha)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}

export function sumarDias(fecha, n) {
  const d = new Date(fecha)
  d.setDate(d.getDate() + n)
  return d
}

// Días hábiles (lun-vie sin feriados) entre dos fechas, ambas inclusive
const cacheFeriados = {}
function feriadosDe(anio) {
  if (!cacheFeriados[anio]) cacheFeriados[anio] = getFeriadosDelAnio(anio)
  return cacheFeriados[anio]
}

export function esHabil(fecha) {
  return esDiaHabil(fecha, feriadosDe(fecha.getFullYear()))
}

export function diasHabilesEntre(desde, hasta) {
  const res = []
  for (let d = new Date(desde); d <= hasta; d = sumarDias(d, 1)) {
    if (esHabil(d)) res.push(new Date(d))
  }
  return res
}

// ── Horas ────────────────────────────────────────────────────────────────────
export function horaAMin(hora) {
  if (!hora) return null
  const [h, m] = String(hora).split(':').map(Number)
  if (Number.isNaN(h)) return null
  return h * 60 + (m || 0)
}

export function minAHora(min) {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatDur(min) {
  if (!min || min <= 0) return '0h'
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  if (h === 0) return `${m}m`
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

export function formatHoras(min) {
  return `${(min / 60).toFixed(1).replace('.0', '')}h`
}

// ── Bloques ──────────────────────────────────────────────────────────────────
export function duracionDe(tarea) {
  return tarea.duracion_estimada_min ?? DURACION_DEFAULT
}

export function fechaBloque(tarea) {
  return tarea.fecha_programada ?? tarea.fecha_termino ?? null
}

export function inicioBloque(tarea) {
  return horaAMin(tarea.hora_inicio)
}

export function tieneHorario(tarea) {
  return inicioBloque(tarea) !== null
}

// Distribuye bloques que se solapan en carriles, para dibujarlos lado a lado.
// Devuelve [{ tarea, inicio, fin, carril, carriles }]
export function layoutCarriles(tareas) {
  const items = tareas
    .map(t => {
      const inicio = inicioBloque(t)
      return { tarea: t, inicio, fin: inicio + duracionDe(t) }
    })
    .sort((a, b) => a.inicio - b.inicio || b.fin - a.fin)

  const resultado = []
  let grupo = []
  let finGrupo = -1

  function cerrarGrupo() {
    const finesCarril = []
    for (const it of grupo) {
      let carril = finesCarril.findIndex(f => f <= it.inicio)
      if (carril === -1) { carril = finesCarril.length; finesCarril.push(it.fin) }
      else finesCarril[carril] = it.fin
      it.carril = carril
    }
    for (const it of grupo) { it.carriles = finesCarril.length; resultado.push(it) }
    grupo = []
  }

  for (const it of items) {
    if (grupo.length && it.inicio >= finGrupo) cerrarGrupo()
    grupo.push(it)
    finGrupo = Math.max(finGrupo, it.fin)
  }
  if (grupo.length) cerrarGrupo()
  return resultado
}

// Detecta bloques del mismo responsable que se pisan
export function hayConflicto(tarea, tareasDelDia) {
  const ini = inicioBloque(tarea)
  if (ini === null) return false
  const fin = ini + duracionDe(tarea)
  return tareasDelDia.some(o => {
    if (o.id === tarea.id || o.responsable_nombre !== tarea.responsable_nombre) return false
    const oi = inicioBloque(o)
    if (oi === null) return false
    return oi < fin && ini < oi + duracionDe(o)
  })
}

// Busca el primer hueco libre de `duracion` minutos en un día, a partir de las
// 09:00, considerando los bloques ya ocupados de ese responsable.
export function primerHuecoLibre(ocupados, duracion) {
  const orden = [...ocupados].sort((a, b) => a.inicio - b.inicio)
  let cursor = HORA_DEFAULT_MIN
  for (const o of orden) {
    if (o.fin <= cursor) continue
    if (o.inicio - cursor >= duracion) break
    cursor = Math.max(cursor, o.fin)
  }
  // Redondear al siguiente múltiplo de SNAP_MIN
  cursor = Math.ceil(cursor / SNAP_MIN) * SNAP_MIN
  return cursor
}

// Propone horarios para todas las tareas sin hora (agrupado por responsable y
// día), sin pisar lo ya planificado. Devuelve [{ id, hora_inicio }]
export function proponerAutoasignacion(tareas) {
  const cambios = []
  const ocupadosPor = {}  // `${responsable}|${fecha}` → [{inicio, fin}]
  const clave = t => `${t.responsable_nombre ?? ''}|${fechaBloque(t)}`

  for (const t of tareas) {
    if (!tieneHorario(t) || !fechaBloque(t)) continue
    const k = clave(t)
    ;(ocupadosPor[k] ??= []).push({ inicio: inicioBloque(t), fin: inicioBloque(t) + duracionDe(t) })
  }

  // Primero las más largas, para que encuentren hueco antes
  const pendientes = tareas
    .filter(t => !tieneHorario(t) && fechaBloque(t))
    .sort((a, b) => duracionDe(b) - duracionDe(a))

  for (const t of pendientes) {
    const k   = clave(t)
    const dur = duracionDe(t)
    const ini = primerHuecoLibre(ocupadosPor[k] ?? [], dur)
    ;(ocupadosPor[k] ??= []).push({ inicio: ini, fin: ini + dur })
    cambios.push({ id: t.id, hora_inicio: minAHora(ini) })
  }
  return cambios
}

// ── Indicadores ──────────────────────────────────────────────────────────────
// Calcula la carga de un conjunto de tareas en el rango [desde, hasta].
export function calcularIndicadores(tareas, desde, hasta) {
  const dDesde = fechaStr(desde)
  const dHasta = fechaStr(hasta)
  const enRango = tareas.filter(t => {
    const f = fechaBloque(t)
    return f && f >= dDesde && f <= dHasta
  })

  const habiles     = diasHabilesEntre(desde, hasta)
  const nHabiles    = Math.max(1, habiles.length)
  const totalMin    = enRango.reduce((s, t) => s + duracionDe(t), 0)
  const horasDia    = totalMin / nHabiles
  const cargaPct    = Math.round((horasDia / JORNADA_MIN) * 100)
  const sinHorario  = enRango.filter(t => !tieneHorario(t)).length
  const conHorario  = enRango.length - sinHorario

  const porDia = {}
  for (const t of enRango) {
    const f = fechaBloque(t)
    porDia[f] = (porDia[f] ?? 0) + duracionDe(t)
  }
  const diasSobrecarga = Object.values(porDia).filter(m => m > JORNADA_MIN).length
  const diaPico = Object.entries(porDia).sort((a, b) => b[1] - a[1])[0] ?? null

  const porTipo = TIPOS_ACTIVIDAD.map(tp => {
    const min = enRango.filter(t => tipoDe(t) === tp.id).reduce((s, t) => s + duracionDe(t), 0)
    return { ...tp, min, pct: totalMin ? Math.round((min / totalMin) * 100) : 0 }
  })

  const areas = {}
  for (const t of enRango) {
    const a = t.area || 'General'
    areas[a] = (areas[a] ?? 0) + duracionDe(t)
  }
  const porArea = Object.entries(areas)
    .map(([area, min]) => ({ area, min, pct: totalMin ? Math.round((min / totalMin) * 100) : 0 }))
    .sort((a, b) => b.min - a.min)

  return {
    // Las reuniones suman horas, pero no son tareas
    tareas: enRango.filter(t => tipoDe(t) !== 'reunion').length,
    totalMin,
    diasHabiles: habiles.length,
    horasDiaMin: horasDia,
    cargaPct,
    sinHorario,
    conHorario,
    diasSobrecarga,
    diaPico: diaPico ? { fecha: diaPico[0], min: diaPico[1] } : null,
    disponibleMin: Math.max(0, habiles.length * JORNADA_MIN - totalMin),
    porTipo,
    porArea,
  }
}

export function colorCarga(pct) {
  if (pct <= 0)   return { text: 'text-gray-500',  bar: 'bg-gray-600',  label: 'Sin carga' }
  if (pct < 75)   return { text: 'text-green-400', bar: 'bg-green-500', label: 'Con disponibilidad' }
  if (pct <= 100) return { text: 'text-amber-400', bar: 'bg-amber-500', label: 'Carga completa' }
  return                 { text: 'text-red-400',   bar: 'bg-red-500',   label: 'Sobrecarga' }
}
