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
    },
  },
}
