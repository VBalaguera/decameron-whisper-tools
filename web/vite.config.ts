import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const port = process.env.DECAMERON_PORT || '8000'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': `http://127.0.0.1:${port}`,
    },
  },
})
