import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  root: path.resolve(__dirname, 'admin'),
  envDir: __dirname,
  cacheDir: path.resolve(__dirname, 'node_modules/.vite-admin'),
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    strictPort: true,
    fs: {
      // The admin app imports shared components and types from the portal.
      allow: ['admin', 'src', 'node_modules'].map((dir) => path.resolve(__dirname, dir)),
    },
  },
  build: {
    outDir: path.resolve(__dirname, 'dist-admin'),
    emptyOutDir: true,
  },
})

