import { useState } from 'react'
import { Sun, Moon } from 'lucide-react'
import { temaActual, cambiarTema } from '../lib/tema'

export default function BotonTema({ className = '' }) {
  const [tema, setTema] = useState(temaActual)
  const otro  = tema === 'claro' ? 'oscuro' : 'claro'
  const Icono = tema === 'claro' ? Moon : Sun
  return (
    <button type="button" title={`Cambiar a fondo ${otro}`} aria-label={`Cambiar a fondo ${otro}`}
      onClick={() => { cambiarTema(otro); setTema(otro) }}
      className={`text-gray-400 hover:text-amber-400 transition p-1.5 ${className}`}>
      <Icono className="w-4 h-4" />
    </button>
  )
}
