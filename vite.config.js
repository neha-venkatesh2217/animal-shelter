import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
const proxy = {
  '/api': 'http://127.0.0.1:3001',
  '^/(login|register|logout|profile)(?:\\?.*)?$': 'http://127.0.0.1:3001',
}

export default defineConfig({
  plugins: [react()],
  server: { proxy, port: 5173, strictPort: true },
  preview: { proxy, port: 4173, strictPort: true },
})
