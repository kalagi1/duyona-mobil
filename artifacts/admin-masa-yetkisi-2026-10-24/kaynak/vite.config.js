import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/duyona/public': {
        target: 'http://172.20.10.3:8000',
        changeOrigin: true,
        secure: true,
      },
    },
  },
})
