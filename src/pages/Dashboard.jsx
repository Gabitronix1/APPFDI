import { useAuth } from '../context/AuthContext'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2, TrendingUp,
  User, Users, RefreshCw, Sparkles, X, Calendar, ChevronRight,
  CalendarClock, ChevronDown, ChevronUp
} from 'lucide-react'
import { useState, useMemo, useEffect } from 'react'
import TaskModal from '../components/TaskModal'
import DetalleTareaPanel from '../components/DetalleTareaPanel'
import CalendarioTareas from '../components/CalendarioTareas'
import PlanificadorBloques from '../components/PlanificadorBloques'
import PanelRendimiento from '../components/PanelRendimiento'
import { useEquipo } from '../hooks/useEquipo'

const MESES = [
  'Enero','Febrero','Marzo','Abril','Mayo','Junio',
  'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'
]
const DIAS = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado']

function nombreCiclo(mes, anio) { return `${MESES[mes - 1]} ${anio}` }
function nombreCierre(mes, anio) {
  if (mes === 1) return `Cierre de Diciembre ${anio - 1}`
  return `Cierre de ${MESES[mes - 2]} ${anio}`
}
function formatFechaHoy() {
  const hoy = new Date()
  return `${DIAS[hoy.getDay()]} ${hoy.getDate()} de ${MESES[hoy.getMonth()]} ${hoy.getFullYear()}`
}

function PctBadge({ pct }) {
  if (pct === null || pct === undefined)
    return <span className="text-xs text-gray-600 bg-gray-800 px-2 py-1 rounded-full">—</span>
  const color = pct === 100 ? 'bg-green-900 text-green-300'
    : pct >= 80 ? 'bg-amber-900 text-amber-300'
    : pct >= 50 ? 'bg-orange-900 text-orange-300'
    : 'bg-red-900 text-red-300'
  return <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${color}`}>{pct}%</span>
}

function CondicionBadge({ condicion, frecuencia }) {
  if (frecuencia === 'semanal' || frecuencia === 'quincenal') return null
  if (condicion === 'habil')
    return <span className="text-xs px-1.5 py-0.5 rounded font-medium bg-blue-900/50 text-blue-300">Día hábil</span>
  if (condicion === 'dia_real')
    return <span className="text-xs px-1.5 py-0.5 rounded font-medium bg-gray-800 text-gray-500">Día cal.</span>
  return null
}

function TareaRow({ tarea, onClick, esCicloCerrado, impactoDep }) {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const estaBloqueada = tarea.serie_id && tarea.fecha_inicio &&
    new Date(tarea.fecha_inicio + 'T00:00:00') > hoy
  const esFueraPlazo = !esCicloCerrado && !estaBloqueada &&
    tarea.alerta === 'fuera_de_plazo' &&
    tarea.estado !== 'completada' && tarea.estado !== 'completada_con_atraso'
  const borderColor = estaBloqueada ? 'border-gray-800'
    : esCicloCerrado ? 'border-gray-800'
    : { ok: 'border-gray-800', por_vencer: 'border-amber-500', fuera_de_plazo: 'border-red-500' }[tarea.alerta] ?? 'border-gray-800'
  const badge = estaBloqueada ? 'bg-gray-800 text-gray-600'
    : esFueraPlazo ? 'bg-orange-900 text-orange-300'
    : { pendiente: 'bg-gray-800 text-gray-300', con_atraso: 'bg-red-900 text-red-300',
        completada_con_atraso: 'bg-yellow-900 text-yellow-300', no_completada: 'bg-gray-800 text-gray-500'
      }[tarea.estado] ?? 'bg-gray-800 text-gray-300'
  const label = estaBloqueada ? 'Bloqueada'
    : esFueraPlazo ? 'Fuera de plazo'
    : tarea.estado === 'con_atraso' ? 'Atrasada'
    : tarea.estado === 'no_completada' ? 'No completada'
    : tarea.estado === 'completada_con_atraso' ? 'Entregada'
    : tarea.estado === 'completada' ? 'Completada'
    : tarea.estado === 'pendiente' ? 'Pendiente'
    : tarea.estado.replace(/_/g, ' ')
  const icono = tarea.tipo === 'cierre'
    ? <RefreshCw className="w-3 h-3 text-blue-500 shrink-0" />
    : tarea.tipo === 'recurrente_mes'
    ? <CalendarClock className="w-3 h-3 text-purple-400 shrink-0" />
    : <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
  return (
    <div onClick={estaBloqueada ? undefined : onClick}
      className={`bg-gray-900/50 border ${borderColor} rounded-xl p-3 flex items-center
        justify-between gap-3 transition
        ${estaBloqueada ? 'opacity-50 cursor-not-allowed' : onClick ? 'cursor-pointer hover:bg-gray-800' : ''}`}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          {icono}
          <p className={`text-sm font-medium truncate ${estaBloqueada ? 'text-gray-500' : 'text-white'}`}>
            {tarea.nombre_tarea}
          </p>
        </div>
        <p className="text-gray-500 text-xs mt-0.5">
          {tarea.area} ·{' '}
          {estaBloqueada
            ? <span className="text-gray-600">Desde {tarea.fecha_inicio}</span>
            : <>Vence {tarea.fecha_termino}</>}
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <CondicionBadge condicion={tarea.condicion} frecuencia={tarea.frecuencia} />
        {impactoDep && (
          <span
            className="text-xs px-1.5 py-0.5 rounded font-medium bg-amber-900/50 text-amber-300"
            title={`Depende de "${impactoDep.nombre_tarea}" (${impactoDep.departamento}) con ${impactoDep.impacto_atraso} día${impactoDep.impacto_atraso !== 1 ? 's' : ''} de atraso`}
          >
            ⚠️ Dep. con atraso
          </span>
        )}
        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${badge}`}>{label}</span>
      </div>
    </div>
  )
}

// ─── BARRA GLOBAL ADMIN ───────────────────────────────────────────────────────
function BarraGlobalAdmin({ tareas, departamento, tituloCiclo }) {
  const hoy = new Date(); hoy.setHours(0,0,0,0)
  // Solo tareas con fecha_termino <= hoy y no bloqueadas
  const exigibles   = tareas.filter(t => {
    const bloqueada = t.serie_id && t.fecha_inicio && new Date(t.fecha_inicio + 'T00:00:00') > hoy
    const debida    = t.fecha_termino && new Date(t.fecha_termino + 'T00:00:00') <= hoy
    return !bloqueada && debida
  })
  const completadas = exigibles.filter(t =>
    t.estado === 'completada' || t.estado === 'completada_con_atraso').length
  const total       = exigibles.length
  const pct         = total ? Math.round((completadas / total) * 100) : 0

  const conCalidad  = exigibles.filter(t => t.porcentaje_cumplimiento !== null)
  const calidad     = conCalidad.length
    ? Math.round(conCalidad.reduce((s, t) => s + t.porcentaje_cumplimiento, 0) / conCalidad.length)
    : null

  const colorPct    = pct === 100 ? 'text-green-400' : pct > 60 ? 'text-amber-400' : 'text-red-400'
  const colorBarra  = pct === 100 ? 'bg-green-500'   : pct > 60 ? 'bg-amber-500'   : 'bg-red-500'
  const colorCal    = calidad === null ? '' : calidad >= 90 ? 'text-green-400' : calidad >= 70 ? 'text-amber-400' : 'text-red-400'
  const borderCard  = pct === 100 ? 'border-green-800' : pct > 60 ? 'border-amber-800' : 'border-red-800'
  const bgCard      = pct === 100 ? 'bg-green-900/10' : pct > 60 ? 'bg-amber-900/10' : 'bg-red-900/10'

  return (
    <div className={`${bgCard} border ${borderCard} rounded-2xl px-5 py-3.5 flex items-center gap-5`}>
      {/* Label depto + ciclo */}
      <div className="shrink-0 min-w-0">
        <p className="text-white text-sm font-semibold leading-none">{departamento}</p>
        <p className="text-gray-500 text-xs mt-0.5">{tituloCiclo}</p>
      </div>

      <div className="w-px h-8 bg-gray-800 shrink-0" />

      {/* Contador completadas/total */}
      <div className="shrink-0 text-center">
        <p className={`text-lg font-bold leading-none ${colorPct}`}>{completadas}
          <span className="text-gray-600 font-normal text-sm">/{total}</span>
        </p>
        <p className="text-xs text-gray-600 mt-0.5">tareas</p>
      </div>

      {/* Barras — ocupan el espacio restante */}
      <div className="flex-1 min-w-0 space-y-1.5">
        {/* Barra cumplimiento */}
        <div className="flex items-center gap-2">
          <div className="flex-1 bg-gray-800 rounded-full h-2 overflow-hidden">
            <div className={`h-2 rounded-full transition-all duration-700 ${colorBarra}`}
              style={{ width: `${pct}%` }} />
          </div>
          <span className={`text-xs font-bold w-9 text-right shrink-0 ${colorPct}`}>{pct}%</span>
        </div>
        {/* Barra calidad */}
        {calidad !== null && (
          <div className="flex items-center gap-2">
            <div className="flex-1 bg-gray-800 rounded-full h-1.5 overflow-hidden">
              <div className="h-1.5 rounded-full transition-all duration-700 bg-yellow-500"
                style={{ width: `${calidad}%` }} />
            </div>
            <span className={`text-xs font-bold w-9 text-right shrink-0 ${colorCal}`}>{calidad}%</span>
          </div>
        )}
        {/* Leyenda */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <span className={`w-2 h-1 inline-block rounded ${colorBarra}`} />
            <span className="text-xs text-gray-600">Cumplimiento</span>
          </div>
          {calidad !== null && (
            <div className="flex items-center gap-1">
              <span className="w-2 h-1 inline-block rounded bg-yellow-500" />
              <span className="text-xs text-gray-600">Desempeño</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── FILA COMPACTA DE MÉTRICAS ────────────────────────────────────────────────
function FilaMetricas({ tareasCierre, tareasRecurrentes, tareasPuntuales,
  tituloCierre, tituloCiclo, esCicloCerrado, onClickBloque }) {

  const calcStats = (tareas) => {
    const hoy = new Date(); hoy.setHours(0,0,0,0)
    // Solo tareas con fecha_termino <= hoy y no bloqueadas
    const exigibles = tareas.filter(t => {
      const bloqueada = t.serie_id && t.fecha_inicio && new Date(t.fecha_inicio + 'T00:00:00') > hoy
      const debida    = t.fecha_termino && new Date(t.fecha_termino + 'T00:00:00') <= hoy
      return !bloqueada && debida
    })
    const completadas = exigibles.filter(t => t.estado === 'completada').length
    const atraso      = exigibles.filter(t => t.estado === 'completada_con_atraso').length
    const pendientes  = exigibles.filter(t => t.estado === 'pendiente' || t.estado === 'en_progreso').length
    const atrasadas   = exigibles.filter(t => t.estado === 'con_atraso' || t.estado === 'no_completada').length
    const pct         = exigibles.length ? Math.round(((completadas + atraso) / exigibles.length) * 100) : 0
    const conPct      = exigibles.filter(t => t.porcentaje_cumplimiento !== null)
    const calidad     = conPct.length ? Math.round(conPct.reduce((s,t) => s + t.porcentaje_cumplimiento, 0) / conPct.length) : null
    return { completadas, atraso, pendientes, atrasadas, pct, calidad, total: exigibles.length }
  }

  const bloques = [
    { id: 'cierre',      titulo: tituloCierre,  tareas: tareasCierre,      icono: <RefreshCw className="w-3.5 h-3.5" />,     color: 'text-blue-400',   border: 'hover:border-blue-700' },
    { id: 'recurrentes', titulo: 'Recurrentes', tareas: tareasRecurrentes, icono: <CalendarClock className="w-3.5 h-3.5" />, color: 'text-purple-400', border: 'hover:border-purple-700' },
    { id: 'puntuales',   titulo: 'Puntuales',   tareas: tareasPuntuales,   icono: <Sparkles className="w-3.5 h-3.5" />,      color: 'text-amber-400',  border: 'hover:border-amber-700' },
  ].filter(b => b.tareas.length > 0)

  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${bloques.length}, 1fr)` }}>
      {bloques.map(b => {
        const s = calcStats(b.tareas)
        const colorPct   = s.pct === 100 ? 'text-green-400' : s.pct > 60 ? 'text-amber-400' : 'text-red-400'
        const colorBarra = s.pct === 100 ? 'bg-green-500'   : s.pct > 60 ? 'bg-amber-500'   : 'bg-red-500'
        return (
          <div key={b.id}
            onClick={() => onClickBloque(b.id, b.tareas, b.titulo)}
            className={`bg-gray-900 border border-gray-800 rounded-2xl p-4 cursor-pointer
              transition ${b.border} hover:bg-gray-800/40`}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-1.5">
                <span className={b.color}>{b.icono}</span>
                <span className="text-xs font-semibold text-gray-300 truncate">{b.titulo}</span>
              </div>
              <span className={`text-lg font-bold ${colorPct}`}>{s.pct}%</span>
            </div>
            <div className="space-y-1.5 mb-3">
              <div className="w-full bg-gray-800 rounded-full h-1.5 overflow-hidden">
                <div className={`h-1.5 rounded-full transition-all duration-700 ${colorBarra}`}
                  style={{ width: `${s.pct}%` }} />
              </div>
              {s.calidad !== null && (
                <div className="w-full bg-gray-800 rounded-full h-1 overflow-hidden">
                  <div className="h-1 rounded-full transition-all duration-700 bg-yellow-500"
                    style={{ width: `${s.calidad}%` }} />
                </div>
              )}
            </div>
            <div className="flex items-center justify-between text-xs text-gray-600">
              <span>{s.completadas + s.atraso}/{s.total}</span>
              {s.calidad !== null && <span className="text-yellow-600">{s.calidad}% des.</span>}
              {s.atrasadas > 0 && <span className="text-red-500">{s.atrasadas} ⚠</span>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─── DASHBOARD ADMIN ──────────────────────────────────────────────────────────
function DashboardAdmin({ tareas, tituloCiclo, cicloSeleccionado, isLoading, profile, esCicloCerrado, impactosDep = {} }) {
  const navigate    = useNavigate()
  const queryClient = useQueryClient()
  const { data: equipo = [] } = useEquipo(profile?.departamento)
  const crearTarea  = useMemo(
    () => ({ ciclo: cicloSeleccionado, departamento: profile?.departamento }),
    [cicloSeleccionado, profile?.departamento]
  )
  const verIntegrante = nombre =>
    navigate(`/integrante/${encodeURIComponent(nombre)}`, { state: { cicloId: cicloSeleccionado?.id } })
  const [modalBloque,        setModalBloque]        = useState(null)
  const [filtroModalUsuario, setFiltroModalUsuario] = useState('todos')
  const [tareaDetalle,       setTareaDetalle]       = useState(null)
  const [tareaActiva,        setTareaActiva]        = useState(null)

  const tareasCierre      = tareas.filter(t => t.tipo === 'cierre')
  const tareasRecurrentes = tareas.filter(t => t.tipo === 'recurrente_mes')
  const tareasPuntuales   = tareas.filter(t => t.tipo === 'puntual' || (!t.tipo && !t.template_id))
  const tituloCierre      = cicloSeleccionado ? nombreCierre(cicloSeleccionado.mes, cicloSeleccionado.anio) : '—'

  const hoyEquipo = new Date(); hoyEquipo.setHours(0,0,0,0)
  const esExigible = t => {
    const bloqueada = t.serie_id && t.fecha_inicio && new Date(t.fecha_inicio + 'T00:00:00') > hoyEquipo
    const debida    = t.fecha_termino && new Date(t.fecha_termino + 'T00:00:00') <= hoyEquipo
    return !bloqueada && debida
  }

  const porIntegrante = tareas.filter(esExigible).reduce((acc, t) => {
    const nombre = t.responsable_nombre ?? 'Sin asignar'
    if (!acc[nombre]) acc[nombre] = { total: 0, completadas: 0, pendientes: 0, atrasadas: 0, fueraPlazo: 0, pctCalidad: [] }
    acc[nombre].total++
    if (t.estado === 'completada' || t.estado === 'completada_con_atraso') {
      acc[nombre].completadas++
      if (t.porcentaje_cumplimiento !== null) acc[nombre].pctCalidad.push(t.porcentaje_cumplimiento)
    }
    if (t.estado === 'pendiente' || t.estado === 'en_progreso') acc[nombre].pendientes++
    if (t.estado === 'con_atraso') acc[nombre].atrasadas++
    if (t.alerta === 'fuera_de_plazo' && t.estado !== 'completada') acc[nombre].fueraPlazo++
    return acc
  }, {})

  const { data: historial = [] } = useQuery({
    queryKey: ['historial-admin', profile?.departamento],
    queryFn: async () => {
      const { data: ciclosHist } = await supabase
        .from('monthly_cycles').select('id, mes, anio')
        .eq('departamento', profile?.departamento)
        .order('anio', { ascending: false }).order('mes', { ascending: false }).limit(60)
      if (!ciclosHist?.length) return []
      const results = []
      for (const c of ciclosHist) {
        const { data: tareasHist } = await supabase
          .from('v_tareas_ciclo_activo')
          .select('*')
          .eq('ciclo_id', c.id).eq('departamento', profile?.departamento)
        if (!tareasHist?.length) continue
        const comp   = tareasHist.filter(t => t.estado === 'completada' || t.estado === 'completada_con_atraso').length
        const conPct = tareasHist.filter(t => t.porcentaje_cumplimiento !== null)
        results.push({
          mes: nombreCiclo(c.mes, c.anio),
          mesNum: c.mes,
          anio: c.anio,
          pct: Math.round((comp / tareasHist.length) * 100),
          completadas: comp, total: tareasHist.length,
          pctPromedio: conPct.length
            ? Math.round(conPct.reduce((s, t) => s + t.porcentaje_cumplimiento, 0) / conPct.length)
            : Math.round((comp / tareasHist.length) * 100),
          tareas: tareasHist,
        })
      }
      return results.reverse()
    }
  })

  function handleClickTarea(tarea) {
    if (tarea.estado === 'completada' || tarea.estado === 'completada_con_atraso' || tarea.estado === 'no_completada')
      setTareaDetalle(tarea)
    else setTareaActiva(tarea)
  }

  const misTareasPendientes = tareas.filter(t =>
    t.responsable_nombre === profile?.nombre &&
    !['completada', 'completada_con_atraso', 'no_completada'].includes(t.estado)
  )

  // Stats del modal recalculadas sobre las tareas filtradas
  const calcModalStats = (tareasBloq) => {
    const hoy = new Date(); hoy.setHours(0,0,0,0)
    // Solo tareas con fecha_termino <= hoy y no bloqueadas
    const exigibles = tareasBloq.filter(t => {
      const bloqueada = t.serie_id && t.fecha_inicio && new Date(t.fecha_inicio + 'T00:00:00') > hoy
      const debida    = t.fecha_termino && new Date(t.fecha_termino + 'T00:00:00') <= hoy
      return !bloqueada && debida
    })
    return {
      total:        exigibles.length,
      completadas:  exigibles.filter(t => t.estado === 'completada').length,
      atraso:       exigibles.filter(t => t.estado === 'completada_con_atraso').length,
      pendientes:   exigibles.filter(t => t.estado === 'pendiente' || t.estado === 'en_progreso').length,
      sinCompletar: exigibles.filter(t => t.estado === 'con_atraso' || t.estado === 'no_completada').length,
    }
  }

  return (
    <div className="space-y-5">

      {/* ── BARRA GLOBAL ──────────────────────────────────────── */}
      <BarraGlobalAdmin
        tareas={tareas}
        departamento={profile?.departamento ?? 'Departamento'}
        tituloCiclo={tituloCiclo}
      />

      {/* ── FILA COMPACTA DE MÉTRICAS ─────────────────────────── */}
      <FilaMetricas
        tareasCierre={tareasCierre}
        tareasRecurrentes={tareasRecurrentes}
        tareasPuntuales={tareasPuntuales}
        tituloCierre={tituloCierre}
        tituloCiclo={tituloCiclo}
        esCicloCerrado={esCicloCerrado}
        onClickBloque={(id, tareasBloq, titulo) => {
          setModalBloque({ id, tareas: tareasBloq, titulo })
          setFiltroModalUsuario('todos')
        }}
      />

      {/* ── CALENDARIO + EQUIPO ───────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 min-w-0">
          <CalendarioTareas
            tareas={tareas}
            onClickTarea={handleClickTarea}
            soloMia={false}
            crearTarea={crearTarea}
          />
        </div>

        <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden">
          <div className="flex items-center gap-2 px-5 py-4 border-b border-gray-800">
            <Users className="w-4 h-4 text-blue-400" />
            <h2 className="text-white font-semibold text-sm">Mi equipo hoy</h2>
          </div>
          <div className="divide-y divide-gray-800/50">
            {Object.entries(porIntegrante)
              .sort((a, b) => {
                const pctA = a[1].total ? (a[1].completadas / a[1].total) : 0
                const pctB = b[1].total ? (b[1].completadas / b[1].total) : 0
                return pctA - pctB
              })
              .map(([nombre, stats]) => {
                const pct      = stats.total ? Math.round((stats.completadas / stats.total) * 100) : 0
                const color    = pct === 100 ? 'bg-green-500' : pct > 60 ? 'bg-amber-500' : 'bg-red-500'
                const texto    = pct === 100 ? 'text-green-400' : pct > 60 ? 'text-amber-400' : 'text-red-400'
                const iniciales = nombre.split(' ').map(n => n.charAt(0)).join('').slice(0, 2)
                const calidad = stats.pctCalidad.length
                  ? Math.round(stats.pctCalidad.reduce((s, v) => s + v, 0) / stats.pctCalidad.length)
                  : null
                return (
                  <div key={nombre}
                    onClick={() => verIntegrante(nombre)}
                    className="flex items-center gap-3 px-5 py-3 hover:bg-gray-800/40 cursor-pointer transition group"
                  >
                    <div className="w-8 h-8 rounded-full bg-blue-900 flex items-center justify-center shrink-0">
                      <span className="text-blue-300 text-xs font-bold">{iniciales}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-white text-sm font-medium">{nombre.split(' ')[0]} {nombre.split(' ')[1]}</p>
                        <span className={`text-sm font-bold ${texto}`}>{pct}%</span>
                      </div>
                      <div className="w-full bg-gray-800 rounded-full h-1.5">
                        <div className={`h-1.5 rounded-full transition-all duration-700 ${color}`}
                          style={{ width: `${pct}%` }} />
                      </div>
                      {calidad !== null && (
                        <div className="w-full bg-gray-800 rounded-full h-1 overflow-hidden mt-1">
                          <div className="h-1 rounded-full transition-all duration-700 bg-yellow-500"
                            style={{ width: `${calidad}%` }} />
                        </div>
                      )}
                      <div className="flex items-center gap-2 mt-1">
                        {stats.pendientes > 0 && <span className="text-xs text-amber-500">⏳ {stats.pendientes}</span>}
                        {stats.fueraPlazo > 0 && <span className="text-xs text-red-400">🔴 {stats.fueraPlazo}</span>}
                        {pct === 100 && <span className="text-xs text-green-400">✅ Al día</span>}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-600 group-hover:text-gray-300 transition shrink-0" />
                  </div>
                )
              })}
          </div>
        </div>
      </div>

      {/* ── BLOQUES HORARIOS + INDICADORES DE CARGA ───────────── */}
      <PlanificadorBloques
        tareas={tareas}
        onClickTarea={handleClickTarea}
        puedeEditar={true}
        titulo="Bloques horarios del equipo"
        crearTarea={crearTarea}
        equipo={equipo}
        onVerIntegrante={verIntegrante}
      />

      {/* ── PANEL DE RENDIMIENTO ──────────────────────────────── */}
      <PanelRendimiento
        tareas={tareas}
        historial={historial}
        departamento={profile?.departamento}
      />

      {/* ── MIS TAREAS PENDIENTES ─────────────────────────────── */}
      {misTareasPendientes.length > 0 && (
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <User className="w-4 h-4 text-green-400" />
            <h2 className="text-white font-semibold text-sm">Mis tareas pendientes</h2>
            <span className="text-xs bg-amber-900 text-amber-300 px-2 py-0.5 rounded-full font-medium">
              {misTareasPendientes.length}
            </span>
          </div>
          <div className="space-y-2">
            {misTareasPendientes.map(tarea => (
              <TareaRow key={tarea.id} tarea={tarea}
                onClick={() => !esCicloCerrado && handleClickTarea(tarea)}
                esCicloCerrado={esCicloCerrado}
                impactoDep={impactosDep[tarea.id]} />
            ))}
          </div>
        </div>
      )}

      {/* ── MODAL BLOQUE ──────────────────────────────────────── */}
      {modalBloque && (() => {
        // Tareas filtradas según integrante seleccionado
        const tareasFiltradas = filtroModalUsuario === 'todos'
          ? modalBloque.tareas
          : modalBloque.tareas.filter(t => t.responsable_nombre === filtroModalUsuario)

        // Cuadraditos calculados SOBRE las tareas filtradas
        const stats = calcModalStats(tareasFiltradas)

        const integrantes = [...new Set(modalBloque.tareas.map(t => t.responsable_nombre).filter(Boolean))].sort()

        return (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 px-4">
            <div className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col">
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
                <h3 className="text-white font-semibold">{modalBloque.titulo}</h3>
                <button onClick={() => setModalBloque(null)} className="text-gray-500 hover:text-white transition">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Filtro usuario — ANTES de los cuadraditos para que el usuario vea primero el filtro */}
              {integrantes.length > 1 && (
                <div className="px-4 pt-3 pb-3 border-b border-gray-800">
                  <select
                    value={filtroModalUsuario}
                    onChange={e => setFiltroModalUsuario(e.target.value)}
                    className="w-full bg-gray-800 border border-gray-700 text-gray-300 text-sm
                               rounded-lg px-3 py-2 focus:outline-none focus:border-green-500"
                  >
                    <option value="todos">Todos los integrantes</option>
                    {integrantes.map(n => (
                      <option key={n} value={n}>{n.split(' ')[0]} {n.split(' ')[1]}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Cuadraditos stats — reflejan el filtro activo */}
              <div className="grid grid-cols-4 gap-2 px-5 py-4 border-b border-gray-800">
                {[
                  { label: 'Total',         value: stats.total,        color: 'text-gray-300',   bg: 'bg-gray-800' },
                  { label: 'Terminadas',    value: stats.completadas,  color: 'text-green-300',  bg: 'bg-green-900/40' },
                  { label: 'Entregadas',    value: stats.atraso,       color: 'text-yellow-300', bg: 'bg-yellow-900/40' },
                  { label: 'Sin completar', value: stats.sinCompletar, color: 'text-red-300',    bg: 'bg-red-900/40' },
                ].map(s => (
                  <div key={s.label} className={`${s.bg} rounded-xl p-3 text-center`}>
                    <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{s.label}</p>
                  </div>
                ))}
              </div>

              {/* Lista tareas */}
              <div className="overflow-y-auto p-4 space-y-2 scroll-dark flex-1">
                {tareasFiltradas.length === 0 ? (
                  <p className="text-center text-gray-500 py-8">Sin tareas</p>
                ) : tareasFiltradas.map(tarea => (
                  <div key={tarea.id}
                    onClick={() => { setModalBloque(null); handleClickTarea(tarea) }}
                    className="bg-gray-800 border border-gray-700 rounded-xl p-3 flex items-center
                      gap-3 cursor-pointer hover:bg-gray-700 transition"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        {tarea.tipo === 'cierre'
                          ? <RefreshCw className="w-3 h-3 text-blue-500 shrink-0" />
                          : tarea.tipo === 'recurrente_mes'
                          ? <CalendarClock className="w-3 h-3 text-purple-400 shrink-0" />
                          : <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />}
                        <p className="text-white text-sm font-medium truncate">{tarea.nombre_tarea}</p>
                      </div>
                      <p className="text-gray-500 text-xs mt-0.5">{tarea.responsable_nombre} · {tarea.area}</p>
                    </div>
                    {(tarea.estado === 'completada' || tarea.estado === 'completada_con_atraso') && (
                      <PctBadge pct={tarea.porcentaje_cumplimiento ?? 100} />
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )
      })()}

      {tareaDetalle && <DetalleTareaPanel tarea={tareaDetalle} onClose={() => setTareaDetalle(null)} />}
      {tareaActiva && (
        <TaskModal tarea={tareaActiva} onClose={() => setTareaActiva(null)}
          onCompletada={() => { queryClient.invalidateQueries({ queryKey: ['tareas'] }); setTareaActiva(null) }}
        />
      )}
    </div>
  )
}

// ─── GRUPO COLAPSABLE USUARIO ─────────────────────────────────────────────────
function GrupoTareasUsuario({ titulo, icono, iconoColor, tareas, onClickTarea, defaultAbierto = true, impactosDep = {} }) {
  const [abierto, setAbierto] = useState(defaultAbierto)
  if (tareas.length === 0) return null

  const completadas = tareas.filter(t => t.estado === 'completada' || t.estado === 'completada_con_atraso').length
  const atrasadas   = tareas.filter(t => t.estado === 'con_atraso' || t.alerta === 'fuera_de_plazo').length

  return (
    <div>
      <button onClick={() => setAbierto(v => !v)} className="w-full flex items-center gap-2 py-2 group">
        <span className={iconoColor}>{icono}</span>
        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide group-hover:text-white transition">
          {titulo}
        </span>
        <span className="text-xs text-gray-600 bg-gray-800 px-1.5 py-0.5 rounded-full">{tareas.length}</span>
        {!abierto && (
          <div className="flex items-center gap-2 ml-2">
            {completadas > 0 && <span className="text-xs text-green-500">✓ {completadas}</span>}
            {atrasadas > 0   && <span className="text-xs text-red-400">⚠ {atrasadas}</span>}
            {tareas.length - completadas - atrasadas > 0 && (
              <span className="text-xs text-amber-500">⏳ {tareas.length - completadas - atrasadas}</span>
            )}
          </div>
        )}
        <span className="ml-auto text-gray-600">
          {abierto ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>
      {abierto && (
        <div className="space-y-2 mt-1">
          {tareas.map(tarea => (
            <TareaRow key={tarea.id} tarea={tarea} onClick={() => onClickTarea(tarea)} esCicloCerrado={false}
              impactoDep={impactosDep[tarea.id]} />
          ))}
        </div>
      )}
    </div>
  )
}

// ─── DASHBOARD USUARIO ────────────────────────────────────────────────────────
function DashboardUsuario({ tareas, profile, ciclo, tituloCiclo, isLoading, onClickTarea, impactosDep = {} }) {
  const [tareaDetalle, setTareaDetalle] = useState(null)
  const crearTarea  = useMemo(
    () => ({ ciclo, departamento: profile?.departamento }),
    [ciclo, profile?.departamento]
  )
  const yo = useMemo(() => ({ id: profile?.id, nombre: profile?.nombre }), [profile?.id, profile?.nombre])

  const hoy = new Date(); hoy.setHours(0,0,0,0)
  const esDebida = t => {
    const bloqueada = t.serie_id && t.fecha_inicio && new Date(t.fecha_inicio + 'T00:00:00') > hoy
    const debida    = t.fecha_termino && new Date(t.fecha_termino + 'T00:00:00') <= hoy
    return !bloqueada && debida
  }

  const misTareas            = tareas.filter(t => t.responsable_nombre === profile?.nombre)
  // Para el indicador de cumplimiento: solo tareas que debían estar listas a hoy
  const misTareasDebidas     = misTareas.filter(esDebida)
  const misCompletadas       = misTareasDebidas.filter(t => t.estado === 'completada').length
  const misCompletadasAtraso = misTareasDebidas.filter(t => t.estado === 'completada_con_atraso').length
  const misPendientes        = misTareasDebidas.filter(t => t.estado === 'pendiente' || t.estado === 'en_progreso').length
  const misAtrasadas         = misTareasDebidas.filter(t => t.estado === 'con_atraso').length
  const miPct                = misTareasDebidas.length
    ? Math.round(((misCompletadas + misCompletadasAtraso) / misTareasDebidas.length) * 100) : 0
  const miPctCalidad = (() => {
    const conPct = misTareasDebidas.filter(t => t.porcentaje_cumplimiento !== null)
    if (!conPct.length) return null
    return Math.round(conPct.reduce((s, t) => s + t.porcentaje_cumplimiento, 0) / conPct.length)
  })()

  // Lista de pendientes activas: todas sin importar fecha (sirve como TODO)
  const misPendientesActivas  = misTareas.filter(t =>
    t.estado !== 'completada' && t.estado !== 'completada_con_atraso' && t.estado !== 'no_completada'
  )
  const pendientesCierre      = misPendientesActivas.filter(t => t.tipo === 'cierre')
  const pendientesRecurrentes = misPendientesActivas.filter(t => t.tipo === 'recurrente_mes')
  const pendientesPuntuales   = misPendientesActivas.filter(t => t.tipo === 'puntual' || (!t.tipo && !t.template_id))

  // Cumplimiento del equipo: también solo tareas debidas a hoy
  const tareasDebidasEquipo = tareas.filter(esDebida)
  const totalEquipo         = tareasDebidasEquipo.length
  const completadasEquipo   = tareasDebidasEquipo.filter(t => t.estado === 'completada' || t.estado === 'completada_con_atraso').length
  const pctEquipo           = totalEquipo ? Math.round((completadasEquipo / totalEquipo) * 100) : 0

  const tareasConDato = misTareasDebidas.filter(t =>
    t.estado === 'completada' || t.estado === 'completada_con_atraso' ||
    t.estado === 'no_completada' || t.estado === 'con_atraso'
  )
  const miPromedioCalidad = tareasConDato.length
    ? Math.round(tareasConDato.reduce((s, t) => {
        if (t.estado === 'completada' || t.estado === 'completada_con_atraso') return s + (t.porcentaje_cumplimiento ?? 100)
        return s
      }, 0) / tareasConDato.length)
    : null

  const colorPct   = miPct === 100 ? 'text-green-400' : miPct > 50 ? 'text-amber-400' : 'text-red-400'
  const colorBarra = miPct === 100 ? 'bg-green-500'   : miPct > 50 ? 'bg-amber-500'   : 'bg-red-500'

  return (
    <div className="space-y-5">

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
      {/* ── RESUMEN COMPACTO ──────────────────────────────────── */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
        <div className="flex justify-between items-start mb-3">
          <div>
            <h2 className="text-white font-semibold">Mi avance</h2>
            <p className="text-gray-500 text-sm">{tituloCiclo}</p>
          </div>
          <span className={`text-3xl font-bold ${colorPct}`}>{miPct}%</span>
        </div>
        <div className="space-y-1.5 mb-3">
          <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
            <div className={`h-2 rounded-full transition-all duration-700 ${colorBarra}`}
              style={{ width: `${miPct}%` }} />
          </div>
          {miPctCalidad !== null && (
            <div className="w-full bg-gray-800 rounded-full h-1.5 overflow-hidden">
              <div className="h-1.5 rounded-full transition-all duration-700 bg-yellow-500"
                style={{ width: `${miPctCalidad}%` }} />
            </div>
          )}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {[
            { label: 'Total',       value: misTareas.length,                     color: 'text-gray-300',  bg: 'bg-gray-800' },
            { label: 'Terminadas',  value: misCompletadas + misCompletadasAtraso, color: 'text-green-300', bg: 'bg-green-900/40' },
            { label: 'Pendientes',  value: misPendientes,                         color: 'text-amber-300', bg: 'bg-amber-900/40' },
            { label: 'Vencidas',    value: misAtrasadas,                          color: 'text-red-300',   bg: 'bg-red-900/40' },
          ].map(s => (
            <div key={s.label} className={`${s.bg} rounded-xl p-2.5 text-center`}>
              <p className={`text-lg font-bold ${s.color}`}>{s.value}</p>
              <p className="text-xs text-gray-500">{s.label}</p>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between mt-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-0.5 bg-green-500 inline-block rounded" />
              <span className="text-xs text-gray-600">Cumplimiento</span>
            </div>
            {miPctCalidad !== null && (
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-0.5 bg-yellow-500 inline-block rounded" />
                <span className="text-xs text-gray-600">Desempeño: <span className="text-yellow-400">{miPctCalidad}%</span></span>
              </div>
            )}
          </div>
          <p className="text-xs text-gray-500">Equipo: <span className="text-gray-400">{pctEquipo}%</span></p>
        </div>
      </div>

      {/* ── CALENDARIO ────────────────────────────────────────── */}
      <div className="xl:col-span-2 min-w-0">
        <CalendarioTareas
          tareas={misTareas}
          onClickTarea={onClickTarea}
          soloMia={true}
          crearTarea={crearTarea}
          responsable={yo}
        />
      </div>
      </div>

      {/* ── MIS BLOQUES HORARIOS + INDICADORES ────────────────── */}
      <PlanificadorBloques
        tareas={misTareas}
        onClickTarea={onClickTarea}
        soloMia={true}
        puedeEditar={true}
        titulo="Mi calendario por bloques"
        crearTarea={crearTarea}
        responsable={yo}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
      {/* ── MIS TAREAS PENDIENTES ─────────────────────────────── */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <User className="w-4 h-4 text-green-400" />
          <h2 className="text-white font-semibold text-sm">Mis tareas pendientes</h2>
          {misPendientesActivas.length > 0 && (
            <span className="text-xs bg-amber-900 text-amber-300 px-2 py-0.5 rounded-full font-medium">
              {misPendientesActivas.length}
            </span>
          )}
        </div>
        {isLoading ? (
          <div className="flex justify-center py-8">
            <div className="w-6 h-6 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : misPendientesActivas.length === 0 ? (
          <div className="text-center py-8">
            <CheckCircle2 className="w-10 h-10 text-green-500 mx-auto mb-3" />
            <p className="text-gray-300 font-medium">¡Todo al día!</p>
            <p className="text-gray-500 text-sm">No tienes tareas pendientes este mes</p>
          </div>
        ) : (
          <div className="space-y-3">
            <GrupoTareasUsuario titulo="Cierre" icono={<RefreshCw className="w-3 h-3" />}
              iconoColor="text-blue-400" tareas={pendientesCierre} onClickTarea={onClickTarea} impactosDep={impactosDep} />
            <GrupoTareasUsuario titulo="Recurrentes del mes" icono={<CalendarClock className="w-3 h-3" />}
              iconoColor="text-purple-400" tareas={pendientesRecurrentes} onClickTarea={onClickTarea} impactosDep={impactosDep} />
            <GrupoTareasUsuario titulo="Puntuales" icono={<Sparkles className="w-3 h-3" />}
              iconoColor="text-amber-400" tareas={pendientesPuntuales} onClickTarea={onClickTarea} impactosDep={impactosDep} />
          </div>
        )}
      </div>

      <div className="space-y-5 min-w-0">
      {/* ── MI % DE CALIDAD ───────────────────────────────────── */}
      {miPromedioCalidad !== null && (
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-green-400" />
              <h2 className="text-white font-semibold text-sm">Mi % de desempeño</h2>
            </div>
            <span className={`text-2xl font-bold ${
              miPromedioCalidad === 100 ? 'text-green-400'
              : miPromedioCalidad >= 80  ? 'text-amber-400'
              : miPromedioCalidad >= 50  ? 'text-orange-400'
              : 'text-red-400'
            }`}>{miPromedioCalidad}%</span>
          </div>
          <div className="space-y-2">
            {tareasConDato.map(t => {
              const pct = t.estado === 'completada' || t.estado === 'completada_con_atraso'
                ? (t.porcentaje_cumplimiento ?? 100) : 0
              return (
                <div key={t.id} className="flex items-center justify-between gap-3 py-1.5 border-b border-gray-800/50 last:border-0">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      {t.tipo === 'cierre' ? <RefreshCw className="w-3 h-3 text-blue-500 shrink-0" />
                        : t.tipo === 'recurrente_mes' ? <CalendarClock className="w-3 h-3 text-purple-400 shrink-0" />
                        : <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />}
                      <p className="text-gray-300 text-sm truncate">{t.nombre_tarea}</p>
                    </div>
                    <p className="text-gray-600 text-xs">{t.area}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {t.dias_atraso > 0 && <span className="text-xs text-gray-500">{t.dias_atraso}d</span>}
                    <PctBadge pct={pct} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── AVANCE EQUIPO (compacto) ──────────────────────────── */}
      <div className="bg-gray-900 border border-gray-800 rounded-2xl px-5 py-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-gray-500" />
            <span className="text-gray-400 text-sm font-medium">Avance del equipo</span>
          </div>
          <span className={`text-sm font-bold ${pctEquipo === 100 ? 'text-green-400' : pctEquipo > 50 ? 'text-amber-400' : 'text-red-400'}`}>
            {pctEquipo}%
          </span>
        </div>
        <div className="w-full bg-gray-800 rounded-full h-2">
          <div className={`h-2 rounded-full transition-all duration-700 ${pctEquipo === 100 ? 'bg-green-500' : pctEquipo > 50 ? 'bg-amber-500' : 'bg-red-500'}`}
            style={{ width: `${pctEquipo}%` }} />
        </div>
        <p className="text-xs text-gray-600 mt-1.5">{completadasEquipo} de {totalEquipo} tareas terminadas</p>
      </div>
      </div>
      </div>

      {tareaDetalle && <DetalleTareaPanel tarea={tareaDetalle} onClose={() => setTareaDetalle(null)} />}
    </div>
  )
}

// ─── COMPONENTE PRINCIPAL ─────────────────────────────────────────────────────
export default function Dashboard({ cicloSeleccionado }) {
  const { profile }  = useAuth()
  const [tareaActiva, setTareaActiva] = useState(null)
  const queryClient  = useQueryClient()

  // ── MULTI-DEPTO (solo rol 'usuario') ──────────────────────────────────────
  // Deptos donde el usuario tiene tareas en el período del ciclo seleccionado.
  // Para el caso normal (un solo depto) devuelve length 1 → no aparece selector.
  const { data: misDeptosConTareas = [] } = useQuery({
    queryKey: ['mis-deptos-tareas', profile?.id, cicloSeleccionado?.mes, cicloSeleccionado?.anio],
    enabled: !!profile?.id && (profile?.rol === 'usuario' || profile?.rol === 'admin') && !!cicloSeleccionado?.mes,
    queryFn: async () => {
      // Ciclos del período (todos los deptos)
      const { data: ciclosPeriodo } = await supabase
        .from('monthly_cycles')
        .select('id, departamento')
        .eq('mes', cicloSeleccionado.mes)
        .eq('anio', cicloSeleccionado.anio)
      const cicloIds = (ciclosPeriodo ?? []).map(c => c.id)
      if (cicloIds.length === 0) return []
      // Tareas del usuario en esos ciclos
      const { data: misTareas } = await supabase
        .from('tasks')
        .select('departamento')
        .in('ciclo_id', cicloIds)
        .eq('responsable_id', profile.id)
      const deptos = [...new Set((misTareas ?? []).map(t => t.departamento).filter(Boolean))]
      return deptos.sort()
    }
  })

  // Lista de deptos disponibles: SIEMPRE incluye el depto propio, aunque no
  // tenga tareas asignadas ahí (para no quedar atrapado en un depto cruzado).
  const deptosDisponibles = useMemo(() => {
    const set = new Set(misDeptosConTareas)
    if (profile?.departamento) set.add(profile.departamento)
    return [...set].sort()
  }, [misDeptosConTareas, profile?.departamento])

  // Depto activo del usuario (default: SIEMPRE su propio depto)
  const [deptoUsuario, setDeptoUsuario] = useState(null)

  useEffect(() => {
    if (!deptoUsuario && deptosDisponibles.length > 0) {
      setDeptoUsuario(profile?.departamento ?? deptosDisponibles[0])
    }
  }, [deptosDisponibles, profile])

  // Ciclo del depto seleccionado (solo si es un depto cruzado, distinto al propio)
  const { data: cicloUsuarioActivo } = useQuery({
    queryKey: ['ciclo-usuario-depto', deptoUsuario, cicloSeleccionado?.mes, cicloSeleccionado?.anio],
    enabled: (profile?.rol === 'usuario' || profile?.rol === 'admin') && !!deptoUsuario && !!cicloSeleccionado?.mes
      && deptoUsuario !== profile?.departamento,
    queryFn: async () => {
      const { data } = await supabase
        .from('monthly_cycles')
        .select('*')
        .eq('departamento', deptoUsuario)
        .eq('mes', cicloSeleccionado.mes)
        .eq('anio', cicloSeleccionado.anio)
        .maybeSingle()
      return data ?? null
    }
  })

  // Ciclo y depto efectivos:
  // - Depto propio → cicloSeleccionado (comportamiento normal, idéntico al actual)
  // - Depto cruzado → ciclo de ese depto
  const esDeptoPropio  = !deptoUsuario || deptoUsuario === profile?.departamento
  const cicloEfectivo  = esDeptoPropio ? cicloSeleccionado : (cicloUsuarioActivo ?? cicloSeleccionado)
  const deptoEfectivo  = deptoUsuario ?? profile?.departamento

  const { data: tareas = [], isLoading } = useQuery({
    queryKey: ['tareas', cicloEfectivo?.id, deptoEfectivo],
    enabled:  !!cicloEfectivo?.id && !!deptoEfectivo,
    queryFn: async () => {
      let query = supabase
        .from('v_tareas_ciclo_activo').select('*')
        .eq('ciclo_id', cicloEfectivo.id)
        .order('fecha_termino', { ascending: true })
      if (profile?.rol !== 'gerente')
        query = query.eq('departamento', deptoEfectivo)
      const { data, error } = await query
      if (error) throw error
      return data ?? []
    }
  })

  const taskIds = useMemo(() => tareas.map(t => t.id), [tareas])

  const { data: impactosDep = {} } = useQuery({
    queryKey: ['impactos-dep', cicloSeleccionado?.id, taskIds],
    enabled:  taskIds.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('task_dependencies')
        .select('task_id, impacto_atraso, depends_on:depends_on_id(nombre_tarea, departamento)')
        .in('task_id', taskIds)
        .gt('impacto_atraso', 0)
      if (error) throw error
      const mapa = {}
      for (const row of data ?? []) {
        mapa[row.task_id] = {
          impacto_atraso: row.impacto_atraso,
          nombre_tarea:   row.depends_on?.nombre_tarea ?? '',
          departamento:   row.depends_on?.departamento ?? '',
        }
      }
      return mapa
    }
  })

  const tituloCiclo    = cicloSeleccionado ? nombreCiclo(cicloSeleccionado.mes, cicloSeleccionado.anio) : ''
  const esCicloCerrado = cicloSeleccionado?.estado === 'cerrado'
  const esAdmin        = profile?.rol === 'admin'
  // Admin en su PROPIO depto → vista admin completa.
  // Admin en depto CRUZADO → vista personal (DashboardUsuario).
  const mostrarVistaAdmin = esAdmin && esDeptoPropio

  return (
    <div className="max-w-app mx-auto px-4 sm:px-6 2xl:px-8 py-8">
      <div className="flex items-start justify-between mb-6">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-2 h-8 bg-green-500 rounded-full" />
            <h1 className="text-2xl font-bold text-white">
              Hola, {profile?.nombre?.split(' ')[0]} 👋
            </h1>
          </div>
          <p className="text-gray-400 text-sm ml-5">
            {esAdmin ? 'Vista de administrador' : 'Vista personal'} · {tituloCiclo}
          </p>
        </div>
        <div className="flex items-center gap-2 bg-gray-900 border border-gray-800 rounded-xl px-4 py-2 shrink-0">
          <Calendar className="w-4 h-4 text-gray-500" />
          <span className="text-gray-300 text-sm">{formatFechaHoy()}</span>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          {/* Selector multi-depto — usuario o admin con más de un depto disponible */}
          {(profile?.rol === 'usuario' || profile?.rol === 'admin') && deptosDisponibles.length > 1 && (
            <div className="flex gap-2 mb-4 flex-wrap items-center">
              <span className="text-xs text-gray-500">Departamento:</span>
              {deptosDisponibles.map(depto => (
                <button
                  key={depto}
                  onClick={() => setDeptoUsuario(depto)}
                  className={`px-3 py-1.5 rounded-full text-sm font-medium transition ${
                    deptoUsuario === depto
                      ? 'bg-green-900 text-green-300'
                      : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
                  }`}
                >
                  {depto}{depto === profile?.departamento ? ' (mi depto)' : ''}
                </button>
              ))}
            </div>
          )}
          {mostrarVistaAdmin ? (
            <DashboardAdmin
              tareas={tareas} tituloCiclo={tituloCiclo}
              cicloSeleccionado={cicloSeleccionado} isLoading={isLoading}
              profile={profile} esCicloCerrado={esCicloCerrado}
              impactosDep={impactosDep}
            />
          ) : (
            <DashboardUsuario
              tareas={tareas} profile={{ ...profile, departamento: deptoEfectivo }}
              ciclo={cicloEfectivo}
              tituloCiclo={tituloCiclo} isLoading={isLoading}
              onClickTarea={setTareaActiva}
              impactosDep={impactosDep}
            />
          )}
        </>
      )}

      {tareaActiva && (
        <TaskModal tarea={tareaActiva} onClose={() => setTareaActiva(null)}
          onCompletada={() => {
            queryClient.invalidateQueries({ queryKey: ['tareas', cicloEfectivo?.id] })
            setTareaActiva(null)
          }}
        />
      )}
    </div>
  )
}
