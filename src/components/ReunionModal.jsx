import { useMemo, useState } from 'react'
import { X, Users, Trash2, Search, Check } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  useGuardarReunion, useEliminarReunion, usePersonasActivas, puedeEditarReunion,
} from '../hooks/useReuniones'
import { esHabil, fechaCorta, fechaStr, horaAMin, minAHora, parseFecha, sumarDias } from '../lib/bloquesHorarios'

const DURACIONES = [15, 30, 45, 60, 90, 120, 180, 240]
const MAX_REPETICIONES = 60

// Fechas de una reunión semanal; se salta los feriados (salvo la primera)
function fechasSemanales(desde, hasta) {
  const fechas = [desde]
  const fin = parseFecha(hasta)
  for (let d = sumarDias(parseFecha(desde), 7); d <= fin && fechas.length < MAX_REPETICIONES; d = sumarDias(d, 7)) {
    const finde = d.getDay() === 0 || d.getDay() === 6
    if (finde || esHabil(d)) fechas.push(fechaStr(d))
  }
  return fechas
}

const campo = 'w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-teal-500 disabled:opacity-70 [color-scheme:dark]'

// reunion: la existente (ver / editar) o null para crear
// inicial: { fecha, hora_inicio, responsable_id } valores al crear
export default function ReunionModal({ reunion = null, inicial = {}, departamento, onClose, onListo }) {
  const { profile } = useAuth()
  const { data: personas = [], isLoading: cargandoPersonas } = usePersonasActivas()
  const guardar  = useGuardarReunion()
  const eliminar = useEliminarReunion()
  const editable = !reunion || puedeEditarReunion(reunion, profile)

  const [titulo, setTitulo]           = useState(reunion?.titulo ?? '')
  const [descripcion, setDescripcion] = useState(reunion?.descripcion ?? '')
  const [fecha, setFecha]             = useState(reunion?.fecha ?? inicial.fecha ?? '')
  const [hora, setHora]               = useState((reunion?.hora_inicio ?? (inicial.hora_inicio || '09:00')).slice(0, 5))
  const [duracion, setDuracion]       = useState(reunion?.duracion_min ?? 60)
  const [elegidos, setElegidos]       = useState(() => reunion
    ? (reunion.reunion_participantes ?? []).map(p => p.user_id)
    : [...new Set([profile?.id, inicial.responsable_id].filter(Boolean))])
  const [repetir, setRepetir]         = useState(false)
  const [hasta, setHasta]             = useState('')
  const [busqueda, setBusqueda]       = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [error, setError]             = useState('')

  const deptoPropio = departamento ?? profile?.departamento
  const nombres = useMemo(() => {
    const m = Object.fromEntries(personas.map(p => [p.id, p.nombre]))
    for (const p of reunion?.reunion_participantes ?? []) m[p.user_id] ??= p.users?.nombre
    return m
  }, [personas, reunion])

  // Primero la gente del mismo departamento
  const lista = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return personas
      .filter(p => !q || p.nombre?.toLowerCase().includes(q) || p.departamento?.toLowerCase().includes(q))
      .sort((a, b) => (b.departamento === deptoPropio) - (a.departamento === deptoPropio))
  }, [personas, busqueda, deptoPropio])

  const fechas = repetir && fecha && hasta >= fecha ? fechasSemanales(fecha, hasta) : [fecha]
  const ocupado = guardar.isPending || eliminar.isPending
  const duraciones = DURACIONES.includes(duracion) ? DURACIONES : [...DURACIONES, duracion].sort((a, b) => a - b)

  function alternar(id) {
    setElegidos(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  async function handleGuardar(e) {
    e.preventDefault()
    setError('')
    if (!titulo.trim())       return setError('Ponle un título a la reunión')
    if (!fecha || !hora)      return setError('Falta el día o la hora')
    if (!elegidos.length)     return setError('Agrega al menos un participante')
    if (repetir && (!hasta || hasta < fecha)) return setError('Elige hasta cuándo se repite')
    try {
      await guardar.mutateAsync({
        id: reunion?.id, titulo, descripcion, fechas, hora, duracion, departamento: deptoPropio, participantes: elegidos,
      })
      onListo?.(reunion ? 'Reunión actualizada' : fechas.length > 1 ? `${fechas.length} reuniones creadas` : 'Reunión creada')
      onClose()
    } catch (err) {
      setError(`No se pudo guardar: ${err.message ?? err}`)
    }
  }

  async function handleEliminar(siguientes) {
    setError('')
    try {
      await eliminar.mutateAsync({ reunion, siguientes })
      onListo?.(siguientes ? 'Reuniones eliminadas' : 'Reunión eliminada')
      onClose()
    } catch (err) {
      setError(`No se pudo eliminar: ${err.message ?? err}`)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-end sm:items-center justify-center z-[60] sm:px-4" onClick={onClose}>
      <form onSubmit={handleGuardar} onClick={e => e.stopPropagation()}
        className="bg-gray-900 border border-gray-700 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md p-5 max-h-[92vh] overflow-y-auto scroll-dark space-y-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-teal-950 shrink-0"><Users className="w-4 h-4 text-teal-300" /></div>
          <div className="flex-1 min-w-0">
            <h3 className="text-white font-semibold">{reunion ? (editable ? 'Editar reunión' : reunion.titulo) : 'Nueva reunión'}</h3>
            <p className="text-xs text-gray-500">Ocupa tiempo en la agenda, no cuenta en el cumplimiento.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="text-gray-500 hover:text-white p-1"><X className="w-5 h-5" /></button>
        </div>

        {editable && (
          <label className="block text-xs text-gray-400 space-y-1">
            <span>Título</span>
            <input value={titulo} onChange={e => setTitulo(e.target.value)} maxLength={200} autoFocus={!reunion}
              placeholder="Ej: Comité de costos" className={campo} />
          </label>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <label className="block text-xs text-gray-400 space-y-1">
            <span>Día</span>
            <input type="date" value={fecha} disabled={!editable} onChange={e => setFecha(e.target.value)} className={campo} />
          </label>
          <label className="block text-xs text-gray-400 space-y-1">
            <span>Hora</span>
            <input type="time" value={hora} disabled={!editable} onChange={e => setHora(e.target.value)} className={campo} />
          </label>
          <label className="block text-xs text-gray-400 space-y-1">
            <span>Duración</span>
            <select value={duracion} disabled={!editable} onChange={e => setDuracion(Number(e.target.value))} className={campo}>
              {duraciones.map(m => <option key={m} value={m}>{m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`}</option>)}
            </select>
          </label>
        </div>
        {hora && (
          <p className="text-[11px] text-gray-500 tabular-nums">
            {fechaCorta(fecha)} · {hora}–{minAHora(Math.min(24 * 60 - 1, horaAMin(hora) + duracion))}
          </p>
        )}

        <div>
          <p className="text-xs text-gray-400 mb-1">Participantes ({elegidos.length})</p>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {elegidos.map(id => (
              <span key={id} className="flex items-center gap-1 bg-teal-950 text-teal-200 rounded-full pl-2.5 pr-1.5 py-0.5 text-xs">
                {nombres[id] ?? '…'}
                {editable
                  ? <button type="button" onClick={() => alternar(id)} aria-label={`Quitar a ${nombres[id] ?? 'participante'}`} className="text-teal-500 hover:text-white"><X className="w-3 h-3" /></button>
                  : <span className="w-1" />}
              </span>
            ))}
          </div>
          {editable && (
            <div className="border border-gray-700 rounded-lg overflow-hidden">
              <div className="flex items-center gap-2 bg-gray-800 px-3">
                <Search className="w-3.5 h-3.5 text-gray-500" />
                <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar por nombre o departamento"
                  className="flex-1 bg-transparent py-2 text-sm text-white focus:outline-none" />
              </div>
              <div className="max-h-36 overflow-y-auto scroll-dark">
                {lista.map(p => (
                  <button key={p.id} type="button" onClick={() => alternar(p.id)}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-sm text-gray-300 hover:bg-gray-800">
                    <Check className={`w-3.5 h-3.5 shrink-0 ${elegidos.includes(p.id) ? 'text-teal-400' : 'text-transparent'}`} />
                    <span className="truncate flex-1">{p.nombre}</span>
                    <span className="text-[11px] text-gray-600 shrink-0">{p.departamento}</span>
                  </button>
                ))}
                {!cargandoPersonas && lista.length === 0 && <p className="text-xs text-gray-600 px-3 py-2">Sin resultados</p>}
              </div>
            </div>
          )}
        </div>

        {(editable || descripcion) && (
          <label className="block text-xs text-gray-400 space-y-1">
            <span>Notas{editable && ' (opcional)'}</span>
            <textarea value={descripcion} disabled={!editable} onChange={e => setDescripcion(e.target.value)} rows={2} className={`${campo} resize-none`} />
          </label>
        )}

        {!reunion && (
          <div className="bg-gray-800/60 rounded-lg px-3 py-2 space-y-2">
            <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
              <input type="checkbox" checked={repetir} onChange={e => setRepetir(e.target.checked)} className="accent-teal-500" />
              Repetir todas las semanas
            </label>
            {repetir && (
              <label className="flex items-center gap-2 text-xs text-gray-400">
                <span className="shrink-0">Hasta el</span>
                <input type="date" value={hasta} min={fecha} onChange={e => setHasta(e.target.value)} className={campo} />
              </label>
            )}
            {repetir && hasta >= fecha && hasta && (
              <p className="text-[11px] text-gray-500">
                Se crearán {fechas.length} reuniones, sin contar feriados{fechas.length === MAX_REPETICIONES ? ' (es el máximo)' : ''}.
              </p>
            )}
          </div>
        )}
        {reunion?.serie_id && editable && (
          <p className="text-[11px] text-gray-500">Se repite cada semana. Los cambios se aplican solo a esta fecha.</p>
        )}

        {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}

        {confirmando ? (
          <div className="bg-red-950/40 border border-red-900 rounded-lg p-3 space-y-2">
            <p className="text-sm text-red-200">¿Eliminar esta reunión para todos los participantes?</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={ocupado} onClick={() => handleEliminar(false)}
                className="bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white text-xs font-medium px-3 py-2 rounded-lg">
                {reunion.serie_id ? 'Solo esta' : 'Eliminar'}
              </button>
              {reunion.serie_id && (
                <button type="button" disabled={ocupado} onClick={() => handleEliminar(true)}
                  className="bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white text-xs font-medium px-3 py-2 rounded-lg">
                  Esta y las siguientes
                </button>
              )}
              <button type="button" onClick={() => setConfirmando(false)} className="text-xs text-gray-400 hover:text-white px-3 py-2">Cancelar</button>
            </div>
          </div>
        ) : editable && (
          <div className="flex items-center gap-2 pt-1">
            {reunion && (
              <button type="button" onClick={() => setConfirmando(true)}
                className="flex items-center gap-1 text-xs text-red-400 hover:text-red-300 px-2 py-2 rounded-lg hover:bg-red-950/40">
                <Trash2 className="w-3.5 h-3.5" /> Eliminar
              </button>
            )}
            <button type="submit" disabled={ocupado}
              className="ml-auto bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white text-sm font-medium px-4 py-2 rounded-lg transition">
              {ocupado ? 'Guardando…' : reunion ? 'Guardar' : fechas.length > 1 ? `Crear ${fechas.length} reuniones` : 'Crear reunión'}
            </button>
          </div>
        )}
      </form>
    </div>
  )
}
