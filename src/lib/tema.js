// Tema claro / oscuro. Los colores viven en tailwind.config.js como variables:
// basta con poner o quitar la clase "claro" en <html>. index.html la aplica
// antes de dibujar, para que la página no parpadee al cargar.
const CLAVE = 'tema'

export function temaActual() {
  return document.documentElement.classList.contains('claro') ? 'claro' : 'oscuro'
}

export function cambiarTema(tema) {
  document.documentElement.classList.toggle('claro', tema === 'claro')
  try { localStorage.setItem(CLAVE, tema) } catch { /* sin almacenamiento: dura hasta recargar */ }
}
