import { useEffect } from 'react'
import { CheckCircle2, CalendarClock, Eye, X } from 'lucide-react'
import { duracionDe, fechaBloque, fechaCorta, formatDur, inicioBloque, minAHora, tieneHorario } from '../lib/bloquesHorarios'

const ANCHO = 256

// Menú pequeño: en pantallas grandes aparece junto al click; en el celular,
// pegado abajo.
//
//   punto:    { x, y } posición del click (coordenadas de la ventana)
//   opciones: [{ label, icon, color, accion }]
export function MenuFlotante({ punto, titulo, lineas = [], opciones, onCerrar }) {
  useEffect(() => {
    const alPresionar = e => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  }, [onCerrar])

  const enCelular = window.innerWidth < 640
  const alto   = 75 + lineas.length * 18 + opciones.length * 38
  const estilo = enCelular ? undefined : {
    width: ANCHO,
    left: Math.max(8, Math.min(punto.x, window.innerWidth - ANCHO - 8)),
    top:  Math.max(8, Math.min(punto.y, window.innerHeight - alto - 8)),
  }

  return (
    <div className={`fixed inset-0 z-[60] ${enCelular ? 'bg-black/60' : ''}`} onClick={onCerrar}>
      <div role="menu" aria-label={titulo}
        onClick={e => e.stopPropagation()}
        style={estilo}
        className={`fixed bg-gray-900 border border-gray-700 shadow-2xl
          ${enCelular ? 'inset-x-0 bottom-0 rounded-t-2xl p-3 pb-6' : 'rounded-xl p-1.5'}`}>
        <div className="flex items-start gap-2 px-2.5 pt-1.5 pb-2 mb-1 border-b border-gray-800">
          <div className="min-w-0 flex-1">
            <p className="text-white text-sm font-medium leading-snug line-clamp-2">{titulo}</p>
            {lineas.map(l => <p key={l} className="text-[11px] text-gray-500 mt-0.5">{l}</p>)}
          </div>
          <button onClick={onCerrar} aria-label="Cerrar" className="text-gray-500 hover:text-white p-0.5"><X className="w-4 h-4" /></button>
        </div>
        {opciones.map(op => {
          const Icono = op.icon
          return (
            <button key={op.label} role="menuitem" onClick={op.accion}
              className="w-full flex items-center gap-2.5 px-2.5 py-2.5 sm:py-2 rounded-lg text-sm text-gray-200 hover:bg-gray-800 hover:text-white transition">
              <Icono className={`w-4 h-4 ${op.color}`} /> {op.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// Menú que se abre al hacer click en una tarea de la agenda
export default function MenuBloque({ tarea, punto, onCompletar, onMover, onVerDetalle, onCerrar }) {
  const inicio = inicioBloque(tarea)
  const hora   = tieneHorario(tarea)
    ? `${minAHora(inicio)}–${minAHora(inicio + duracionDe(tarea))}`
    : `sin hora · ${formatDur(duracionDe(tarea))}`

  return (
    <MenuFlotante punto={punto} onCerrar={onCerrar}
      titulo={tarea.nombre_tarea}
      lineas={[`${fechaCorta(fechaBloque(tarea))} · ${hora}`, `Vence ${fechaCorta(tarea.fecha_termino)}`]}
      opciones={[
        onCompletar  && { label: 'Completar',   icon: CheckCircle2,  color: 'text-green-400', accion: onCompletar },
        onMover      && { label: 'Mover',       icon: CalendarClock, color: 'text-blue-400',  accion: onMover },
        onVerDetalle && { label: 'Ver detalle', icon: Eye,           color: 'text-gray-400',  accion: onVerDetalle },
      ].filter(Boolean)} />
  )
}
