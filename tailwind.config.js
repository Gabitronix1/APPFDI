import colors from 'tailwindcss/colors'
import plugin from 'tailwindcss/plugin'

// ── Tema claro / oscuro ──────────────────────────────────────────────────────
// Las pantallas usan las clases de siempre (bg-gray-900, text-green-300…), que
// están pensadas para fondo oscuro. Aquí cada tono se vuelve una variable, y la
// clase "claro" en <html> cambia su valor. Fondo, texto y borde se traducen por
// separado: el mismo tono cumple un papel distinto en cada uno.
//
// Los tonos que no aparecen (p. ej. bg-green-600) son iguales en ambos temas.
const ACENTOS = ['green', 'red', 'amber', 'blue', 'yellow', 'orange', 'purple', 'teal', 'sky', 'pink', 'cyan']

const EN_CLARO = {
  bg: {
    gray:   { 950: '#f3f5f8', 900: '#ffffff', 800: '#ebeef3', 700: '#d8dee6', 600: colors.gray[300], 500: colors.gray[400] },
    acento: { 950: 100, 900: 100, 800: 200 },
  },
  text: {
    gray:   { 100: 900, 200: 800, 300: 700, 400: 600, 500: 500, 600: 500, 700: 400 },
    acento: { 200: 900, 300: 800, 400: 700, 500: 600, 600: 700 },
  },
  border: {
    gray:   { 800: 200, 700: 300, 600: 400 },
    acento: { 900: 200, 800: 300, 700: 400 },
  },
}

const canales = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(' ')
const hexDe   = (color, valor) => (typeof valor === 'number' ? colors[color][valor] : valor)

const oscuro = { '--text-white': '255 255 255', '--bg-white': '255 255 255' }
const claro  = { '--text-white': canales(colors.gray[900]), '--bg-white': '0 0 0' }
const paletas = { bg: {}, text: {}, border: {} }

for (const [uso, mapas] of Object.entries(EN_CLARO)) {
  for (const color of ['gray', ...ACENTOS]) {
    paletas[uso][color] = {}
    for (const [tono, valor] of Object.entries(color === 'gray' ? mapas.gray : mapas.acento)) {
      const variable = `--${uso}-${color}-${tono}`
      oscuro[variable] = canales(colors[color][tono])
      claro[variable]  = canales(hexDe(color, valor))
      paletas[uso][color][tono] = `rgb(var(${variable}) / <alpha-value>)`
    }
  }
}

// Sobre un fondo sólido de color (botones) el texto blanco sigue siendo blanco
const SOLIDOS = ACENTOS.flatMap(c => [500, 600, 700].map(t => `.bg-${c}-${t}`)).join(', ')

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      // Ancho máximo del contenido: aprovecha pantallas anchas sin estirarse infinito
      maxWidth: { app: '1800px' },
      // bg-velo: realce sutil al pasar el mouse (blanco en oscuro, negro en claro)
      backgroundColor: { ...paletas.bg, velo: 'rgb(var(--bg-white) / <alpha-value>)' },
      textColor:       { ...paletas.text, white: 'rgb(var(--text-white) / <alpha-value>)' },
      borderColor:     paletas.border,
    },
  },
  plugins: [
    plugin(({ addBase }) => addBase({
      ':root': {
        ...oscuro,
        colorScheme: 'dark',
        '--pista':     colors.gray[800],   // parte vacía de anillos y barras en SVG
        '--linea':     colors.gray[700],   // grillas de los gráficos
        '--rotulo':    colors.gray[300],   // texto dentro de SVG
        '--desempeno': colors.sky[400],
      },
      ':root.claro': {
        ...claro,
        colorScheme: 'light',
        '--pista':     colors.gray[200],
        '--linea':     colors.gray[200],
        '--rotulo':    colors.gray[700],
        '--desempeno': colors.sky[500],
      },
      [`:root.claro :is(${SOLIDOS})`]: { '--text-white': '255 255 255' },
    })),
  ],
}
