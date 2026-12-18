import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'

const PRODUCTION_URL = 'https://cadpotorneos.com'

// Copia los textos de SEO de cada página junto al index.html (dist/seo-pages.json). El backend los usa para
// mandar el título, la descripción y la URL canónica de cada página en el HTML inicial.
const seoPagesFile = () => ({
  name: 'cadpo-seo-pages',
  apply: 'build',
  generateBundle() {
    const source = readFileSync(new URL('./src/seoPages.json', import.meta.url), 'utf8')
    this.emitFile({ type: 'asset', fileName: 'seo-pages.json', source })
  },
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // `npm run dev:produccion`: código local con los datos e imágenes de la web publicada.
  const useProduction = mode === 'produccion'
  const target = useProduction ? PRODUCTION_URL : process.env.VITE_API_TARGET || 'http://localhost:3000'
  const proxy = { target, changeOrigin: true, secure: useProduction }

  return {
    plugins: [react(), seoPagesFile()],
    server: {
      port: 5173,
      proxy: useProduction ? { '/api': proxy, '/media': proxy } : { '/api': proxy },
    },
  }
})
