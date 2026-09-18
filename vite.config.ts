import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // expose on the local network (0.0.0.0), not just localhost
  },
  preview: {
    host: true,
    port: 4173,
  },
})
