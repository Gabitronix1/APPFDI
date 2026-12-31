import logo from '../assets/logo_fdi.png'
import logoClaro from '../assets/logo_fdi_claro.png'

// El logo original tiene letras blancas; en fondo claro se usa la versión con
// letras oscuras (ver .logo-claro / .logo-oscuro en index.css)
export default function Logo({ alt, className }) {
  return (
    <>
      <img src={logo} alt={alt} className={`logo-oscuro ${className}`} />
      <img src={logoClaro} alt={alt} className={`logo-claro ${className}`} />
    </>
  )
}
