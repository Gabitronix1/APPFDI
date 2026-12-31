import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { useCiclos } from './hooks/useCiclo'
import { useState, useEffect } from 'react'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Tareas from './pages/Tareas'
import Navbar from './components/Navbar'
import Register from './pages/Register'
import Proyectos from './pages/Proyectos'
import DashboardGerente from './pages/DashboardGerente'
import DashboardSubgerente from './pages/DashboardSubgerente'
import DetalleDepto from './pages/DetalleDepto'
import DetalleIntegrante from './pages/DetalleIntegrante'
import Flujos from './pages/Flujos'
import Administrar from './pages/Administrar'

function PrivateRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )
  return user ? children : <Navigate to="/login" replace />
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-950">
      <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )
  return user ? <Navigate to="/" replace /> : children
}

function AppInner() {
  const { user, profile } = useAuth()  // ← agrega profile aquí
  const { data: ciclos = [] } = useCiclos(
    profile?.rol === 'gerente' ? undefined : profile?.departamento
  )
  const [cicloSeleccionado, setCicloSeleccionado] = useState(null)
  const [deptoActivoSubgerente, setDeptoActivoSubgerente] = useState(null)

  const esGerente    = profile?.rol === 'gerente'
  const esSubgerente = profile?.rol === 'subgerente'

  // Inicializa el depto activo del subgerente con el primero asignado
  useEffect(() => {
    if (esSubgerente && !deptoActivoSubgerente && (profile?.deptos_asignados?.length > 0)) {
      setDeptoActivoSubgerente(profile.deptos_asignados[0])
    }
  }, [profile, esSubgerente])

  // Ciclos del depto activo del subgerente (para sincronizar el CambiadorMes)
  const { data: cicloSubgerente } = useCiclos(
    esSubgerente ? deptoActivoSubgerente : null
  )

  useEffect(() => {
    if (esSubgerente) {
      // Para subgerente: tomar el ciclo activo del depto seleccionado
      if (cicloSubgerente?.length > 0) {
        const activo = cicloSubgerente.find(c => c.estado === 'activo') ?? cicloSubgerente[0]
        setCicloSeleccionado(activo)
      }
    } else if (ciclos.length > 0 && !cicloSeleccionado) {
      const activo = ciclos.find(c => c.estado === 'activo') ?? ciclos[0]
      setCicloSeleccionado(activo)
    }
  }, [ciclos, cicloSubgerente, esSubgerente, deptoActivoSubgerente])

  function handleCambiarCiclo(ciclo) {
    setCicloSeleccionado(ciclo)
  }

  // Al cambiar el depto del subgerente, limpia el ciclo para que tome
  // el ciclo activo del nuevo depto.
  function handleCambiarDeptoSubgerente(depto) {
    setDeptoActivoSubgerente(depto)
    setCicloSeleccionado(null)
  }

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {user && (
        <Navbar
          cicloSeleccionado={cicloSeleccionado}
          onCambiarCiclo={handleCambiarCiclo}
          esSubgerente={esSubgerente}
          deptosAsignados={profile?.deptos_asignados ?? []}
          deptoActivoSubgerente={deptoActivoSubgerente}
          onCambiarDepto={handleCambiarDeptoSubgerente}
        />
      )}
      <Routes>
        {/* Rutas públicas */}
        <Route path="/login"    element={<PublicRoute><Login /></PublicRoute>} />
        <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />

        {/* Ruta raíz — redirige según rol */}
        <Route path="/" element={
          <PrivateRoute>
            {esGerente
              ? <Navigate to="/gerente" replace />
              : esSubgerente
              ? <Navigate to="/subgerente" replace />
              : <Dashboard cicloSeleccionado={cicloSeleccionado} />}
          </PrivateRoute>
        } />

        {/* Rutas usuarios/admins */}
        <Route path="/tareas" element={
          <PrivateRoute>
            <Tareas
              cicloSeleccionado={cicloSeleccionado}
              deptoActivo={deptoActivoSubgerente}
              onCambiarDepto={handleCambiarDeptoSubgerente}
            />
          </PrivateRoute>
        } />
        <Route path="/proyectos" element={
          <PrivateRoute>
            <Proyectos departamentoSubgerente={deptoActivoSubgerente} />
          </PrivateRoute>
        } />

        {/* Ruta subgerente */}
        <Route path="/subgerente" element={
          <PrivateRoute>
            <DashboardSubgerente
              cicloSeleccionado={cicloSeleccionado}
              deptoActivo={deptoActivoSubgerente}
              onCambiarDepto={handleCambiarDeptoSubgerente}
            />
          </PrivateRoute>
        } />

        {/* Rutas gerente */}
        <Route path="/gerente" element={
          <PrivateRoute>
            <DashboardGerente />
          </PrivateRoute>
        } />
        <Route path="/gerente/depto/:depto" element={
          <PrivateRoute>
            <DetalleDepto />
          </PrivateRoute>
        } />

        <Route path="/integrante/:nombre" element={
          <PrivateRoute>
             <DetalleIntegrante cicloSeleccionado={cicloSeleccionado} />
          </PrivateRoute>
        } />

        <Route path="/flujos" element={
          <PrivateRoute>
            <Flujos cicloSeleccionado={cicloSeleccionado} />
          </PrivateRoute>
        } />

        {/* Solo jefes de departamento. Mientras carga el perfil no redirige. */}
        <Route path="/administrar" element={
          <PrivateRoute>
            {!profile ? null : profile.rol === 'admin' ? <Administrar /> : <Navigate to="/" replace />}
          </PrivateRoute>
        } />

        {/* Catch-all */}
        <Route path="*" element={
          <Navigate to={esGerente ? '/gerente' : esSubgerente ? '/subgerente' : '/'} replace />
        } />
      </Routes>
      
      {/* Footer */}
      {user && (
        <div className="fixed bottom-2 right-3 z-10">
          <p className="text-gray-700 text-xs">
            Desarrollado por Gabriel Valderrama
          </p>
      </div>
    )}    
    </div>
  )
}

export default function App() {
  return <AppInner />
}
