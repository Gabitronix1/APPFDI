import { useState, useMemo, useRef, useEffect } from 'react'
import {
  ChevronLeft, ChevronRight, Pencil, Check, X, Wand2, Clock, CalendarRange,
  RefreshCw, CalendarClock, Sparkles, AlertTriangle, Trash2, ExternalLink, Database,
  Plus, Users, UserRound, Move,
} from 'lucide-react'
import { useBloquesHorarios, useGuardarBloques } from '../hooks/useBloquesHorarios'
import IndicadoresCarga from './IndicadoresCarga'
import CrearTareaRapida, { puedeCrearEn } from './CrearTareaRapida'
import MenuBloque, { MenuFlotante } from './MenuBloque'
import ReunionModal from './ReunionModal'
import { useAuth } from '../context/AuthContext'
import { useReuniones, useMoverReunion, puedeEditarReunion, bloquesDeReuniones } from '../hooks/useReuniones'
import DetalleTareaPanel from './DetalleTareaPanel'
import {
  JORNADA_INICIO_MIN, JORNADA_FIN_MIN, SNAP_MIN, DIAS_CORTOS, MESES_ES,
  fechaStr, parseFecha, fechaCorta, lunesDe, sumarDias, minAHora, formatDur,
  duracionDe, fechaBloque, inicioBloque, tieneHorario, layoutCarriles,
  hayConflicto, proponerAutoasignacion, esHabil, tipoDe, colorCarga, JORNADA_MIN,
} from '../lib/bloquesHorarios'

const PX_MIN = 1          // 1px por minuto → 60px por hora
const MIN_ALTO_BLOQUE = 20
const MAX_SIN_HORARIO = 3
const SLOT_CREAR = 30     // al hacer click en un hueco, la tarea parte en la media hora

const ESTILO_TIPO = {
  cierre:         { borde: 'border-l-blue-500',   bg: 'bg-blue-950/70',   text: 'text-blue-200',   icon: RefreshCw },
  recurrente_mes: { borde: 'border-l-purple-500', bg: 'bg-purple-950/70', text: 'text-purple-200', icon: CalendarClock },
  puntual:        { borde: 'border-l-amber-500',  bg: 'bg-amber-950/60',  text: 'text-amber-200',  icon: Sparkles },
  reunion:        { borde: 'border-l-teal-500',   bg: 'bg-teal-950/70',   text: 'text-teal-200',   icon: Users },
}

const TERMINADA = ['completada', 'completada_con_atraso', 'no_completada']

function iniciales(nombre) {
  if (!nombre) return '?'
  return nombre.split(' ').map(n => n.charAt(0)).join('').slice(0, 2).toUpperCase()
}

function nombresReunion(reunion) {
  return (reunion.reunion_participantes ?? []).map(p => p.users?.nombre).filter(Boolean).join(', ')
}

function semanaInicial(tareas) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0)
  const fechas = tareas.map(fechaBloque).filter(Boolean).sort()
  if (fechas.length === 0) return lunesDe(hoy)
  const hoyStr = fechaStr(hoy)
  if (hoyStr >= fechas[0] && hoyStr <= fechas[fechas.length - 1]) return lunesDe(hoy)
  // Ciclo pasado o futuro: primera semana con tareas
  return lunesDe(parseFecha(hoyStr < fechas[0] ? fechas[0] : fechas[fechas.length - 1]))
}

// ── Editor de un bloque (modal) ──────────────────────────────────────────────
function EditorBloque({ tarea, titulo = 'Bloque horario', horaSugerida = '', aplicarSerieDefault, onGuardar, onCerrar, onVerTarea, guardando }) {
  const dur0 = duracionDe(tarea)
  const [fecha, setFecha] = useState(fechaBloque(tarea) ?? '')
  const [hora, setHora]   = useState(tarea.hora_inicio ? tarea.hora_inicio.slice(0, 5) : horaSugerida)
  const [horas, setHoras] = useState(Math.floor(dur0 / 60))
  const [mins, setMins]   = useState(dur0 % 60)
  const esRepetible = !!(tarea.serie_id || tarea.template_id)
  const [aplicarSerie, setAplicarSerie] = useState(esRepetible && aplicarSerieDefault)

  const duracion = horas * 60 + mins
  const fueraDePlazo = fecha && tarea.fecha_termino && fecha > tarea.fecha_termino

  function guardar(quitar = false) {
    const cambio = { tarea, aplicarSerie }
    // Sin hora: el bloque cambia de día y sigue (o queda) en "sin hora"
    cambio.hora_inicio = quitar ? null : (hora || null)
    if (!hora && !tieneHorario(tarea)) { delete cambio.hora_inicio; cambio.aplicarSerie = false }
    if (!quitar) {
      cambio.fecha_programada = fecha && fecha !== tarea.fecha_termino ? fecha : null
      if (duracion > 0 && duracion !== dur0) cambio.duracion = duracion
    }
    onGuardar(cambio)
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] px-4" onClick={onCerrar}>
      <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-sm p-5" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wide text-gray-500">{titulo}</p>
            <h3 className="text-white font-semibold leading-snug">{tarea.nombre_tarea}</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {tarea.responsable_nombre} · vence {fechaCorta(tarea.fecha_termino)}
            </p>
          </div>
          <button onClick={onCerrar} className="text-gray-500 hover:text-white p-1"><X className="w-5 h-5" /></button>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <label className="text-xs text-gray-400 space-y-1">
            <span>Día</span>
            <input type="date" value={fecha} onChange={e => setFecha(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-2 py-1.5 text-sm text-white [color-scheme:dark]" />
          </label>
          <label className="text-xs text-gray-400 space-y-1">
            <span>Hora de inicio{!hora && <span className="text-gray-600"> (opcional)</span>}</span>
            <input type="time" step={SNAP_MIN * 60} value={hora} onChange={e => setHora(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-2 py-1.5 text-sm text-white [color-scheme:dark]" />
          </label>
        </div>

        <div className="mb-3">
          <p className="text-xs text-gray-400 mb-1">Duración</p>
          <div className="flex items-center gap-2">
            <select value={horas} onChange={e => setHoras(Number(e.target.value))}
              className="bg-gray-800 border border-gray-700 rounded-lg px-2 py-1.5 text-sm text-white">
              {Array.from({ length: 13 }, (_, i) => <option key={i} value={i}>{i} h</option>)}
            </select>
            <select value={mins} onChange={e => setMins(Number(e.target.value))}
              className="bg-gray-800 border border-gray-700 rounded-lg px-2 py-1.5 text-sm text-white">
              {[0, 15, 30, 45].map(m => <option key={m} value={m}>{m} min</option>)}
            </select>
            {hora && duracion > 0 && (
              <span className="text-xs text-gray-500 ml-auto">
                {hora} – {minAHora(Math.min(24 * 60 - 1, (Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5))) + duracion))}
              </span>
            )}
          </div>
        </div>

        {fueraDePlazo && (
          <p className="flex items-center gap-1.5 text-xs text-amber-400 bg-amber-950/40 rounded-lg px-2 py-1.5 mb-3">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Queda después de la fecha límite ({fechaCorta(tarea.fecha_termino)}). El plazo no cambia.
          </p>
        )}

        {esRepetible && (
          <label className="flex items-start gap-2 text-xs text-gray-300 bg-gray-800/60 rounded-lg px-3 py-2 mb-4 cursor-pointer">
            <input type="checkbox" checked={aplicarSerie} onChange={e => setAplicarSerie(e.target.checked)}
              className="mt-0.5 accent-green-500" />
            <span>
              Aplicar hora y duración a toda la serie
              <span className="block text-gray-500">
                {tarea.serie_id ? 'Todas las repeticiones pendientes de este mes' : 'Esta tarea recurrente'} y los próximos meses
                {tarea.frecuencia ? ` (${tarea.frecuencia})` : ''}.
              </span>
            </span>
          </label>
        )}

        <div className="flex items-center gap-2">
          {tieneHorario(tarea) && (
            <button type="button" onClick={() => guardar(true)} disabled={guardando}
              className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 px-2 py-2 rounded-lg hover:bg-red-950/40 transition">
              <Trash2 className="w-3.5 h-3.5" /> Quitar horario
            </button>
          )}
          {onVerTarea && (
            <button type="button" onClick={onVerTarea}
              className="flex items-center gap-1 text-xs text-gray-400 hover:text-white px-2 py-2 rounded-lg hover:bg-gray-800 transition">
              <ExternalLink className="w-3.5 h-3.5" /> Ver tarea
            </button>
          )}
          <button type="button" onClick={() => guardar(false)} disabled={guardando || duracion <= 0 || !fecha}
            className="ml-auto bg-green-600 hover:bg-green-500 disabled:opacity-40 text-white text-sm font-medium px-4 py-2 rounded-lg transition">
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Bloque en la grilla ──────────────────────────────────────────────────────
function Bloque({ item, etiqueta, rangoIni, mostrarResponsable, arrastrable, conflicto, onClick, onDragStart, onDragEnd }) {
  const { tarea, inicio, carril, carriles } = item
  const dur   = duracionDe(tarea)
  const tipo  = tipoDe(tarea)
  const est   = ESTILO_TIPO[tipo]
  const Icono = est.icon
  const terminada   = TERMINADA.includes(tarea.estado)
  const fueraPlazo  = tarea.fecha_termino && fechaBloque(tarea) > tarea.fecha_termino
  const alto  = Math.max(MIN_ALTO_BLOQUE, dur * PX_MIN - 2)
  const ancho = 100 / carriles

  return (
    <div
      draggable={arrastrable}
      onDragStart={e => onDragStart(e, tarea)}
      onDragEnd={onDragEnd}
      onClick={e => { e.stopPropagation(); onClick(tarea, e) }}
      title={`${tarea.nombre_tarea}\n${minAHora(inicio)}–${minAHora(inicio + dur)} · ${formatDur(dur)}${tarea.reunion ? `\n${nombresReunion(tarea.reunion)}` : tarea.responsable_nombre ? `\n${tarea.responsable_nombre}` : ''}`}
      className={`absolute rounded-md border-l-4 ${est.borde} ${est.bg} px-1.5 py-0.5 overflow-hidden
        text-[11px] leading-tight shadow-sm transition
        ${terminada ? 'opacity-50' : ''}
        ${conflicto ? 'ring-1 ring-red-500' : ''}
        ${arrastrable ? 'cursor-grab active:cursor-grabbing hover:ring-1 hover:ring-white/40' : 'cursor-pointer hover:brightness-125'}`}
      style={{
        top: (inicio - rangoIni) * PX_MIN + 1,
        height: alto,
        left: `calc(${carril * ancho}% + 1px)`,
        width: `calc(${ancho}% - 2px)`,
      }}
    >
      <div className="flex items-center gap-1 min-w-0">
        <Icono className={`w-2.5 h-2.5 shrink-0 ${est.text}`} />
        <span className={`font-medium truncate ${terminada ? 'line-through text-gray-400' : 'text-white'}`}>
          {tarea.nombre_tarea}
        </span>
      </div>
      {alto >= 34 && (
        <div className="flex items-center gap-1 text-[10px] text-gray-400 mt-0.5">
          <span className="tabular-nums">{minAHora(inicio)}–{minAHora(inicio + dur)}</span>
          {mostrarResponsable && (
            <span className="ml-auto font-bold text-gray-300 bg-black/30 rounded px-1">{etiqueta ?? iniciales(tarea.responsable_nombre)}</span>
          )}
        </div>
      )}
      {(conflicto || fueraPlazo) && alto >= 50 && (
        <p className="text-[10px] text-red-300 mt-0.5 flex items-center gap-0.5">
          <AlertTriangle className="w-2.5 h-2.5" />
          {conflicto ? 'Se cruza con otro bloque' : 'Después del vencimiento'}
        </p>
      )}
    </div>
  )
}

// ── Chip "sin horario" ───────────────────────────────────────────────────────
function ChipSinHorario({ tarea, mostrarResponsable, editando, puedeArrastrar, onClick, onDragStart, onDragEnd }) {
  const est = ESTILO_TIPO[tipoDe(tarea)]
  return (
    <div
      draggable={puedeArrastrar(tarea)}
      onDragStart={e => onDragStart(e, tarea)}
      onDragEnd={onDragEnd}
      onClick={e => onClick(tarea, e)}
      title={`${tarea.nombre_tarea} · ${formatDur(duracionDe(tarea))}`}
      className={`flex items-center gap-1 rounded border-l-2 ${est.borde} bg-gray-800/80 px-1 py-0.5 text-[10px]
        ${TERMINADA.includes(tarea.estado) ? 'opacity-50' : ''}
        ${editando ? 'cursor-grab border border-dashed border-gray-600' : 'cursor-pointer hover:bg-gray-700'}`}
    >
      <span className="truncate text-gray-300 flex-1">{tarea.nombre_tarea}</span>
      <span className="text-gray-500 shrink-0">{formatDur(duracionDe(tarea))}</span>
      {mostrarResponsable && <span className="text-gray-400 font-bold shrink-0">{iniciales(tarea.responsable_nombre)}</span>}
    </div>
  )
}

// ── COMPONENTE PRINCIPAL ─────────────────────────────────────────────────────
//   tareas:       tareas del ciclo (de v_tareas_ciclo_activo)
//   soloMia:      calendario de una sola persona (oculta filtro y tabla de equipo)
//   puedeEditar:  permite mover bloques (arrastrando o desde su menú) y muestra
//                 el botón "Editar bloques" (series y autoasignación)
//   onClickTarea: abre la tarea para completarla (o su detalle si ya terminó)
//   crearTarea:   { ciclo, departamento } → habilita crear tareas haciendo click
//                 en un hueco de la grilla (sólo ciclos activos). Las reuniones
//                 no dependen del ciclo: basta con puedeEditar
//   responsable:  { id, nombre } dueño de la agenda cuando soloMia
//   equipo:       [{ id, nombre }] integrantes para el selector rápido (además
//                 de los que ya tienen tareas)
//   onVerIntegrante: abre la ficha de una persona (vista de jefatura)
export default function PlanificadorBloques({
  tareas: tareasBase, soloMia = false, puedeEditar = false, onClickTarea, titulo = 'Bloques horarios',
  crearTarea = null, responsable = null, equipo = null, onVerIntegrante = null,
}) {
  const { tareas: tareasServidor, faltaMigracion, isLoading } = useBloquesHorarios(tareasBase)
  const guardarBloques = useGuardarBloques()

  // Cambios optimistas mientras se guarda (id → campos)
  const [locales, setLocales] = useState({})
  const tareasCiclo = useMemo(
    () => tareasServidor.map(t => (locales[t.id] ? { ...t, ...locales[t.id] } : t)),
    [tareasServidor, locales]
  )

  // Semana visible: hasta que el usuario navegue, se ubica sola según las tareas
  const [lunesElegido, setLunes]    = useState(null)
  const lunesAuto = useMemo(() => semanaInicial(tareasBase ?? []), [tareasBase])
  const lunes = lunesElegido ?? lunesAuto
  const [periodo, setPeriodo]       = useState('semana')
  const [integrante, setIntegrante] = useState('todos')
  const [editando, setEditando]     = useState(false)
  const [aplicarSerie, setAplicarSerie] = useState(true)
  const [editor, setEditor]         = useState(null)
  const [preview, setPreview]       = useState(null)   // { fecha, inicio, dur }
  const [menu, setMenu]             = useState(null)   // { tarea, punto } menú del bloque
  const [detalle, setDetalle]       = useState(null)   // tarea en el panel de detalle
  const [aviso, setAviso]           = useState(null)   // { tipo, texto, deshacer? }
  const [propuesta, setPropuesta]   = useState(null)   // autoasignación pendiente de confirmar
  const [hueco, setHueco]           = useState(null)   // { fecha, inicio } bajo el mouse
  const [nueva, setNueva]           = useState(null)   // valores iniciales de la tarea a crear
  const [elegir, setElegir]         = useState(null)   // { inicial, punto } ¿tarea o reunión?
  const [reunion, setReunion]       = useState(null)   // { reunion } | { inicial } modal de reunión
  const arrastre = useRef(null)                         // { tarea, offsetMin }
  const puedeCrear = puedeCrearEn(crearTarea)

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), aviso.deshacer ? 8000 : 4000)
    return () => clearTimeout(t)
  }, [aviso])

  // ── Rango de los indicadores ───────────────────────────────────────────────
  const [desde, hasta] = useMemo(() => {
    if (periodo === 'semana') return [lunes, sumarDias(lunes, 6)]
    const ref = sumarDias(lunes, 3) // el jueves define el mes de la semana
    return [new Date(ref.getFullYear(), ref.getMonth(), 1), new Date(ref.getFullYear(), ref.getMonth() + 1, 0)]
  }, [periodo, lunes])

  // ── Reuniones: un bloque por participante, mezclado con las tareas ─────────
  const { profile } = useAuth()
  const moverReunionMut = useMoverReunion()
  const domingo = sumarDias(lunes, 6)
  const { reuniones, faltaTabla, error: errorReuniones } = useReuniones(
    fechaStr(desde < lunes ? desde : lunes), fechaStr(hasta > domingo ? hasta : domingo)
  )
  const bloquesReunion = useMemo(() => {
    if (soloMia) {
      return bloquesDeReuniones(reuniones, p => (responsable?.id ? p.id === responsable.id : p.nombre === responsable?.nombre))
    }
    const delEquipo = new Set([...tareasCiclo.map(t => t.responsable_nombre), ...(equipo ?? []).map(u => u.nombre)])
    return bloquesDeReuniones(reuniones, p => delEquipo.has(p.nombre))
  }, [reuniones, soloMia, responsable, equipo, tareasCiclo])
  const tareas = useMemo(() => [...tareasCiclo, ...bloquesReunion], [tareasCiclo, bloquesReunion])

  const puedeMover        = puedeEditar && !faltaMigracion
  const puedeCrearReunion = puedeEditar && !faltaTabla && !errorReuniones
  const puedeAgregar      = puedeCrear || puedeCrearReunion

  const integrantes = useMemo(
    () => [...new Set([
      ...tareas.map(t => t.responsable_nombre),
      ...(equipo ?? []).map(u => u.nombre),
    ].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')),
    [tareas, equipo]
  )
  // Si la persona elegida ya no está (p. ej. cambió el depto), volver al equipo
  useEffect(() => {
    if (integrante !== 'todos' && integrantes.length && !integrantes.includes(integrante)) setIntegrante('todos')
  }, [integrantes, integrante])

  const filtradas = useMemo(
    () => (soloMia || integrante === 'todos') ? tareas : tareas.filter(t => t.responsable_nombre === integrante),
    [tareas, integrante, soloMia]
  )
  const mostrarResponsable = !soloMia && integrante === 'todos'

  // Días visibles: lun–vie, y sáb/dom solo si tienen tareas
  const dias = useMemo(() => {
    const todos = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i))
    return todos.filter((d, i) => i < 5 || filtradas.some(t => fechaBloque(t) === fechaStr(d)))
  }, [lunes, filtradas])

  const porDia = useMemo(() => {
    const m = {}
    for (const d of dias) m[fechaStr(d)] = { conHora: [], sinHora: [] }
    for (const t of filtradas) {
      const f = fechaBloque(t)
      if (!m[f]) continue
      if (tieneHorario(t)) m[f].conHora.push(t)
      else m[f].sinHora.push(t)
    }
    return m
  }, [dias, filtradas])

  // Rango horario: jornada base, ampliado si hay bloques fuera de ella
  const [rangoIni, rangoFin] = useMemo(() => {
    let ini = JORNADA_INICIO_MIN, fin = JORNADA_FIN_MIN
    for (const { conHora } of Object.values(porDia)) {
      for (const t of conHora) {
        ini = Math.min(ini, Math.floor(inicioBloque(t) / 60) * 60)
        fin = Math.max(fin, Math.ceil((inicioBloque(t) + duracionDe(t)) / 60) * 60)
      }
    }
    return [Math.max(0, ini), Math.min(24 * 60, fin)]
  }, [porDia])

  const horas = []
  for (let m = rangoIni; m < rangoFin; m += 60) horas.push(m)

  const hoyStr = fechaStr(new Date())
  const labelSemana = `${dias[0].getDate()} ${MESES_ES[dias[0].getMonth()].slice(0, 3)} – ${dias[dias.length - 1].getDate()} ${MESES_ES[dias[dias.length - 1].getMonth()].slice(0, 3)} ${dias[dias.length - 1].getFullYear()}`
  const labelPeriodo = periodo === 'semana' ? 'esta semana' : MESES_ES[desde.getMonth()]

  // Horas planificadas por persona en la semana visible (para el selector)
  const minSemanaPor = useMemo(() => {
    const ini = fechaStr(lunes), fin = fechaStr(sumarDias(lunes, 6))
    const m = {}
    for (const t of tareas) {
      const f = fechaBloque(t)
      if (!f || f < ini || f > fin || !t.responsable_nombre) continue
      m[t.responsable_nombre] = (m[t.responsable_nombre] ?? 0) + duracionDe(t)
    }
    return m
  }, [tareas, lunes])

  function saltarIntegrante(paso) {
    const lista = ['todos', ...integrantes]
    const i = lista.indexOf(integrante)
    setIntegrante(lista[(i + paso + lista.length) % lista.length])
  }

  // ── Crear tarea desde la grilla ──────────────────────────────────────────
  function responsableDeLaAgenda() {
    if (soloMia) return responsable ? { responsable_id: responsable.id, responsable_nombre: responsable.nombre } : {}
    if (integrante === 'todos') return {}
    const u = (equipo ?? []).find(x => x.nombre === integrante)
    return { responsable_id: u?.id, responsable_nombre: integrante }
  }

  function minutoHueco(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    const raw  = rangoIni + (e.clientY - rect.top) / PX_MIN
    return Math.max(0, Math.min(24 * 60 - SLOT_CREAR, Math.floor(raw / SLOT_CREAR) * SLOT_CREAR))
  }

  function handleMoverHueco(e, fecha) {
    if (!puedeAgregar || arrastre.current) return
    if (e.target !== e.currentTarget) { if (hueco) setHueco(null); return }
    const inicio = minutoHueco(e)
    if (hueco?.fecha !== fecha || hueco?.inicio !== inicio) setHueco({ fecha, inicio })
  }

  function handleClickHueco(e, fecha) {
    if (!puedeAgregar || e.target !== e.currentTarget) return
    abrirNueva(e, fecha, minAHora(minutoHueco(e)))
  }

  // Si se pueden crear ambas cosas, primero pregunta cuál
  function abrirNueva(e, fecha, hora = null) {
    setHueco(null)
    const inicial = { fecha, hora_inicio: hora ?? '', ...responsableDeLaAgenda() }
    if (puedeCrear && puedeCrearReunion) setElegir({ inicial, punto: { x: e.clientX, y: e.clientY } })
    else if (puedeCrear) setNueva(inicial)
    else setReunion({ inicial })
  }

  // ── Guardado ───────────────────────────────────────────────────────────────
  function guardar(cambios, textoOk, deshacer = null) {
    if (!cambios.length) return
    setLocales(prev => {
      const next = { ...prev }
      for (const c of cambios) {
        const loc = { ...(next[c.tarea.id] ?? {}) }
        if ('hora_inicio' in c)      loc.hora_inicio = c.hora_inicio
        if ('fecha_programada' in c) loc.fecha_programada = c.fecha_programada
        if (c.duracion)              loc.duracion_estimada_min = c.duracion
        next[c.tarea.id] = loc
      }
      return next
    })
    guardarBloques.mutate(cambios, {
      onSuccess: () => setAviso({ tipo: 'ok', texto: textoOk ?? 'Bloque guardado', deshacer }),
      onError: (err) => {
        setLocales(prev => {
          const next = { ...prev }
          for (const c of cambios) delete next[c.tarea.id]
          return next
        })
        setAviso({ tipo: 'error', texto: `No se pudo guardar: ${err.message ?? err}` })
      },
    })
  }

  // Mueve un solo bloque y ofrece deshacerlo. Nunca toca la fecha límite.
  function moverBloque(cambio) {
    const { tarea } = cambio
    const fecha = 'fecha_programada' in cambio ? (cambio.fecha_programada ?? tarea.fecha_termino) : fechaBloque(tarea)
    const hora  = 'hora_inicio' in cambio ? cambio.hora_inicio : tarea.hora_inicio?.slice(0, 5)
    const tarde = tarea.fecha_termino && fecha > tarea.fecha_termino
    const original = {
      tarea,
      hora_inicio:      tarea.hora_inicio ?? null,
      fecha_programada: tarea.fecha_programada ?? null,
      ...(cambio.duracion ? { duracion: duracionDe(tarea) } : {}),
    }
    guardar(
      [{ ...cambio, aplicarSerie: false }],
      `${tarea.nombre_tarea}: ${fechaCorta(fecha)}${hora ? ` ${hora}` : ', sin hora'}` +
        (tarde ? `. Ojo: vence el ${fechaCorta(tarea.fecha_termino)}, quedaría atrasada` : ''),
      () => guardar([original], 'Cambio deshecho')
    )
  }

  function moverReunion(r, fecha, hora_inicio, deshacer = true) {
    const previa = { fecha: r.fecha, hora: r.hora_inicio }
    moverReunionMut.mutate({ id: r.id, fecha, hora_inicio }, {
      onSuccess: () => setAviso({
        tipo: 'ok',
        texto: deshacer ? `${r.titulo}: ${fechaCorta(fecha)} ${hora_inicio.slice(0, 5)}, para todos los participantes` : 'Cambio deshecho',
        deshacer: deshacer ? () => moverReunion(r, previa.fecha, previa.hora, false) : null,
      }),
      onError: err => setAviso({ tipo: 'error', texto: `No se pudo mover: ${err.message ?? err}` }),
    })
  }

  // ── Drag & drop ────────────────────────────────────────────────────────────
  function puedeArrastrar(tarea) {
    if (tarea.reunion) return puedeEditar && puedeEditarReunion(tarea.reunion, profile)
    return editando || (puedeMover && !TERMINADA.includes(tarea.estado))
  }

  function handleDragEnd() {
    arrastre.current = null
    setPreview(null)
  }

  function handleDragStart(e, tarea) {
    if (!puedeArrastrar(tarea)) { e.preventDefault(); return }
    setHueco(null)
    let offsetMin = 0
    if (tieneHorario(tarea)) {
      const rect = e.currentTarget.getBoundingClientRect()
      offsetMin = Math.max(0, (e.clientY - rect.top) / PX_MIN)
    }
    arrastre.current = { tarea, offsetMin }
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', tarea.id)
  }

  function minutoDesdeEvento(e, a = arrastre.current) {
    const rect = e.currentTarget.getBoundingClientRect()
    const dur  = duracionDe(a.tarea)
    const raw  = rangoIni + (e.clientY - rect.top) / PX_MIN - a.offsetMin
    const snap = Math.round(raw / SNAP_MIN) * SNAP_MIN
    return Math.max(0, Math.min(24 * 60 - dur, snap))
  }

  function handleDragOverDia(e, fecha) {
    if (!arrastre.current) return
    e.preventDefault()
    const inicio = minutoDesdeEvento(e)
    const dur = duracionDe(arrastre.current.tarea)
    if (preview?.fecha !== fecha || preview?.inicio !== inicio) setPreview({ fecha, inicio, dur })
  }

  function handleDropDia(e, fecha) {
    e.preventDefault()
    const a = arrastre.current
    arrastre.current = null
    setPreview(null)
    if (!a) return
    const inicio = minutoDesdeEvento(e, a)
    const { tarea } = a
    if (tarea.reunion) {
      const hora = minAHora(inicio)
      if (fecha !== tarea.reunion.fecha || hora !== tarea.reunion.hora_inicio.slice(0, 5)) moverReunion(tarea.reunion, fecha, hora)
      return
    }
    const cambio = { tarea, hora_inicio: minAHora(inicio) }
    const cambiaHora = tarea.hora_inicio?.slice(0, 5) !== cambio.hora_inicio
    if (fecha !== fechaBloque(tarea)) cambio.fecha_programada = fecha === tarea.fecha_termino ? null : fecha
    if (!cambiaHora && !('fecha_programada' in cambio)) return
    // La hora se replica a la serie sólo si no se cambió de día
    cambio.aplicarSerie = editando && aplicarSerie && cambiaHora && !('fecha_programada' in cambio) &&
      !!(tarea.serie_id || tarea.template_id)
    if (cambio.aplicarSerie) guardar([cambio], `${tarea.nombre_tarea}: ${cambio.hora_inicio} aplicado a toda la serie`)
    else moverBloque(cambio)
  }

  function handleDropSinHorario(e, fecha) {
    e.preventDefault()
    const a = arrastre.current
    arrastre.current = null
    setPreview(null)
    if (!a) return
    if (a.tarea.reunion) { setAviso({ tipo: 'error', texto: 'Una reunión siempre necesita hora' }); return }
    const cambio = { tarea: a.tarea, hora_inicio: null }
    if (fecha && fecha !== fechaBloque(a.tarea)) cambio.fecha_programada = fecha === a.tarea.fecha_termino ? null : fecha
    if (!tieneHorario(a.tarea) && !('fecha_programada' in cambio)) return
    moverBloque(cambio)
  }

  function handleClickBloque(tarea, e) {
    if (tarea.reunion) setReunion({ reunion: tarea.reunion })
    else if (editando) setEditor(tarea)
    else if (TERMINADA.includes(tarea.estado)) onClickTarea?.(tarea)
    else setMenu({ tarea, punto: { x: e.clientX, y: e.clientY } })
  }

  // ── Autoasignación ─────────────────────────────────────────────────────────
  function prepararAutoasignacion() {
    const ini = fechaStr(dias[0]), fin = fechaStr(dias[dias.length - 1])
    const enSemana = filtradas.filter(t => {
      const f = fechaBloque(t)
      return f >= ini && f <= fin && !TERMINADA.includes(t.estado)
    })
    // Considerar también los bloques ya ocupados de cada persona (aunque estén filtrados)
    const contexto = tareas.filter(t => {
      const f = fechaBloque(t)
      return f >= ini && f <= fin && (tieneHorario(t) || enSemana.includes(t))
    })
    const prop = proponerAutoasignacion(contexto).filter(p => enSemana.some(t => t.id === p.id))
    if (!prop.length) { setAviso({ tipo: 'ok', texto: 'No hay tareas sin horario esta semana' }); return }
    setPropuesta(prop)
  }

  function confirmarAutoasignacion() {
    const porId = Object.fromEntries(tareas.map(t => [t.id, t]))
    guardar(propuesta.map(p => ({ tarea: porId[p.id], hora_inicio: p.hora_inicio })),
      `${propuesta.length} tareas ubicadas en la semana`)
    setPropuesta(null)
  }

  const sinHorarioSemana = Object.values(porDia).reduce((s, d) => s + d.sinHora.filter(t => !TERMINADA.includes(t.estado)).length, 0)

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 px-5 py-4 border-b border-gray-800">
        <div className="flex items-center gap-2 mr-auto">
          <CalendarRange className="w-4 h-4 text-green-400" />
          <div>
            <h2 className="text-white font-semibold text-sm">{titulo}</h2>
            <p className="text-xs text-gray-500">{labelSemana}</p>
          </div>
        </div>

        <div className="flex items-center gap-1 bg-gray-800 rounded-lg p-0.5">
          <button onClick={() => setLunes(sumarDias(lunes, -7))}
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-gray-700 transition">
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => setLunes(lunesDe(new Date()))}
            className="px-2 py-1 rounded-md text-xs text-gray-400 hover:text-white hover:bg-gray-700 transition">
            Hoy
          </button>
          <button onClick={() => setLunes(sumarDias(lunes, 7))}
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-gray-700 transition">
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {puedeEditar && !faltaMigracion && (
          <button onClick={() => setEditando(v => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition
              ${editando ? 'bg-green-600 text-white hover:bg-green-500' : 'bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white'}`}>
            {editando ? <Check className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
            {editando ? 'Listo' : 'Editar bloques'}
          </button>
        )}
      </div>

      {/* Selector rápido de agendas (jefaturas) */}
      {!soloMia && integrantes.length > 1 && (
        <div className="flex items-center gap-2 px-3 sm:px-5 py-2 border-b border-gray-800 bg-gray-800/20">
          <button onClick={() => saltarIntegrante(-1)} title="Agenda anterior"
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-gray-700 transition shrink-0">
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <div className="flex items-center gap-1.5 overflow-x-auto scroll-dark flex-1 py-0.5">
            <button onClick={() => setIntegrante('todos')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap transition
                ${integrante === 'todos' ? 'bg-green-900 text-green-200 ring-1 ring-green-600' : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'}`}>
              <Users className="w-3 h-3" /> Todo el equipo
            </button>
            {integrantes.map(n => {
              const min   = minSemanaPor[n] ?? 0
              const pct   = Math.round((min / (5 * JORNADA_MIN)) * 100)
              const color = colorCarga(pct)
              const activo = integrante === n
              return (
                <button key={n} onClick={() => setIntegrante(n)}
                  title={`${n} · ${formatDur(min)} planificadas en la semana (${pct}%)`}
                  className={`flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-xs whitespace-nowrap transition
                    ${activo ? 'bg-blue-900/70 text-white ring-1 ring-blue-500' : 'bg-gray-800 text-gray-300 hover:bg-gray-700 hover:text-white'}`}>
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold
                    ${activo ? 'bg-blue-600 text-white' : 'bg-blue-950 text-blue-300'}`}>
                    {iniciales(n)}
                  </span>
                  {n.split(' ')[0]} {n.split(' ')[1]?.charAt(0) ?? ''}{n.split(' ')[1] ? '.' : ''}
                  <span className={`tabular-nums text-[10px] ${color.text}`}>{min > 0 ? formatDur(min) : '—'}</span>
                </button>
              )
            })}
          </div>
          <button onClick={() => saltarIntegrante(1)} title="Agenda siguiente"
            className="p-1.5 rounded-md text-gray-400 hover:text-white hover:bg-gray-700 transition shrink-0">
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          {onVerIntegrante && integrante !== 'todos' && (
            <button onClick={() => onVerIntegrante(integrante)}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-gray-300 bg-gray-800 hover:bg-gray-700 hover:text-white transition shrink-0">
              <UserRound className="w-3.5 h-3.5" /> Ver ficha
            </button>
          )}
        </div>
      )}

      {(puedeAgregar || puedeMover) && !editando && (
        <div className="px-5 py-1.5 border-b border-gray-800/60 text-[11px] text-gray-500 flex items-center flex-wrap gap-x-4 gap-y-0.5">
          {puedeMover && (
            <span className="flex items-center gap-1.5">
              <Move className="w-3 h-3 text-blue-400 shrink-0" />
              Haz click en un bloque para completarlo o moverlo, o arrástralo a otro día u hora.
            </span>
          )}
          {puedeAgregar && (
            <span className="flex items-center gap-1.5">
              <Plus className="w-3 h-3 text-green-500 shrink-0" />
              Haz click en un hueco para crear {puedeCrear && puedeCrearReunion ? 'una tarea o reunión' : puedeCrear ? 'una tarea' : 'una reunión'} en ese horario
              {!soloMia && integrante === 'todos' ? ' (elige una persona arriba para agendársela directo)' : ''}.
            </span>
          )}
        </div>
      )}

      {faltaMigracion && (
        <div className="flex items-start gap-2 px-5 py-3 bg-amber-950/40 border-b border-amber-900/50 text-xs text-amber-300">
          <Database className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Falta aplicar la migración de bloques horarios en la base de datos
            (<code className="text-amber-200">supabase/migrations/20261216_bloques_horarios.sql</code>).
            Mientras tanto, todas las tareas se muestran como “sin horario”.
          </span>
        </div>
      )}

      {errorReuniones && (
        <div className="flex items-start gap-2 px-5 py-3 bg-amber-950/40 border-b border-amber-900/50 text-xs text-amber-300">
          <Database className="w-4 h-4 shrink-0 mt-0.5" />
          {faltaTabla
            ? <span>Falta aplicar la migración de reuniones en la base de datos (<code className="text-amber-200">supabase/migrations/20261231_reuniones.sql</code>).</span>
            : <span>No se pudieron cargar las reuniones: la agenda y la carga horaria se muestran sin ellas.</span>}
        </div>
      )}

      {/* Barra de edición */}
      {editando && (
        <div className="flex flex-wrap items-center gap-3 px-5 py-2.5 border-b border-gray-800 bg-green-950/20 text-xs">
          <span className="text-green-300">
            Arrastra los bloques para moverlos o haz click para editar hora, día y duración.
          </span>
          <label className="flex items-center gap-1.5 text-gray-300 cursor-pointer">
            <input type="checkbox" checked={aplicarSerie} onChange={e => setAplicarSerie(e.target.checked)}
              className="accent-green-500" />
            Al cambiar la hora, aplicar a toda la serie
          </label>
          <button onClick={prepararAutoasignacion} disabled={sinHorarioSemana === 0}
            className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 text-gray-200 hover:bg-gray-700 disabled:opacity-40 transition">
            <Wand2 className="w-3.5 h-3.5" /> Autoasignar sin horario ({sinHorarioSemana})
          </button>
        </div>
      )}

      {/* Grilla */}
      <div className="overflow-x-auto">
        <div className="min-w-[640px]">
          {/* Encabezado de días + sin horario */}
          <div className="grid border-b border-gray-800" style={{ gridTemplateColumns: `48px repeat(${dias.length}, minmax(0, 1fr))` }}>
            <div className="text-[10px] text-gray-600 px-1 pt-9 leading-tight">Sin<br />hora</div>
            {dias.map(d => {
              const f = fechaStr(d)
              const { conHora, sinHora } = porDia[f]
              const minDia = [...conHora, ...sinHora].reduce((s, t) => s + duracionDe(t), 0)
              const esHoy  = f === hoyStr
              const habil  = esHabil(d)
              const visibles = sinHora.slice(0, MAX_SIN_HORARIO)
              return (
                <div key={f}
                  onDragOver={e => { if (arrastre.current) e.preventDefault() }}
                  onDrop={e => handleDropSinHorario(e, f)}
                  className={`border-l border-gray-800 px-1 pb-1.5 ${esHoy ? 'bg-green-950/20' : ''}`}>
                  <div className="text-center py-1.5 relative group">
                    {puedeAgregar && (
                      <button onClick={e => abrirNueva(e, f)} title="Agregar algo este día"
                        className="absolute right-0 top-1 p-0.5 rounded text-gray-600 hover:text-green-400 hover:bg-gray-800 opacity-0 group-hover:opacity-100 focus:opacity-100 transition">
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <p className={`text-[11px] font-medium ${esHoy ? 'text-green-400' : habil ? 'text-gray-400' : 'text-gray-600'}`}>
                      {DIAS_CORTOS[(d.getDay() + 6) % 7]} {d.getDate()}
                      {!habil && <span className="ml-1 text-[9px] text-gray-600">feriado</span>}
                    </p>
                    <p className={`text-[10px] tabular-nums ${minDia > 8 * 60 ? 'text-red-400' : minDia > 6 * 60 ? 'text-amber-400' : 'text-gray-500'}`}>
                      {minDia > 0 ? formatDur(minDia) : '—'}
                    </p>
                  </div>
                  <div className={`space-y-0.5 min-h-[22px] rounded ${editando ? 'border border-dashed border-gray-700/60 p-0.5' : ''}`}>
                    {visibles.map(t => (
                      <ChipSinHorario key={t.id} tarea={t} mostrarResponsable={mostrarResponsable}
                        editando={editando} puedeArrastrar={puedeArrastrar}
                        onClick={handleClickBloque} onDragStart={handleDragStart} onDragEnd={handleDragEnd} />
                    ))}
                    {sinHora.length > MAX_SIN_HORARIO && (
                      <DesplegableSinHorario tareas={sinHora.slice(MAX_SIN_HORARIO)} mostrarResponsable={mostrarResponsable}
                        editando={editando} puedeArrastrar={puedeArrastrar}
                        onClick={handleClickBloque} onDragStart={handleDragStart} onDragEnd={handleDragEnd} />
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Cuerpo horario */}
          <div className="max-h-[560px] lg:max-h-[700px] overflow-y-auto scroll-dark">
            <div className="grid relative" style={{ gridTemplateColumns: `48px repeat(${dias.length}, minmax(0, 1fr))` }}>
              {/* Columna de horas */}
              <div className="relative" style={{ height: (rangoFin - rangoIni) * PX_MIN }}>
                {horas.map(m => (
                  <span key={m} className="absolute right-1.5 -translate-y-1/2 text-[10px] text-gray-600 tabular-nums"
                    style={{ top: (m - rangoIni) * PX_MIN }}>
                    {m === rangoIni ? '' : minAHora(m)}
                  </span>
                ))}
              </div>

              {dias.map(d => {
                const f = fechaStr(d)
                const { conHora } = porDia[f]
                // En la vista de equipo, una reunión se dibuja una sola vez aunque
                // participen varios (en conHora hay un bloque por persona)
                const porReunion = {}
                for (const t of conHora) if (t.reunion) (porReunion[t.reunion.id] ??= []).push(t)
                const items = layoutCarriles(conHora.filter(t => !t.reunion || porReunion[t.reunion.id][0] === t))
                const esHoy = f === hoyStr
                return (
                  <div key={f}
                    onDragOver={e => handleDragOverDia(e, f)}
                    onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setPreview(null) }}
                    onDrop={e => handleDropDia(e, f)}
                    onMouseMove={e => handleMoverHueco(e, f)}
                    onMouseLeave={() => setHueco(null)}
                    onClick={e => handleClickHueco(e, f)}
                    className={`relative border-l border-gray-800 ${esHoy ? 'bg-green-950/10' : ''} ${puedeAgregar ? 'cursor-cell' : ''}`}
                    style={{ height: (rangoFin - rangoIni) * PX_MIN }}
                  >
                    {/* líneas de hora */}
                    {horas.map(m => (
                      <div key={m} className="absolute inset-x-0 border-t border-gray-800/70 pointer-events-none" style={{ top: (m - rangoIni) * PX_MIN }} />
                    ))}
                    {horas.map(m => (
                      <div key={`h${m}`} className="absolute inset-x-0 border-t border-gray-800/30 border-dashed pointer-events-none" style={{ top: (m + 30 - rangoIni) * PX_MIN }} />
                    ))}
                    {/* almuerzo 13–14 de referencia */}
                    <div className="absolute inset-x-0 bg-gray-800/20 pointer-events-none"
                      style={{ top: (13 * 60 - rangoIni) * PX_MIN, height: 60 * PX_MIN }} />

                    {esHoy && <LineaAhora rangoIni={rangoIni} rangoFin={rangoFin} />}

                    {items.map(it => (
                      <Bloque key={it.tarea.id} item={it} rangoIni={rangoIni}
                        mostrarResponsable={mostrarResponsable} arrastrable={puedeArrastrar(it.tarea)}
                        etiqueta={it.tarea.reunion?.reunion_participantes.length > 1 ? `${it.tarea.reunion.reunion_participantes.length} pers.` : undefined}
                        conflicto={(porReunion[it.tarea.reunion?.id] ?? [it.tarea]).some(t => hayConflicto(t, conHora))}
                        onClick={handleClickBloque} onDragStart={handleDragStart} onDragEnd={handleDragEnd} />
                    ))}

                    {hueco?.fecha === f && !preview && (
                      <div className="absolute inset-x-0.5 rounded-md border border-dashed border-green-500/70 bg-green-500/10 pointer-events-none flex items-start gap-1 px-1.5 py-0.5 text-[10px] text-green-300 z-[5]"
                        style={{ top: (hueco.inicio - rangoIni) * PX_MIN, height: 60 * PX_MIN - 2 }}>
                        <Plus className="w-3 h-3 shrink-0" />
                        <span className="tabular-nums">{minAHora(hueco.inicio)}</span>
                        <span className="truncate">{puedeCrear && puedeCrearReunion ? 'Agregar' : puedeCrear ? 'Nueva tarea' : 'Nueva reunión'}</span>
                      </div>
                    )}

                    {preview?.fecha === f && (
                      <div className="absolute inset-x-0.5 rounded-md border-2 border-dashed border-green-400 bg-green-500/10 pointer-events-none flex items-start justify-end p-0.5"
                        style={{ top: (preview.inicio - rangoIni) * PX_MIN, height: preview.dur * PX_MIN }}>
                        <span className="text-[10px] text-green-300 bg-gray-900/80 rounded px-1 tabular-nums">
                          {minAHora(preview.inicio)}
                        </span>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2 border-t border-gray-800 bg-gray-800/20 text-[10px] text-gray-500">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm border-l-4 border-l-blue-500 bg-blue-950" />Cierre</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm border-l-4 border-l-purple-500 bg-purple-950" />Recurrente</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm border-l-4 border-l-amber-500 bg-amber-950" />Puntual</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm border-l-4 border-l-teal-500 bg-teal-950" />Reunión</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm ring-1 ring-red-500" />Bloques que se cruzan</span>
        <span className="flex items-center gap-1 opacity-60"><span className="w-2.5 h-2.5 rounded-sm bg-gray-600" />Terminada</span>
        <span className="ml-auto flex items-center gap-1"><Clock className="w-3 h-3" />Alto del bloque = duración</span>
        {isLoading && <span className="text-gray-600">Cargando horarios…</span>}
      </div>

      {/* Indicadores */}
      <div className="px-5 py-4 border-t border-gray-800">
        <div className="flex items-center gap-2 mb-3">
          <h3 className="text-white text-sm font-semibold">
            Indicadores de carga
            {!soloMia && integrante !== 'todos' && <span className="text-gray-400 font-normal"> · {integrante}</span>}
          </h3>
          <span className="text-xs text-gray-500">— {labelPeriodo}</span>
          <div className="ml-auto flex bg-gray-800 rounded-lg p-0.5">
            {[['semana', 'Semana'], ['mes', 'Mes']].map(([id, l]) => (
              <button key={id} onClick={() => setPeriodo(id)}
                className={`px-2.5 py-1 rounded-md text-xs transition ${periodo === id ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <IndicadoresCarga
          tareas={filtradas}
          desde={desde}
          hasta={hasta}
          porIntegrante={mostrarResponsable}
          integranteActivo={integrante}
          onSeleccionarIntegrante={setIntegrante}
        />
      </div>

      {/* Aviso */}
      {aviso && (
        <div className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[70] rounded-xl px-4 py-2.5 text-sm shadow-xl border
          ${aviso.tipo === 'error' ? 'bg-red-950 border-red-800 text-red-200' : 'bg-gray-900 border-gray-700 text-gray-100'}`}>
          {aviso.texto}
          {aviso.deshacer && (
            <button onClick={() => { const f = aviso.deshacer; setAviso(null); f() }}
              className="ml-3 text-green-400 hover:text-green-300 font-medium">Deshacer</button>
          )}
        </div>
      )}

      {editor && (
        <EditorBloque
          tarea={editor}
          titulo={editando ? 'Bloque horario' : 'Mover bloque'}
          horaSugerida={editando ? '09:00' : ''}
          aplicarSerieDefault={editando && aplicarSerie}
          guardando={guardarBloques.isPending}
          onCerrar={() => setEditor(null)}
          onVerTarea={onClickTarea ? () => { const t = editor; setEditor(null); onClickTarea(t) } : null}
          onGuardar={cambio => {
            const t = cambio.tarea
            if (!cambio.aplicarSerie) moverBloque(cambio)
            else guardar([cambio], cambio.hora_inicio === null
              ? 'Horario quitado'
              : `${t.nombre_tarea}: ${cambio.hora_inicio}${cambio.aplicarSerie ? ' (toda la serie)' : ''}`)
            setEditor(null)
          }}
        />
      )}

      {menu && (
        <MenuBloque
          tarea={menu.tarea}
          punto={menu.punto}
          onCerrar={() => setMenu(null)}
          onCompletar={onClickTarea ? () => { setMenu(null); onClickTarea(menu.tarea) } : null}
          onMover={puedeMover ? () => { setMenu(null); setEditor(menu.tarea) } : null}
          onVerDetalle={() => { setMenu(null); setDetalle(menu.tarea) }}
        />
      )}

      {elegir && (
        <ElegirTipo punto={elegir.punto} inicial={elegir.inicial} onCerrar={() => setElegir(null)}
          onTarea={() => { setNueva(elegir.inicial); setElegir(null) }}
          onReunion={() => { setReunion({ inicial: elegir.inicial }); setElegir(null) }} />
      )}

      {reunion && (
        <ReunionModal
          reunion={reunion.reunion}
          inicial={reunion.inicial}
          departamento={crearTarea?.departamento}
          onClose={() => setReunion(null)}
          onListo={texto => setAviso({ tipo: 'ok', texto })}
        />
      )}

      {detalle && <DetalleTareaPanel tarea={detalle} onClose={() => setDetalle(null)} />}

      {nueva && (
        <CrearTareaRapida
          config={crearTarea}
          inicial={nueva}
          onClose={() => setNueva(null)}
          onCreada={t => setAviso({ tipo: 'ok', texto: t ? `Tarea creada: ${t.nombre_tarea}` : 'Tarea creada' })}
        />
      )}

      {propuesta && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] px-4" onClick={() => setPropuesta(null)}>
          <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-md p-5" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-1">
              <Wand2 className="w-4 h-4 text-green-400" />
              <h3 className="text-white font-semibold">Autoasignar horarios</h3>
            </div>
            <p className="text-xs text-gray-500 mb-3">
              Se ubicarán en el primer hueco libre desde las 09:00 de su día, sin pisar los bloques ya planificados.
            </p>
            <div className="max-h-64 overflow-y-auto scroll-dark space-y-1 mb-4">
              {propuesta.map(p => {
                const t = tareas.find(x => x.id === p.id)
                const ini = Number(p.hora_inicio.slice(0, 2)) * 60 + Number(p.hora_inicio.slice(3, 5))
                return (
                  <div key={p.id} className="flex items-center gap-2 text-xs bg-gray-800/60 rounded-lg px-2.5 py-1.5">
                    <span className="text-gray-500 tabular-nums w-20 shrink-0">
                      {DIAS_CORTOS[(parseFecha(fechaBloque(t)).getDay() + 6) % 7]} {minAHora(ini)}
                    </span>
                    <span className="text-gray-200 truncate flex-1">{t.nombre_tarea}</span>
                    <span className="text-gray-500 shrink-0">{formatDur(duracionDe(t))}</span>
                    {mostrarResponsable && <span className="text-gray-400 font-bold shrink-0">{iniciales(t.responsable_nombre)}</span>}
                  </div>
                )
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setPropuesta(null)} className="px-3 py-2 text-sm text-gray-400 hover:text-white">Cancelar</button>
              <button onClick={confirmarAutoasignacion}
                className="bg-green-600 hover:bg-green-500 text-white text-sm font-medium px-4 py-2 rounded-lg">
                Asignar {propuesta.length}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ElegirTipo({ punto, inicial, onTarea, onReunion, onCerrar }) {
  return (
    <MenuFlotante punto={punto} onCerrar={onCerrar}
      titulo="¿Qué quieres agregar?"
      lineas={[`${fechaCorta(inicial.fecha)}${inicial.hora_inicio ? ` · ${inicial.hora_inicio}` : ''}`]}
      opciones={[
        { label: 'Tarea',   icon: Sparkles, color: 'text-amber-400', accion: onTarea },
        { label: 'Reunión', icon: Users,    color: 'text-teal-400',  accion: onReunion },
      ]} />
  )
}

function DesplegableSinHorario({ tareas, ...rest }) {
  const [abierto, setAbierto] = useState(false)
  if (!abierto) {
    return (
      <button onClick={() => setAbierto(true)} className="w-full text-[10px] text-gray-500 hover:text-gray-300">
        +{tareas.length} más
      </button>
    )
  }
  return tareas.map(t => <ChipSinHorario key={t.id} tarea={t} {...rest} />)
}

function LineaAhora({ rangoIni, rangoFin }) {
  const [ahora, setAhora] = useState(() => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() })
  useEffect(() => {
    const id = setInterval(() => { const d = new Date(); setAhora(d.getHours() * 60 + d.getMinutes()) }, 60_000)
    return () => clearInterval(id)
  }, [])
  if (ahora < rangoIni || ahora > rangoFin) return null
  return (
    <div className="absolute inset-x-0 z-10 pointer-events-none" style={{ top: (ahora - rangoIni) * PX_MIN }}>
      <div className="h-px bg-red-500" />
      <div className="absolute -left-1 -top-1 w-2 h-2 rounded-full bg-red-500" />
    </div>
  )
}
