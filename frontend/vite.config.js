import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const PRODUCTION_URL = 'https://cadpotorneos.com'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // `npm run dev:produccion`: código local con los datos e imágenes de la web publicada.
  const useProduction = mode === 'produccion'
  const target = useProduction ? PRODUCTION_URL : process.env.VITE_API_TARGET || 'http://localhost:3000'
  const proxy = { target, changeOrigin: true, secure: useProduction }

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: useProduction ? { '/api': proxy, '/media': proxy } : { '/api': proxy },
    },
  }
})
