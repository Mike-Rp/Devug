import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
// @ts-expect-error Plain JavaScript build-time validator is exercised by Node tests.
import { validatePublicEnvironment } from './scripts/validate-public-env.mjs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  validatePublicEnvironment(loadEnv(mode, process.cwd(), 'VITE_'))
  return {
  plugins: [react(), tailwindcss()],
  build: { sourcemap: false },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { host: '0.0.0.0', port: Number(process.env.PORT) || 8443 },
  }
})
