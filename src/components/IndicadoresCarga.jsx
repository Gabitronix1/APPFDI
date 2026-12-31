import { useMemo } from 'react'
import { Gauge, Clock, CalendarCheck2, AlertTriangle, Layers, Users } from 'lucide-react'
import {
  calcularIndicadores, colorCarga, formatHoras, formatDur, parseFecha,
  DIAS_CORTOS, JORNADA_MIN, TIPOS_ACTIVIDAD,
} from '../lib/bloquesHorarios'

function Kpi({ icon, label, valor, sub, color = 'text-white' }) {
  return (
    <div className="bg-gray-800/60 rounded-xl p-3 min-w-0">
      <div className="flex items-center gap-1.5 text-gray-500 text-xs mb-1">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <p className={`text-xl font-bold leading-tight ${color}`}>{valor}</p>
      {sub && <p className="text-[11px] text-gray-500 mt-0.5 truncate">{sub}</p>}
    </div>
  )
}

function BarraTipos({ porTipo, totalMin, alto = 'h-2.5' }) {
  if (!totalMin) return <div className={`w-full ${alto} rounded-full bg-gray-800`} />
  return (
    <div className={`w-full ${alto} rounded-full bg-gray-800 overflow-hidden flex`}>
      {porTipo.filter(t => t.min > 0).map(t => (
        <div key={t.id} className={`${t.bar} h-full`} style={{ width: `${(t.min / totalMin) * 100}%` }}
          title={`${t.label}: ${formatDur(t.min)}`} />
      ))}
    </div>
  )
}

function labelDia(fecha) {
  const d = parseFecha(fecha)
  return `${DIAS_CORTOS[(d.getDay() + 6) % 7]} ${d.getDate()}`
}

// tareas: ya mezcladas con su bloque horario
// desde/hasta: rango del período
// porIntegrante: si es true muestra la tabla comparativa del equipo
export default function IndicadoresCarga({
  tareas, desde, hasta, porIntegrante = false, onSeleccionarIntegrante, integranteActivo,
}) {
  const ind = useMemo(() => calcularIndicadores(tareas, desde, hasta), [tareas, desde, hasta])

  const equipo = useMemo(() => {
    if (!porIntegrante) return []
    const nombres = [...new Set(tareas.map(t => t.responsable_nombre).filter(Boolean))]
    return nombres
      .map(nombre => ({
        nombre,
        ind: calcularIndicadores(tareas.filter(t => t.responsable_nombre === nombre), desde, hasta),
      }))
      .filter(x => x.ind.totalMin > 0)
      .sort((a, b) => b.ind.cargaPct - a.ind.cargaPct)
  }, [tareas, desde, hasta, porIntegrante])

  const carga = colorCarga(ind.cargaPct)
  // Con equipo, el promedio de carga se expresa por persona
  const nPersonas  = porIntegrante ? Math.max(1, equipo.length) : 1
  const cargaProm  = Math.round(ind.cargaPct / nPersonas)
  const horasProm  = ind.horasDiaMin / nPersonas
  const cargaColor = colorCarga(porIntegrante ? cargaProm : ind.cargaPct)

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Kpi
          icon={<Gauge className="w-3.5 h-3.5" />}
          label={porIntegrante ? 'Carga promedio por persona' : 'Carga laboral promedio'}
          valor={`${porIntegrante ? cargaProm : ind.cargaPct}%`}
          sub={`${cargaColor.label} · jornada ${formatHoras(JORNADA_MIN)}`}
          color={cargaColor.text}
        />
        <Kpi
          icon={<Clock className="w-3.5 h-3.5" />}
          label="Horas por día promedio"
          valor={formatHoras(horasProm)}
          sub={`${ind.diasHabiles} días hábiles${porIntegrante ? ' · por persona' : ''}`}
        />
        <Kpi
          icon={<CalendarCheck2 className="w-3.5 h-3.5" />}
          label="Horas planificadas"
          valor={formatHoras(ind.totalMin)}
          sub={porIntegrante
            ? `${ind.tareas} tareas · ${equipo.length} personas`
            : `${ind.tareas} tareas · libre ${formatHoras(ind.disponibleMin)}`}
        />
        <Kpi
          icon={<AlertTriangle className="w-3.5 h-3.5" />}
          label="Por planificar"
          valor={ind.sinHorario}
          sub={ind.diasSobrecarga > 0
            ? `${ind.diasSobrecarga} día(s) con sobrecarga`
            : ind.diaPico ? `Día pico: ${labelDia(ind.diaPico.fecha)} (${formatDur(ind.diaPico.min)})` : 'sin horario asignado'}
          color={ind.sinHorario > 0 ? 'text-amber-400' : 'text-green-400'}
        />
      </div>

      {/* Barra de carga (vista individual) */}
      {!porIntegrante && (
        <div>
          <div className="w-full bg-gray-800 rounded-full h-2 overflow-hidden">
            <div className={`h-2 rounded-full transition-all duration-500 ${carga.bar}`}
              style={{ width: `${Math.min(100, ind.cargaPct / 1.5)}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-gray-600 mt-1">
            <span>0%</span><span>Jornada completa (100%)</span><span>150%</span>
          </div>
        </div>
      )}

      {/* Tiempo por tipo de actividad + por área */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-gray-800/40 rounded-xl p-3">
          <div className="flex items-center gap-1.5 mb-2">
            <Layers className="w-3.5 h-3.5 text-gray-500" />
            <span className="text-xs text-gray-400 font-medium">Tiempo por tipo de actividad</span>
          </div>
          <BarraTipos porTipo={ind.porTipo} totalMin={ind.totalMin} />
          <div className="mt-2 space-y-1">
            {ind.porTipo.map(t => (
              <div key={t.id} className="flex items-center gap-2 text-xs">
                <span className={`w-2 h-2 rounded-sm ${t.bar}`} />
                <span className="text-gray-400 flex-1">{t.label}</span>
                <span className="text-gray-300 font-medium tabular-nums">{formatDur(t.min)}</span>
                <span className="text-gray-600 w-9 text-right tabular-nums">{t.pct}%</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-gray-800/40 rounded-xl p-3">
          <div className="flex items-center gap-1.5 mb-2">
            <Layers className="w-3.5 h-3.5 text-gray-500" />
            <span className="text-xs text-gray-400 font-medium">Tiempo por área</span>
          </div>
          {ind.porArea.length === 0 ? (
            <p className="text-xs text-gray-600 py-2">Sin tareas en el período</p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto scroll-dark pr-1">
              {ind.porArea.map(a => (
                <div key={a.area}>
                  <div className="flex items-center justify-between text-xs mb-0.5">
                    <span className="text-gray-400 truncate">{a.area}</span>
                    <span className="text-gray-300 font-medium tabular-nums shrink-0 ml-2">
                      {formatDur(a.min)} <span className="text-gray-600">· {a.pct}%</span>
                    </span>
                  </div>
                  <div className="w-full bg-gray-800 rounded-full h-1 overflow-hidden">
                    <div className="h-1 rounded-full bg-sky-500" style={{ width: `${a.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Comparativo del equipo */}
      {porIntegrante && equipo.length > 0 && (
        <div className="bg-gray-800/40 rounded-xl p-3">
          <div className="flex items-center gap-1.5 mb-2">
            <Users className="w-3.5 h-3.5 text-gray-500" />
            <span className="text-xs text-gray-400 font-medium">Disponibilidad por integrante</span>
            <span className="text-[10px] text-gray-600 ml-auto">Click para ver su calendario</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-600 text-left">
                  <th className="font-medium py-1 pr-2">Integrante</th>
                  <th className="font-medium py-1 px-2 text-right">h/día</th>
                  <th className="font-medium py-1 px-2 text-right">Carga</th>
                  <th className="font-medium py-1 px-2 min-w-[120px]">Por tipo</th>
                  <th className="font-medium py-1 pl-2 text-right">Sin hora</th>
                </tr>
              </thead>
              <tbody>
                {equipo.map(({ nombre, ind: i }) => {
                  const c = colorCarga(i.cargaPct)
                  const activo = integranteActivo === nombre
                  return (
                    <tr key={nombre}
                      onClick={() => onSeleccionarIntegrante?.(activo ? 'todos' : nombre)}
                      className={`border-t border-gray-800/60 cursor-pointer transition
                        ${activo ? 'bg-blue-900/30' : 'hover:bg-gray-800/60'}`}
                    >
                      <td className="py-1.5 pr-2 text-gray-300 truncate max-w-[160px]">
                        {nombre.split(' ').slice(0, 2).join(' ')}
                      </td>
                      <td className="py-1.5 px-2 text-right text-gray-300 tabular-nums">{formatHoras(i.horasDiaMin)}</td>
                      <td className={`py-1.5 px-2 text-right font-bold tabular-nums ${c.text}`}>{i.cargaPct}%</td>
                      <td className="py-1.5 px-2"><BarraTipos porTipo={i.porTipo} totalMin={i.totalMin} alto="h-1.5" /></td>
                      <td className={`py-1.5 pl-2 text-right tabular-nums ${i.sinHorario ? 'text-amber-400' : 'text-gray-600'}`}>
                        {i.sinHorario}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-3 mt-2 flex-wrap">
            {TIPOS_ACTIVIDAD.map(t => (
              <span key={t.id} className="flex items-center gap-1 text-[10px] text-gray-500">
                <span className={`w-2 h-2 rounded-sm ${t.bar}`} />{t.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
