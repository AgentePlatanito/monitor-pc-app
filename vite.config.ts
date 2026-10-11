import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { ptzPlugin } from './server/ptzPlugin.ts'

// Only go2rtc's WebRTC signaling route is forwarded; the rest of its API
// (config, stream list, expanded RTSP URL) stays on loopback.
const go2rtcProxy = {
  '/go2rtc/api/webrtc': {
    target: 'http://127.0.0.1:1984',
    rewrite: (path: string) => path.replace(/^\/go2rtc/, ''),
  },
}

// https://vite.dev/config/
// ptzPlugin reads the camera credentials (no VITE_ prefix) in Node only;
// they never reach the client bundle.
export default defineConfig(({ mode }) => ({
  plugins: [react(), ptzPlugin(loadEnv(mode, process.cwd(), ''))],
  server: {
    host: true, // expose on the local network (0.0.0.0), not just localhost
    proxy: go2rtcProxy,
  },
  preview: {
    host: true,
    port: 4173,
    proxy: go2rtcProxy,
  },
}))
