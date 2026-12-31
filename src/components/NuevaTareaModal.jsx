import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { X, Plus, RefreshCw, Sparkles, CalendarClock, Clock, Trash2, Link2 } from 'lucide-react'
import { getFeriadosDelAnio, ajustarAlDiaHabilSiguiente, getNesimoHabilDelMes } from '../lib/feriados'

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
               'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

const DIAS_SEMANA = ['Lunes','Martes','Miércoles','Jueves','Viernes']

const DURACIONES_RAPIDAS = [
  { label: '30m', value: 30  },
  { label: '1h',  value: 60  },
  { label: '2h',  value: 120 },
  { label: '4h',  value: 240 },
  { label: '6h',  value: 360 },
  { label: '8h',  value: 480 },
]

function generarUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16)
  })
}

function calcularFechasSemanales(diaSemana, mes, anio, feriados, desdeHoy = false) {
  const jsDay = parseInt(diaSemana) + 1
  const fechas = []
  const diasEnMes = new Date(anio, mes, 0).getDate()
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  for (let d = 1; d <= diasEnMes; d++) {
    const fecha = new Date(anio, mes - 1, d, 12, 0, 0)
    if (fecha.getDay() === jsDay) {
      if (!desdeHoy || fecha >= hoy) fechas.push(fecha)
    }
  }
  return fechas
}

function calcularFechasQuincenales(dia1, dia2, mes, anio, feriados, desdeHoy = false) {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const d1 = parseInt(dia1)
  const d2 = parseInt(dia2)
  if (isNaN(d1) || isNaN(d2)) return []

  const termino1 = ajustarAlDiaHabilSiguiente(new Date(anio, mes - 1, d1, 12, 0, 0), feriados)
  const termino2 = ajustarAlDiaHabilSiguiente(new Date(anio, mes - 1, d2, 12, 0, 0), feriados)

  const inicio1 = new Date(anio, mes - 1, 1, 12, 0, 0)
  const inicio2 = new Date(termino1)
  inicio2.setDate(inicio2.getDate() + 1)

  return [
    { inicio: inicio1, termino: termino1 },
    { inicio: inicio2, termino: termino2 },
  ].filter(f => !desdeHoy || f.termino >= hoy)
}

function fechaStr(fecha) {
  return `${fecha.getFullYear()}-${String(fecha.getMonth()+1).padStart(2,'0')}-${String(fecha.getDate()).padStart(2,'0')}`
}

// inicial (opcional): valores para prellenar el formulario, p. ej. al crear
// la tarea desde un bloque del calendario.
//   { fecha: 'YYYY-MM-DD', hora_inicio: 'HH:MM', responsable_id, responsable_nombre }
export default function NuevaTareaModal({ cicloSeleccionado, onClose, onCreada, departamentoForzado, inicial = null }) {
  const { user, profile, esSubgerente, deptosAsignados } = useAuth()

  const deptoActivo     = departamentoForzado ?? profile?.departamento
  const esUsuario       = profile?.rol === 'usuario'
  const esAdminOGerente = profile?.rol === 'admin' ||
                          profile?.rol === 'gerente' ||
                          profile?.rol === 'subgerente'

  const [form, setForm] = useState({
    nombre_tarea:          '',
    area:                  '',
    tipo:                  'puntual',
    frecuencia:            'mensual',
    dias_semana:           [0],
    dia_quincena_1:        1,
    dia_quincena_2:        16,
    condicion:             'dia_real',
    fecha_inicio:          inicial?.fecha ?? '',
    fecha_termino:         inicial?.fecha ?? '',
    responsable_id:        esUsuario ? user.id : (inicial?.responsable_id ?? ''),
    observaciones:         '',
    dia_habil_fijo:        false,
    dia_habil_num:         '',
    duracion_estimada_min: 60,
    hora_inicio:           inicial?.hora_inicio ?? '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState('')

  // Estado local para el selector híbrido de duración
  const [durHoras,   setDurHoras]   = useState(1)
  const [durMinutos, setDurMinutos] = useState(0)

  const [nuevaArea, setNuevaArea]             = useState(false)
  const [nuevaAreaNombre, setNuevaAreaNombre] = useState('')
  const queryClient = useQueryClient()

  const { data: usuarios = [] } = useQuery({
    queryKey: ['usuarios-depto', deptoActivo, esSubgerente, deptosAsignados],
    enabled: esAdminOGerente,
    queryFn: async () => {
      let query = supabase
        .from('users')
        .select('id, nombre, cargo, departamento')
        .eq('activo', true)
      if (esSubgerente && deptosAsignados.length > 0) {
        query = query.in('departamento', deptosAsignados)
      } else {
        query = query.eq('departamento', deptoActivo)
      }
      const { data, error } = await query.order('nombre')
      if (error) throw error
      return data ?? []
    }
  })

  // Si se abrió desde la agenda de una persona, preseleccionarla como responsable
  useEffect(() => {
    if (esUsuario || form.responsable_id || !inicial?.responsable_nombre) return
    const u = usuarios.find(x => x.nombre === inicial.responsable_nombre)
    if (u) setForm(prev => ({ ...prev, responsable_id: u.id }))
  }, [usuarios, inicial?.responsable_nombre])

  const { data: departamentosDisponibles = [] } = useQuery({
    queryKey: ['departamentos-deps'],
    queryFn: async () => {
      const { data } = await supabase
        .from('users')
        .select('departamento')
        .eq('activo', true)
      const unicos = [...new Set((data ?? []).map(u => u.departamento).filter(Boolean))].sort()
      return unicos
    }
  })

  const { data: areas = [] } = useQuery({
    queryKey: ['areas', deptoActivo],
    queryFn: async () => {
      const { data } = await supabase
        .from('areas')
        .select('id, nombre')
        .eq('departamento', deptoActivo)
        .eq('activo', true)
        .order('nombre')
      return data ?? []
    }
  })

  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const esCicloActivo  = cicloSeleccionado?.estado === 'activo'
  const mesCiclo       = cicloSeleccionado?.mes
  const anioCiclo      = cicloSeleccionado?.anio

  const feriadosCiclo     = getFeriadosDelAnio(anioCiclo)
  const feriadosAntCiclo  = getFeriadosDelAnio(anioCiclo - 1)
  const feriadosCombCiclo = new Set([...feriadosCiclo, ...feriadosAntCiclo])
  const nombreMesCiclo    = `${MESES[mesCiclo - 1]} ${anioCiclo}`

  useEffect(() => {
    if (!form.dia_habil_fijo || !form.dia_habil_num) return
    if (form.frecuencia !== 'mensual' && form.tipo !== 'cierre') return
    const num = parseInt(form.dia_habil_num)
    if (isNaN(num) || num < 1 || num > 31) return

    const feriados     = getFeriadosDelAnio(anioCiclo)
    const feriadosAnt  = getFeriadosDelAnio(anioCiclo - 1)
    const feriadosComb = new Set([...feriados, ...feriadosAnt])

    try {
      const fecha = getNesimoHabilDelMes(mesCiclo, anioCiclo, num, feriadosComb)
      setForm(prev => ({ ...prev, fecha_termino: fechaStr(fecha), condicion: 'habil' }))
    } catch (e) {}
  }, [form.dia_habil_fijo, form.dia_habil_num, form.frecuencia, form.tipo])

  function handleChange(e) {
    const { name, value, type, checked } = e.target
    setForm(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }))
  }

  const fechasSemanales = form.tipo === 'recurrente_mes' && form.frecuencia === 'semanal'
    ? form.dias_semana
        .flatMap(dia => calcularFechasSemanales(dia, mesCiclo, anioCiclo, feriadosCombCiclo, esCicloActivo))
        .sort((a, b) => a - b)
    : []

  const fechasQuincenales = form.tipo === 'recurrente_mes' && form.frecuencia === 'quincenal'
    ? calcularFechasQuincenales(
        form.dia_quincena_1, form.dia_quincena_2,
        mesCiclo, anioCiclo, feriadosCombCiclo, esCicloActivo
      )
    : []

  // ── DEPENDENCIAS ───────────────────────────────────────────────
  const mostrarDeps = form.tipo === 'cierre' || form.tipo === 'recurrente_mes'

  const [dependencias,       setDependencias]       = useState([])
  const [mostrarFormDep,     setMostrarFormDep]     = useState(false)
  const [deptoFormDep,       setDeptoFormDep]       = useState('')
  const [templateFormDep,    setTemplateFormDep]    = useState('')
  const [descripcionFormDep, setDescripcionFormDep] = useState('')
  const [errorDep,           setErrorDep]           = useState('')
  const [plantillasDepto,    setPlantillasDepto]    = useState([])

  useEffect(() => {
    if (!deptoFormDep) { setPlantillasDepto([]); return }
    supabase
      .from('task_templates')
      .select('id, nombre_tarea')
      .eq('departamento', deptoFormDep)
      .eq('activo', true)
      .order('nombre_tarea')
      .then(({ data }) => setPlantillasDepto(data ?? []))
  }, [deptoFormDep])

  async function detectarCicloDep(dependsOnId, visitados = new Set()) {
    if (visitados.has(dependsOnId)) return true
    visitados.add(dependsOnId)
    const { data } = await supabase
      .from('template_dependencies')
      .select('depends_on_template_id')
      .eq('template_id', dependsOnId)
      .eq('activo', true)
    for (const dep of (data ?? [])) {
      if (await detectarCicloDep(dep.depends_on_template_id, visitados))
        return true
    }
    return false
  }

  async function handleAgregarDep() {
    setErrorDep('')
    if (!templateFormDep) {
      setErrorDep('Seleccionar una plantilla')
      return
    }
    if (dependencias.some(d => d.depends_on.id === templateFormDep)) {
      setErrorDep('Esta dependencia ya existe')
      return
    }
    const ciclo = await detectarCicloDep(templateFormDep)
    if (ciclo) {
      setErrorDep('⚠️ No se puede agregar: crearía una dependencia circular')
      return
    }
    const plantilla = plantillasDepto.find(p => p.id === templateFormDep)
    setDependencias(prev => [...prev, {
      id:          `nueva-${Date.now()}-${Math.random()}`,
      descripcion: descripcionFormDep.trim() || null,
      depends_on:  {
        id:           templateFormDep,
        nombre_tarea: plantilla?.nombre_tarea ?? '',
        departamento: deptoFormDep,
      },
    }])
    setMostrarFormDep(false)
    setDeptoFormDep('')
    setTemplateFormDep('')
    setDescripcionFormDep('')
  }

  function handleEliminarDep(id) {
    setDependencias(prev => prev.filter(d => d.id !== id))
  }

  async function crearDependenciasParaNuevaPlantilla(templateId) {
    if (dependencias.length === 0) return

    const { data: cicloAct } = await supabase
      .from('monthly_cycles')
      .select('id')
      .eq('estado', 'activo')
      .eq('departamento', deptoActivo)
      .maybeSingle()
    const cicloActivoId = cicloAct?.id ?? null

    for (const dep of dependencias) {
      const { data: tplDep, error: errTplDep } = await supabase
        .from('template_dependencies')
        .insert({
          template_id:            templateId,
          depends_on_template_id: dep.depends_on.id,
          tipo:                   'referencia',
          descripcion:            dep.descripcion ?? null,
          activo:                 true,
        })
        .select()
        .single()
      if (errTplDep) continue

      if (cicloActivoId && tplDep) {
        const { data: tareasOrigen } = await supabase
          .from('tasks').select('id')
          .eq('ciclo_id', cicloActivoId)
          .eq('template_id', templateId)
        const { data: tareasDestino } = await supabase
          .from('tasks').select('id, ciclo_id')
          .eq('template_id', dep.depends_on.id)
          .in('ciclo_id', (
            await supabase
              .from('monthly_cycles')
              .select('id')
              .eq('estado', 'activo')
              .then(({ data }) => data?.map(c => c.id) ?? [])
          ))
          .limit(1)
        if (tareasOrigen?.length && tareasDestino?.length) {
          await supabase.from('task_dependencies').insert({
            task_id:         tareasOrigen[0].id,
            depends_on_id:   tareasDestino[0].id,
            tipo:            'referencia',
            template_dep_id: tplDep.id,
          })
        }
      }
    }
  }
  // ───────────────────────────────────────────────────────────────

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.nombre_tarea.trim()) { setError('El nombre es obligatorio'); return }
    if (!form.responsable_id)      { setError('Asigna un responsable'); return }
    if (form.tipo !== 'recurrente_mes' || form.frecuencia === 'mensual') {
      if (!form.fecha_termino) { setError('La fecha de término es obligatoria'); return }
    }
    if (form.dia_habil_fijo && !form.dia_habil_num) { setError('Ingresa el número de día hábil'); return }

    setLoading(true)
    setError('')

    const duracion = parseInt(form.duracion_estimada_min) || 60
    const bloque   = form.hora_inicio ? { hora_inicio: form.hora_inicio } : {}

    try {
      let tareaCreada = null
      const esRecurrenteMultiple = form.tipo === 'recurrente_mes' &&
        (form.frecuencia === 'semanal' || form.frecuencia === 'quincenal')

      if (esRecurrenteMultiple) {
        const serieId = generarUUID()
        const fechas  = form.frecuencia === 'semanal' ? fechasSemanales : fechasQuincenales

        if (fechas.length === 0) {
          setError('No se pudieron calcular las fechas — todas ya pasaron')
          setLoading(false)
          return
        }

        // 1. Crear plantilla primero para obtener su id
        const { data: plantilla, error: errPlant } = await supabase
          .from('task_templates')
          .insert({
            nombre_tarea:          form.nombre_tarea.trim(),
            area:                  form.area || 'General',
            departamento:          deptoActivo,
            condicion:             'habil',
            dia_del_mes:           form.frecuencia === 'semanal'
                                     ? form.dias_semana[0] + 1      // primer día, 1-5 (getDay Mon-Fri)
                                     : parseInt(form.dia_quincena_1),
            dia_del_mes_2:         form.frecuencia === 'quincenal'
                                     ? parseInt(form.dia_quincena_2)
                                     : null,
            dias_semana:           form.frecuencia === 'semanal'
                                     ? form.dias_semana.map(d => d + 1)  // todos los días, 1-5
                                     : null,
            responsable_id:        form.responsable_id,
            tipo:                  'recurrente_mes',
            frecuencia:            form.frecuencia,
            activo:                true,
            duracion_estimada_min: duracion,
            ...bloque,
          })
          .select()
          .single()
        if (errPlant) throw errPlant

        // 2. Crear tareas con template_id
        const tareas = fechas.map(f => ({
          ciclo_id:              cicloSeleccionado.id,
          template_id:           plantilla.id,
          responsable_id:        form.responsable_id,
          nombre_tarea:          form.nombre_tarea.trim(),
          area:                  form.area || 'General',
          departamento:          deptoActivo,
          condicion:             'habil',
          fecha_inicio:          form.frecuencia === 'quincenal' ? fechaStr(f.inicio) : fechaStr(f),
          fecha_termino:         form.frecuencia === 'quincenal' ? fechaStr(f.termino) : fechaStr(f),
          estado:                'pendiente',
          observaciones:         form.observaciones.trim() || null,
          tipo_tarea:            'adicional',
          tipo:                  'recurrente_mes',
          frecuencia:            form.frecuencia,
          serie_id:              serieId,
          mes_calendario:        mesCiclo,
          anio_calendario:       anioCiclo,
          duracion_estimada_min: duracion,
          ...bloque,
        }))

        const { data: tareasCreadas, error: errTareas } = await supabase
          .from('tasks').insert(tareas).select()
        if (errTareas) throw errTareas

        await crearDependenciasParaNuevaPlantilla(plantilla.id)

        // Primera tarea de la serie (por fecha de término) para ofrecer agendar
        tareaCreada = [...(tareasCreadas ?? [])]
          .sort((a, b) => (a.fecha_termino ?? '').localeCompare(b.fecha_termino ?? ''))[0]
          ?? null

      } else {
        // Tarea única (cierre, puntual, recurrente mensual)
        let plantillaSimple = null

        // 1. Crear plantilla primero si es cierre o recurrente mensual
        if (form.tipo === 'cierre' || form.tipo === 'recurrente_mes') {
          const diaDelMes = form.dia_habil_fijo
            ? parseInt(form.dia_habil_num)
            : new Date(form.fecha_termino + 'T12:00:00').getDate()
          const { data: plantillaData } = await supabase
            .from('task_templates')
            .insert({
              nombre_tarea:          form.nombre_tarea.trim(),
              area:                  form.area || 'General',
              departamento:          deptoActivo,
              condicion:             form.dia_habil_fijo ? 'habil' : form.condicion,
              dia_del_mes:           diaDelMes,
              responsable_id:        form.responsable_id,
              tipo:                  form.tipo,
              frecuencia:            form.tipo === 'recurrente_mes' ? form.frecuencia : null,
              activo:                true,
              duracion_estimada_min: duracion,
              ...bloque,
            })
            .select()
            .single()
          plantillaSimple = plantillaData
        }

        // 2. Crear la tarea con template_id cuando existe
        const { data: tareaInsertada, error: errTarea } = await supabase.from('tasks').insert({
          ciclo_id:              cicloSeleccionado.id,
          responsable_id:        form.responsable_id,
          nombre_tarea:          form.nombre_tarea.trim(),
          area:                  form.area || 'General',
          departamento:          deptoActivo,
          condicion:             form.dia_habil_fijo ? 'habil' : form.condicion,
          fecha_inicio:          form.fecha_inicio || form.fecha_termino,
          fecha_termino:         form.fecha_termino,
          estado:                'pendiente',
          observaciones:         form.observaciones.trim() || null,
          tipo_tarea:            'adicional',
          tipo:                  form.tipo,
          frecuencia:            form.tipo === 'recurrente_mes' ? form.frecuencia : null,
          serie_id:              null,
          mes_calendario:        mesCiclo,
          anio_calendario:       anioCiclo,
          duracion_estimada_min: duracion,
          ...bloque,
          template_id:           plantillaSimple?.id ?? null,
        })
        .select()
        .single()
        if (errTarea) throw errTarea

        tareaCreada = tareaInsertada ?? null

        if (plantillaSimple) {
          await crearDependenciasParaNuevaPlantilla(plantillaSimple.id)
        }
      }

      onCreada(tareaCreada)
    } catch (err) {
      setError('Error al crear la tarea, intenta de nuevo')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/70 flex items-end sm:items-center justify-center z-50 px-0 sm:px-4">
      <div className="bg-gray-900 border border-gray-700 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg p-6 max-h-[90vh] overflow-y-auto scroll-dark">

        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-white font-semibold text-lg">Nueva tarea</h2>
            <p className="text-gray-400 text-sm">{nombreMesCiclo}</p>
            {inicial?.fecha && (
              <p className="text-xs text-green-400 mt-0.5 flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Desde el calendario · {inicial.fecha}{inicial.hora_inicio ? ` · ${inicial.hora_inicio}` : ''}
                {inicial.responsable_nombre ? ` · ${inicial.responsable_nombre}` : ''}
              </p>
            )}
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">

          {/* Nombre */}
          <div>
            <label className="block text-sm text-gray-400 mb-1">
              Nombre de la tarea <span className="text-red-400">*</span>
            </label>
            <input
              name="nombre_tarea" type="text" value={form.nombre_tarea} autoFocus={!!inicial}
              onChange={handleChange}
              placeholder="Ej: Revisión de contratos pendientes"
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5
                         text-white text-sm focus:outline-none focus:border-green-500"
            />
          </div>

          {/* Área */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-sm text-gray-400">Área</label>
              {profile?.rol === 'admin' && (
                <button
                  type="button"
                  onClick={() => setNuevaArea(v => !v)}
                  className="text-xs text-blue-400 hover:text-blue-300 transition"
                >
                  {nuevaArea ? 'Cancelar' : '+ Nueva área'}
                </button>
              )}
            </div>
            {nuevaArea ? (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={nuevaAreaNombre}
                  onChange={e => setNuevaAreaNombre(e.target.value)}
                  placeholder="Nombre del área..."
                  className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5
                             text-white text-sm focus:outline-none focus:border-green-500"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!nuevaAreaNombre.trim()) return
                    const { data } = await supabase
                      .from('areas')
                      .insert({ nombre: nuevaAreaNombre.trim(), departamento: deptoActivo })
                      .select().single()
                    if (data) {
                      setForm(prev => ({ ...prev, area: data.nombre }))
                      setNuevaArea(false)
                      setNuevaAreaNombre('')
                      queryClient.invalidateQueries({ queryKey: ['areas', deptoActivo] })
                    }
                  }}
                  className="px-3 py-2.5 bg-green-700 hover:bg-green-600 text-white text-sm
                             rounded-lg transition font-medium"
                >
                  Crear
                </button>
              </div>
            ) : (
              <select
                name="area" value={form.area} onChange={handleChange}
                className="w-full bg-gray-800 border border-gray-700 text-gray-300 rounded-lg
                           px-3 py-2.5 text-sm focus:outline-none focus:border-green-500"
              >
                <option value="">Seleccionar área...</option>
                {areas.map(a => (
                  <option key={a.id} value={a.nombre}>{a.nombre}</option>
                ))}
              </select>
            )}
          </div>

          {/* Tipo */}
          <div>
            <label className="block text-sm text-gray-400 mb-2">Tipo de tarea</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: 'cierre',         label: 'Cierre',     icono: <RefreshCw className="w-4 h-4" />,     color: 'blue'   },
                { value: 'recurrente_mes', label: 'Recurrente', icono: <CalendarClock className="w-4 h-4" />, color: 'purple' },
                { value: 'puntual',        label: 'Puntual',    icono: <Sparkles className="w-4 h-4" />,      color: 'amber'  },
              ].map(op => (
                <button
                  key={op.value} type="button"
                  onClick={() => setForm(prev => ({ ...prev, tipo: op.value }))}
                  className={`flex flex-col items-center gap-1.5 px-3 py-3 rounded-xl border text-xs font-medium transition
                    ${form.tipo === op.value
                      ? op.color === 'blue'   ? 'bg-blue-950/50 border-blue-600 text-blue-300'
                      : op.color === 'purple' ? 'bg-purple-950/50 border-purple-600 text-purple-300'
                      :                         'bg-amber-950/50 border-amber-600 text-amber-300'
                      : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600'}`}
                >
                  {op.icono}
                  {op.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-600 mt-1.5">
              {form.tipo === 'cierre'         && 'Tarea del proceso de cierre del mes anterior'}
              {form.tipo === 'recurrente_mes' && 'Se repite dentro del mes actual'}
              {form.tipo === 'puntual'        && 'Tarea específica de este mes, no se repite'}
            </p>
          </div>

          {/* Frecuencia */}
          {form.tipo === 'recurrente_mes' && (
            <div>
              <label className="block text-sm text-gray-400 mb-2">Frecuencia</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { value: 'mensual',   label: 'Mensual'   },
                  { value: 'quincenal', label: 'Quincenal' },
                  { value: 'semanal',   label: 'Semanal'   },
                ].map(op => (
                  <button
                    key={op.value} type="button"
                    onClick={() => setForm(prev => ({ ...prev, frecuencia: op.value }))}
                    className={`py-2 rounded-lg border text-xs font-medium transition
                      ${form.frecuencia === op.value
                        ? 'bg-purple-950/50 border-purple-600 text-purple-300'
                        : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600'}`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Responsable */}
          {esAdminOGerente ? (
            <div>
              <label className="block text-sm text-gray-400 mb-1">
                Responsable <span className="text-red-400">*</span>
              </label>
              <select
                name="responsable_id" value={form.responsable_id} onChange={handleChange}
                className="w-full bg-gray-800 border border-gray-700 text-gray-300
                           rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-green-500"
              >
                <option value="">Seleccionar responsable...</option>
                {usuarios.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.nombre} — {u.cargo}{esSubgerente ? ` (${u.departamento})` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5">
              <p className="text-xs text-gray-500 mb-0.5">Responsable</p>
              <p className="text-white text-sm font-medium">{profile?.nombre}</p>
            </div>
          )}

          {/* Semanal */}
          {form.tipo === 'recurrente_mes' && form.frecuencia === 'semanal' && (
            <div className="bg-purple-950/20 border border-purple-800/50 rounded-xl p-4 space-y-3">
              <label className="block text-sm text-gray-400">
                Días de la semana
                <span className="text-gray-600 font-normal ml-1">(selecciona uno o más)</span>
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {DIAS_SEMANA.map((dia, i) => {
                  const seleccionado = form.dias_semana.includes(i)
                  return (
                    <button
                      key={i} type="button"
                      onClick={() => setForm(prev => {
                        const nuevos = prev.dias_semana.includes(i)
                          ? prev.dias_semana.filter(d => d !== i)
                          : [...prev.dias_semana, i].sort((a, b) => a - b)
                        return nuevos.length > 0 ? { ...prev, dias_semana: nuevos } : prev
                      })}
                      className={`py-2 rounded-lg border text-xs font-medium transition
                        ${seleccionado
                          ? 'bg-purple-700 border-purple-500 text-white'
                          : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600'}`}
                    >
                      {dia.slice(0, 3)}
                    </button>
                  )
                })}
              </div>
              {fechasSemanales.length > 0 && (
                <div>
                  <p className="text-xs text-gray-500 mb-2">
                    Se crearán {fechasSemanales.length} tareas para {nombreMesCiclo}:
                  </p>
                  <div className="space-y-1 max-h-40 overflow-y-auto scroll-dark pr-1">
                    {fechasSemanales.map((f, i) => {
                      const diaNombre = DIAS_SEMANA[f.getDay() - 1]
                      return (
                        <div key={i} className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />
                          <span className="text-xs text-purple-300">{fechaStr(f)}</span>
                          <span className="text-xs text-gray-500">{diaNombre}</span>
                          {f > hoy
                            ? <span className="text-xs text-gray-600">🔒 bloqueada</span>
                            : <span className="text-xs text-green-500">● activa</span>}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Quincenal */}
          {form.tipo === 'recurrente_mes' && form.frecuencia === 'quincenal' && (
            <div className="bg-purple-950/20 border border-purple-800/50 rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-gray-400 mb-1">
                    1ª quincena — día de término
                  </label>
                  <p className="text-xs text-gray-600 mb-1.5">Corre del día 1 hasta este día</p>
                  <input
                    name="dia_quincena_1" type="number" min="1" max="15"
                    value={form.dia_quincena_1} onChange={handleChange}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5
                               text-white text-sm focus:outline-none focus:border-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1">
                    2ª quincena — día de término
                  </label>
                  <p className="text-xs text-gray-600 mb-1.5">Corre desde el día siguiente hasta este día</p>
                  <input
                    name="dia_quincena_2" type="number" min="16" max="31"
                    value={form.dia_quincena_2} onChange={handleChange}
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5
                               text-white text-sm focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>
              {fechasQuincenales.length > 0 && (
                <div>
                  <p className="text-xs text-gray-500 mb-2">
                    Se crearán {fechasQuincenales.length} tareas para {nombreMesCiclo}:
                  </p>
                  <div className="space-y-1">
                    {fechasQuincenales.map((f, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />
                        <span className="text-xs text-purple-300">
                          {fechaStr(f.inicio)} → {fechaStr(f.termino)}
                        </span>
                        {f.inicio > hoy
                          ? <span className="text-xs text-gray-600">🔒 bloqueada</span>
                          : <span className="text-xs text-green-500">● activa</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mensual / cierre / puntual */}
          {(form.tipo !== 'recurrente_mes' || form.frecuencia === 'mensual') && (
            <>
              <label className={`flex items-start gap-3 rounded-xl px-4 py-3 cursor-pointer border transition
                ${form.dia_habil_fijo
                  ? 'bg-blue-950/40 border-blue-700'
                  : 'bg-gray-800 border-gray-700 hover:border-gray-600'}`}
              >
                <input
                  type="checkbox" name="dia_habil_fijo"
                  checked={form.dia_habil_fijo} onChange={handleChange}
                  className="mt-0.5 w-4 h-4 accent-blue-500 shrink-0"
                />
                <div>
                  <p className="text-sm text-white">Tarea con día hábil definido</p>
                  <p className="text-xs text-gray-500">La fecha se ajustará automáticamente cada mes</p>
                </div>
              </label>

              {form.dia_habil_fijo && (
                <div className="bg-blue-950/20 border border-blue-800/50 rounded-xl p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <label className="block text-sm text-gray-400 mb-1">
                        Día hábil N° <span className="text-red-400">*</span>
                      </label>
                      <input
                        name="dia_habil_num" type="number" min="1" max="31"
                        value={form.dia_habil_num} onChange={handleChange}
                        placeholder="Ej: 3"
                        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5
                                   text-white text-sm focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="block text-sm text-gray-400 mb-1">Fecha calculada</label>
                      <div className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5">
                        <p className="text-white text-sm">
                          {form.fecha_termino || <span className="text-gray-600">—</span>}
                        </p>
                      </div>
                    </div>
                  </div>
                  {form.fecha_termino && (
                    <p className="text-xs text-blue-400">
                      📅 El día hábil N° {form.dia_habil_num} de {nombreMesCiclo} corresponde al {form.fecha_termino}.
                    </p>
                  )}
                </div>
              )}

              {!form.dia_habil_fijo && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Fecha inicio</label>
                    <input
                      name="fecha_inicio" type="date" value={form.fecha_inicio}
                      onChange={handleChange}
                      className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5
                                 text-white text-sm focus:outline-none focus:border-green-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">
                      Fecha término <span className="text-red-400">*</span>
                    </label>
                    <input
                      name="fecha_termino" type="date" value={form.fecha_termino}
                      onChange={handleChange}
                      className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2.5
                                 text-white text-sm focus:outline-none focus:border-green-500"
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {/* ── DURACIÓN ESTIMADA ──────────────────────────────────────── */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Clock className="w-3.5 h-3.5 text-gray-500" />
              <label className="text-sm text-gray-400">Duración estimada</label>
            </div>

            {/* Acceso rápido */}
            <div className="grid grid-cols-6 gap-1.5 mb-3">
              {DURACIONES_RAPIDAS.map(d => (
                <button
                  key={d.value} type="button"
                  onClick={() => {
                    const h = Math.floor(d.value / 60)
                    const m = d.value % 60
                    setDurHoras(h)
                    setDurMinutos(m)
                    setForm(prev => ({ ...prev, duracion_estimada_min: d.value }))
                  }}
                  className={`py-2 px-1 rounded-lg border text-xs font-medium transition
                    ${form.duracion_estimada_min === d.value
                      ? 'bg-green-900/50 border-green-600 text-green-300'
                      : 'bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600'}`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Inputs manuales */}
            <div className="flex items-center gap-2">
              <input
                type="number" min="0" value={durHoras}
                onChange={e => {
                  const h = Math.max(0, parseInt(e.target.value) || 0)
                  setDurHoras(h)
                  setForm(prev => ({ ...prev, duracion_estimada_min: h * 60 + durMinutos }))
                }}
                className="w-16 bg-gray-800 border border-gray-700 rounded-lg px-2 py-2
                           text-white text-sm text-center focus:outline-none focus:border-green-500"
              />
              <span className="text-gray-400 text-sm">h</span>
              <input
                type="number" min="0" max="59" value={durMinutos}
                onChange={e => {
                  const m = Math.min(59, Math.max(0, parseInt(e.target.value) || 0))
                  setDurMinutos(m)
                  setForm(prev => ({ ...prev, duracion_estimada_min: durHoras * 60 + m }))
                }}
                className="w-16 bg-gray-800 border border-gray-700 rounded-lg px-2 py-2
                           text-white text-sm text-center focus:outline-none focus:border-green-500"
              />
              <span className="text-gray-400 text-sm">min</span>
            </div>

            {/* Resumen */}
            <p className="text-xs text-gray-500 mt-1.5">
              {form.duracion_estimada_min === 0
                ? 'Sin duración definida'
                : `Duración total: ${Math.floor(form.duracion_estimada_min / 60)} h ${form.duracion_estimada_min % 60} min`}
            </p>
          </div>

          {/* ── BLOQUE HORARIO ─────────────────────────────────────────── */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Clock className="w-3.5 h-3.5 text-gray-500" />
              <label className="text-sm text-gray-400">Hora de inicio del bloque <span className="text-gray-600">(opcional)</span></label>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="time" step="900" value={form.hora_inicio}
                onChange={e => setForm(prev => ({ ...prev, hora_inicio: e.target.value }))}
                className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-white text-sm
                           focus:outline-none focus:border-green-500 [color-scheme:dark]"
              />
              {form.hora_inicio && (
                <button type="button" onClick={() => setForm(prev => ({ ...prev, hora_inicio: '' }))}
                  className="text-xs text-gray-500 hover:text-white">Quitar</button>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1.5">
              {form.hora_inicio
                ? (form.tipo === 'recurrente_mes' || form.tipo === 'cierre'
                    ? 'Se aplicará a cada repetición y a los próximos meses.'
                    : 'Aparecerá en el calendario por bloques a esta hora.')
                : 'Si lo dejas vacío, la tarea quedará "sin horario" y podrás ubicarla después desde el calendario por bloques.'}
            </p>
          </div>

          {/* Dependencias */}
          {mostrarDeps && (
            <div className="bg-gray-800/40 border border-gray-700 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-green-400" />
                <div>
                  <p className="text-sm text-white font-medium">Dependencias</p>
                  <p className="text-xs text-gray-500">Esta tarea hace referencia a:</p>
                </div>
              </div>

              {dependencias.length === 0 && !mostrarFormDep && (
                <p className="text-gray-500 text-xs text-center py-1.5">Sin dependencias</p>
              )}

              {dependencias.length > 0 && (
                <div className="space-y-1.5">
                  {dependencias.map(d => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 bg-gray-900 border border-gray-800 rounded-lg px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-white truncate">{d.depends_on?.nombre_tarea}</p>
                        <p className="text-xs text-gray-500">{d.depends_on?.departamento}</p>
                        {d.descripcion && (
                          <p className="text-xs text-gray-400 mt-0.5">{d.descripcion}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleEliminarDep(d.id)}
                        className="text-gray-500 hover:text-red-400 transition p-1 shrink-0"
                        title="Eliminar dependencia"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {!mostrarFormDep ? (
                <button
                  type="button"
                  onClick={() => { setMostrarFormDep(true); setErrorDep('') }}
                  className="text-xs text-blue-400 hover:text-blue-300 transition"
                >
                  + Agregar dependencia
                </button>
              ) : (
                <div className="bg-gray-900 border border-gray-800 rounded-lg p-3 space-y-2">
                  <select
                    value={deptoFormDep}
                    onChange={e => { setDeptoFormDep(e.target.value); setTemplateFormDep('') }}
                    className="w-full bg-gray-800 border border-gray-700 text-gray-300 rounded-lg
                               px-3 py-2 text-sm focus:outline-none focus:border-green-500"
                  >
                    <option value="">Seleccionar departamento...</option>
                    {departamentosDisponibles.filter(d => d !== deptoActivo).map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>

                  <select
                    value={templateFormDep}
                    onChange={e => setTemplateFormDep(e.target.value)}
                    disabled={!deptoFormDep}
                    className="w-full bg-gray-800 border border-gray-700 text-gray-300 rounded-lg
                               px-3 py-2 text-sm focus:outline-none focus:border-green-500 disabled:opacity-50"
                  >
                    <option value="">
                      {!deptoFormDep
                        ? 'Selecciona primero un departamento...'
                        : plantillasDepto.length === 0
                          ? 'Sin plantillas activas'
                          : 'Seleccionar plantilla...'}
                    </option>
                    {plantillasDepto.map(p => (
                      <option key={p.id} value={p.id}>{p.nombre_tarea}</option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={descripcionFormDep}
                    onChange={e => setDescripcionFormDep(e.target.value)}
                    placeholder="Descripción (opcional)"
                    className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2
                               text-white text-sm focus:outline-none focus:border-green-500"
                  />

                  {errorDep && (
                    <p className="text-amber-400 text-xs">{errorDep}</p>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarFormDep(false)
                        setErrorDep('')
                        setDeptoFormDep('')
                        setTemplateFormDep('')
                        setDescripcionFormDep('')
                      }}
                      className="flex-1 bg-gray-800 hover:bg-gray-700 text-gray-400 py-1.5 rounded-lg text-xs transition"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleAgregarDep}
                      disabled={!templateFormDep}
                      className="flex-1 bg-green-700 hover:bg-green-600 disabled:opacity-50 text-white py-1.5 rounded-lg text-xs font-semibold transition"
                    >
                      Agregar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Observaciones */}
          <div>
            <label className="block text-sm text-gray-400 mb-1">Observaciones (opcional)</label>
            <textarea
              name="observaciones" value={form.observaciones} onChange={handleChange}
              rows={2} placeholder="Contexto o detalles adicionales..."
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2
                         text-white text-sm focus:outline-none focus:border-green-500 resize-none"
            />
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <button
            type="submit" disabled={loading}
            className="w-full flex items-center justify-center gap-2 bg-green-700
                       hover:bg-green-600 text-white font-semibold py-3 rounded-xl
                       transition disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {loading ? 'Creando...' : (
              form.tipo === 'recurrente_mes' && form.frecuencia === 'semanal'   ? `Crear ${fechasSemanales.length} tareas` :
              form.tipo === 'recurrente_mes' && form.frecuencia === 'quincenal' ? `Crear ${fechasQuincenales.length} tareas` :
              'Crear tarea'
            )}
          </button>

        </form>
      </div>
    </div>
  )
}
