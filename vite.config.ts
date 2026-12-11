import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
// @ts-expect-error Plain JavaScript build-time validator is exercised by Node tests.
import { validatePublicEnvironment } from './scripts/validate-public-env.mjs'
// @ts-expect-error Build-time JavaScript metadata helper.
import { canonicalMetadata } from './scripts/canonical-meta.mjs'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  validatePublicEnvironment(env)
  return {
  plugins: [react(), tailwindcss(), { name: 'devug-canonical-meta', transformIndexHtml: () => canonicalMetadata(env.VITE_SITE_URL) }],
  build: { sourcemap: false },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { host: '0.0.0.0', port: Number(process.env.PORT) || 8443 },
  }
})
