import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// `npm run dev`       -> http://localhost:5173 (camera works on localhost)
// `npm run dev:https` -> https://<your-LAN-IP>:5173 so a phone can use its camera
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'https' ? [basicSsl()] : [])],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_API_TARGET || 'http://127.0.0.1:8080',
        changeOrigin: true,
        configure: (proxy) => {
          // Through the proxy the browser is talking to its own origin, so drop the Origin
          // header; otherwise the backend's CORS check rejects requests from a phone's LAN URL.
          proxy.on('proxyReq', (proxyReq) => proxyReq.removeHeader('origin'))
        },
      },
    },
  },
}))
