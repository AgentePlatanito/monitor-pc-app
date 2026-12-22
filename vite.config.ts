import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { calendarPlugin } from './server/calendarPlugin.ts'
import { launcherPlugin } from './server/launcherPlugin.ts'
import { localhostOnlyPlugin } from './server/localhostOnlyPlugin.ts'
import { notesPlugin } from './server/notesPlugin.ts'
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
// ptzPlugin, calendarPlugin and notesPlugin read their credentials (no VITE_
// prefix) in Node only; they never reach the client bundle.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    // localhostOnlyPlugin goes first: its guard runs before every other middleware.
    plugins: [localhostOnlyPlugin(), react(), ptzPlugin(env), calendarPlugin(env), notesPlugin(env), launcherPlugin()],
    server: {
      host: '127.0.0.1', // loopback only: nothing listens on the LAN
      proxy: go2rtcProxy,
    },
    preview: {
      host: '127.0.0.1',
      port: 4173,
      proxy: go2rtcProxy,
    },
  }
})
