import { useState } from 'react'
import { Users, Layers, Plus, Pencil, Archive, ArchiveRestore, UserX, UserCheck, X, AlertTriangle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  usePersonasDepto, useAreasDepto, usePendientesDe, useDesactivarPersona, useReactivarPersona,
  useCrearArea, useRenombrarArea, useArchivarArea, mensajeDeError,
} from '../hooks/useAdministracion'

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`
const campo = 'w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-green-500'

function Cargando() {
  return (
    <div className="flex justify-center py-10">
      <div className="w-6 h-6 border-2 border-green-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

function Tarjeta({ icono, titulo, detalle, children }) {
  return (
    <section className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-800">
        {icono}
        <div>
          <h2 className="text-white font-semibold text-sm">{titulo}</h2>
          <p className="text-xs text-gray-500">{detalle}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

function DesactivarModal({ persona, candidatos, onClose, onListo }) {
  const { data: pend, isLoading, error: errorPend } = usePendientesDe(persona.id)
  const desactivar = useDesactivarPersona()
  const [reemplazo, setReemplazo] = useState('')

  const hayQueTraspasar = !!pend && (pend.tareas > 0 || pend.plantillas > 0)
  const error = errorPend ?? desactivar.error

  async function confirmar() {
    try {
      const r = await desactivar.mutateAsync({ id: persona.id, reemplazo })
      const partes = [`${persona.nombre} quedó sin acceso a la app.`]
      if (r?.tareas || r?.plantillas) {
        const quien = candidatos.find(c => c.id === reemplazo)?.nombre
        partes.push(`${quien} recibió ${plural(r.tareas, 'tarea', 'tareas')} y ${plural(r.plantillas, 'plantilla', 'plantillas')}.`)
      }
      if (r?.acceso_bloqueado === false) {
        partes[0] = `${persona.nombre} quedó sin acceso desde la app, pero su cuenta sigue habilitada en Supabase: bloquéala en Authentication → Users.`
      }
      onListo(partes.join(' '))
      onClose()
    } catch { /* el error se muestra abajo */ }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-end sm:items-center justify-center z-50 sm:px-4" onClick={onClose}>
      <div className="bg-gray-900 border border-gray-700 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md p-5 space-y-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className="p-2 bg-red-950 rounded-xl"><UserX className="w-5 h-5 text-red-400" /></div>
          <div className="flex-1">
            <h3 className="text-white font-semibold">Desactivar a {persona.nombre}</h3>
            <p className="text-xs text-gray-500">No podrá entrar a la app. Su historial se conserva y puedes reactivar su cuenta cuando quieras.</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" className="text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
        </div>

        {isLoading && <Cargando />}

        {pend && !hayQueTraspasar && <p className="text-sm text-gray-300">No tiene tareas pendientes ni plantillas por traspasar.</p>}

        {hayQueTraspasar && (
          <div className="space-y-2">
            <p className="text-sm text-gray-300">
              Tiene a cargo <b className="text-white">{plural(pend.tareas, 'tarea pendiente', 'tareas pendientes')}</b> y{' '}
              <b className="text-white">{plural(pend.plantillas, 'plantilla', 'plantillas')}</b> que crean tareas cada mes.
            </p>
            {pend.otros_deptos > 0 && (
              <p className="text-xs text-amber-400">Incluye {plural(pend.otros_deptos, 'tarea', 'tareas')} de otros departamentos.</p>
            )}
            <label className="block text-xs text-gray-400 space-y-1">
              <span>¿Quién las recibe?</span>
              <select value={reemplazo} onChange={e => setReemplazo(e.target.value)} className={campo}>
                <option value="">Elegir persona…</option>
                {candidatos.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
            </label>
          </div>
        )}

        {pend?.entregables > 0 && (
          <p className="flex items-start gap-1.5 text-xs text-amber-400 bg-amber-950/40 rounded-lg px-3 py-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            Figura en {plural(pend.entregables, 'entregable sin terminar', 'entregables sin terminar')} del Plan Operativo. Eso no se traspasa solo: cámbialo ahí.
          </p>
        )}

        {error && <p role="alert" className="text-sm text-red-400">{mensajeDeError(error)}</p>}

        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-400 hover:text-white">Cancelar</button>
          <button onClick={confirmar} disabled={!pend || (hayQueTraspasar && !reemplazo) || desactivar.isPending}
            className="bg-red-700 hover:bg-red-600 disabled:opacity-40 text-white text-sm font-medium px-4 py-2 rounded-lg transition">
            {desactivar.isPending ? 'Desactivando…' : hayQueTraspasar ? 'Traspasar y desactivar' : 'Desactivar'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Personas({ departamento, miId, avisar }) {
  const { data: personas = [], isLoading, error } = usePersonasDepto(departamento)
  const reactivar = useReactivarPersona()
  const [desactivando, setDesactivando] = useState(null)
  const activas = personas.filter(p => p.activo !== false)

  return (
    <Tarjeta icono={<Users className="w-4 h-4 text-green-400" />} titulo="Personas" detalle={plural(activas.length, 'activa', 'activas')}>
      {isLoading ? <Cargando /> : error ? <p className="p-5 text-sm text-red-400">{mensajeDeError(error)}</p> : (
        <ul className="divide-y divide-gray-800">
          {[...activas, ...personas.filter(p => p.activo === false)].map(p => {
            const inactiva = p.activo === false
            return (
              <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                <div className={`flex-1 min-w-0 ${inactiva ? 'opacity-50' : ''}`}>
                  <p className="text-sm text-white truncate">
                    {p.nombre}
                    {p.id === miId && <span className="text-gray-500"> (tú)</span>}
                    {p.rol === 'admin' && <span className="ml-2 text-[11px] text-blue-300">Jefatura</span>}
                    {inactiva && <span className="ml-2 text-[11px] text-gray-400">Inactiva</span>}
                  </p>
                  {p.cargo && <p className="text-xs text-gray-500 truncate">{p.cargo}</p>}
                </div>
                {p.rol === 'usuario' && (inactiva ? (
                  <button disabled={reactivar.isPending}
                    onClick={() => reactivar.mutate(p.id, {
                      onSuccess: () => avisar(`${p.nombre} puede volver a entrar. Sus tareas anteriores siguen con quien las recibió.`),
                      onError: e => avisar(mensajeDeError(e), true),
                    })}
                    className="flex items-center gap-1.5 text-xs text-green-400 hover:bg-green-950/40 px-2.5 py-1.5 rounded-lg disabled:opacity-40">
                    <UserCheck className="w-3.5 h-3.5" /> Reactivar
                  </button>
                ) : (
                  <button onClick={() => setDesactivando(p)}
                    className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-red-400 hover:bg-red-950/40 px-2.5 py-1.5 rounded-lg">
                    <UserX className="w-3.5 h-3.5" /> Desactivar
                  </button>
                ))}
              </li>
            )
          })}
        </ul>
      )}
      {desactivando && (
        <DesactivarModal persona={desactivando} candidatos={activas.filter(p => p.id !== desactivando.id)}
          onClose={() => setDesactivando(null)} onListo={avisar} />
      )}
    </Tarjeta>
  )
}

function Areas({ departamento, avisar }) {
  const { data: areas = [], isLoading, error } = useAreasDepto(departamento)
  const crear     = useCrearArea()
  const renombrar = useRenombrarArea()
  const archivar  = useArchivarArea()
  const [nueva, setNueva]         = useState('')
  const [editando, setEditando]   = useState(null)   // { id, nombre }
  const falla = e => avisar(mensajeDeError(e), true)

  function handleCrear(e) {
    e.preventDefault()
    if (!nueva.trim()) return
    crear.mutate(nueva, { onSuccess: () => { avisar(`Área "${nueva.trim()}" creada`); setNueva('') }, onError: falla })
  }

  function handleRenombrar(e) {
    e.preventDefault()
    const original = areas.find(a => a.id === editando.id)?.nombre
    if (!editando.nombre.trim() || editando.nombre.trim() === original) { setEditando(null); return }
    renombrar.mutate(editando, {
      onSuccess: n => { avisar(`Área renombrada, con ${plural(n ?? 0, 'tarea actualizada', 'tareas actualizadas')}`); setEditando(null) },
      onError: falla,
    })
  }

  return (
    <Tarjeta icono={<Layers className="w-4 h-4 text-sky-400" />} titulo="Áreas" detalle="Renombrar conserva todo el historial">
      <form onSubmit={handleCrear} className="flex gap-2 px-5 py-3 border-b border-gray-800">
        <input value={nueva} onChange={e => setNueva(e.target.value)} placeholder="Nombre de la nueva área" aria-label="Nueva área" className={campo} />
        <button disabled={!nueva.trim() || crear.isPending}
          className="flex items-center gap-1 bg-green-700 hover:bg-green-600 disabled:opacity-40 text-white text-sm px-3 rounded-lg shrink-0">
          <Plus className="w-4 h-4" /> Agregar
        </button>
      </form>
      {isLoading ? <Cargando /> : error ? <p className="p-5 text-sm text-red-400">{mensajeDeError(error)}</p> : (
        <ul className="divide-y divide-gray-800">
          {areas.length === 0 && <li className="px-5 py-6 text-sm text-gray-500 text-center">Todavía no hay áreas</li>}
          {[...areas.filter(a => a.activo !== false), ...areas.filter(a => a.activo === false)].map(a => {
            const archivada = a.activo === false
            if (editando?.id === a.id) {
              return (
                <li key={a.id} className="px-5 py-2.5">
                  <form onSubmit={handleRenombrar} className="flex gap-2">
                    <input autoFocus value={editando.nombre} aria-label="Nuevo nombre" onChange={e => setEditando({ ...editando, nombre: e.target.value })} className={campo} />
                    <button disabled={renombrar.isPending} className="text-sm text-green-400 hover:text-green-300 px-2 disabled:opacity-40">Guardar</button>
                    <button type="button" onClick={() => setEditando(null)} className="text-sm text-gray-500 hover:text-white px-1">Cancelar</button>
                  </form>
                </li>
              )
            }
            return (
              <li key={a.id} className="flex items-center gap-1 px-5 py-2.5">
                <p className={`flex-1 min-w-0 truncate text-sm text-white ${archivada ? 'opacity-50' : ''}`}>
                  {a.nombre}{archivada && <span className="ml-2 text-[11px] text-gray-400">Archivada</span>}
                </p>
                <button onClick={() => setEditando({ id: a.id, nombre: a.nombre })} title="Renombrar" aria-label={`Renombrar ${a.nombre}`}
                  className="p-2 rounded-lg text-gray-500 hover:text-blue-400 hover:bg-gray-800"><Pencil className="w-3.5 h-3.5" /></button>
                <button disabled={archivar.isPending} title={archivada ? 'Restaurar' : 'Archivar: deja de ofrecerse en tareas nuevas'}
                  aria-label={`${archivada ? 'Restaurar' : 'Archivar'} ${a.nombre}`}
                  onClick={() => archivar.mutate({ id: a.id, archivar: !archivada }, {
                    onSuccess: () => avisar(archivada ? `"${a.nombre}" está disponible otra vez` : `"${a.nombre}" archivada: no se ofrece en tareas nuevas`),
                    onError: falla,
                  })}
                  className="p-2 rounded-lg text-gray-500 hover:text-amber-400 hover:bg-gray-800 disabled:opacity-40">
                  {archivada ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Tarjeta>
  )
}

export default function Administrar() {
  const { profile } = useAuth()
  const [aviso, setAviso] = useState(null)   // { texto, error }
  const avisar = (texto, error = false) => setAviso({ texto, error })

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-2 h-8 bg-green-500 rounded-full" />
        <div>
          <h1 className="text-2xl font-bold text-white">Administrar</h1>
          <p className="text-gray-400 text-sm">Departamento {profile?.departamento}</p>
        </div>
      </div>

      {aviso && (
        <div role="status" className={`flex items-start gap-3 rounded-xl px-4 py-3 mb-5 text-sm border
          ${aviso.error ? 'bg-red-950/60 border-red-800 text-red-200' : 'bg-green-950/60 border-green-800 text-green-200'}`}>
          <p className="flex-1">{aviso.texto}</p>
          <button onClick={() => setAviso(null)} aria-label="Cerrar aviso" className="opacity-60 hover:opacity-100"><X className="w-4 h-4" /></button>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-5 items-start">
        <Personas departamento={profile?.departamento} miId={profile?.id} avisar={avisar} />
        <Areas departamento={profile?.departamento} avisar={avisar} />
      </div>
    </div>
  )
}
