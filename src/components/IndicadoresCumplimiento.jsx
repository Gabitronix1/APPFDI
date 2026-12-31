import { AlertTriangle, RefreshCw, CalendarClock, Sparkles } from 'lucide-react'
import { calcularCumplimiento } from '../lib/cumplimiento'

function colorCumplimiento(pct) {
  if (pct === null) return { text: 'text-gray-500',  stroke: 'stroke-gray-500' }
  if (pct === 100)  return { text: 'text-green-400', stroke: 'stroke-green-500' }
  if (pct > 60)     return { text: 'text-amber-400', stroke: 'stroke-amber-500' }
  return                   { text: 'text-red-400',   stroke: 'stroke-red-500' }
}

const conPct = v => (v === null ? '—' : `${v}%`)

function Arco({ r, pct, className, style }) {
  const largo = 2 * Math.PI * r
  return (
    <>
      <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" style={{ stroke: 'var(--pista)' }} />
      {pct > 0 && (
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="6" strokeLinecap="round"
          strokeDasharray={`${(Math.min(100, pct) / 100) * largo} ${largo}`} transform="rotate(-90 32 32)"
          className={className} style={{ transition: 'stroke-dasharray 0.7s ease', ...style }} />
      )}
    </>
  )
}

// Anillo exterior = cumplimiento, interior = desempeño
function AnilloDoble({ stats }) {
  return (
    <svg viewBox="0 0 64 64" className="w-14 h-14 shrink-0" aria-hidden="true">
      <Arco r={28} pct={stats.cumplimiento} className={colorCumplimiento(stats.cumplimiento).stroke} />
      <Arco r={19.5} pct={stats.desempeno} style={{ stroke: 'var(--desempeno)' }} />
    </svg>
  )
}

export function TarjetaIndicador({ titulo, subtitulo, icono, tareas, onClick, activo = false, destacada = false }) {
  const s = calcularCumplimiento(tareas)
  const Etiqueta = onClick ? 'button' : 'div'
  return (
    <Etiqueta
      {...(onClick ? { type: 'button', onClick } : {})}
      className={`w-full text-left flex items-center gap-3 rounded-2xl border px-3.5 py-3 min-w-0 transition
        ${activo ? 'border-green-600 ring-1 ring-green-600' : destacada ? 'border-blue-800' : 'border-gray-800'}
        ${destacada ? 'bg-blue-950/40' : 'bg-gray-900'}
        ${onClick ? 'cursor-pointer hover:border-gray-600 hover:bg-gray-800/40' : ''}`}
    >
      <AnilloDoble stats={s} />
      <span className="flex-1 min-w-0 block">
        <span className="flex items-center gap-1.5 min-w-0">
          {icono}
          <span className="text-white text-[13px] font-semibold truncate">{titulo}</span>
          {subtitulo && <span className="text-gray-500 text-xs truncate shrink-[2]">{subtitulo}</span>}
          {s.alertas > 0 && (
            <span title={`${s.alertas} atrasadas o no completadas`}
              className="ml-auto shrink-0 flex items-center gap-1 rounded-full bg-red-900/50 text-red-300 text-[11px] font-semibold px-1.5 py-0.5">
              <AlertTriangle className="w-3 h-3" />{s.alertas}
            </span>
          )}
        </span>
        <span className="flex gap-4 mt-1">
          <span className="block">
            <span className={`block text-xl font-bold leading-tight tabular-nums ${colorCumplimiento(s.cumplimiento).text}`}>{conPct(s.cumplimiento)}</span>
            <span className="block text-[11px] text-gray-500">Cumplimiento</span>
          </span>
          <span className="block">
            <span className={`block text-xl font-bold leading-tight tabular-nums ${s.desempeno === null ? 'text-gray-500' : 'text-sky-400'}`}>{conPct(s.desempeno)}</span>
            <span className="block text-[11px] text-gray-500">Desempeño</span>
          </span>
          <span title="Terminadas de las que ya vencieron" className="block ml-auto self-end text-[11px] text-gray-500 tabular-nums whitespace-nowrap">
            {s.total ? `${s.terminadas}/${s.total}` : 'Nada vence aún'}
          </span>
        </span>
      </span>
    </Etiqueta>
  )
}

const COLUMNAS = {
  1: '',
  2: 'sm:grid-cols-2',
  3: 'md:grid-cols-3',
  4: 'sm:grid-cols-2 xl:grid-cols-4',
}

// Una sola fila: el departamento completo y cada tipo de tarea.
export default function IndicadoresCumplimiento({ tareas, departamento, tituloCiclo, tituloCierre, onClickGrupo }) {
  const grupos = [
    { id: 'cierre',      titulo: tituloCierre,  icono: <RefreshCw className="w-3.5 h-3.5 shrink-0 text-blue-400" />,
      tareas: tareas.filter(t => t.tipo === 'cierre') },
    { id: 'recurrentes', titulo: 'Recurrentes', icono: <CalendarClock className="w-3.5 h-3.5 shrink-0 text-purple-400" />,
      tareas: tareas.filter(t => t.tipo === 'recurrente_mes') },
    { id: 'puntuales',   titulo: 'Puntuales',   icono: <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-400" />,
      tareas: tareas.filter(t => t.tipo === 'puntual' || (!t.tipo && !t.template_id)) },
  ].filter(g => g.tareas.length > 0)

  return (
    <div className={`grid grid-cols-1 gap-3 ${COLUMNAS[grupos.length + 1]}`}>
      <TarjetaIndicador destacada titulo={departamento} subtitulo={tituloCiclo} tareas={tareas} />
      {grupos.map(g => (
        <TarjetaIndicador key={g.id} titulo={g.titulo} icono={g.icono} tareas={g.tareas}
          onClick={() => onClickGrupo(g.id, g.tareas, g.titulo)} />
      ))}
    </div>
  )
}
