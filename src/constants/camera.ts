export const GO2RTC_STREAM_NAME = 'ezviz';
export const CAMERA_RETRY_DELAY_MS = 5000;
export const CAMERA_CONNECT_TIMEOUT_MS = 10000;
export const GO2RTC_WEBRTC_PATH = '/go2rtc/api/webrtc'; // Vite proxy route
export const PTZ_API_BASE = '/api/ptz'; // Vite middleware (server/ptzPlugin.ts)
export const PTZ_HEARTBEAT_MS = 1000; // move is re-sent while held (server watchdog: 3s)
export const PTZ_ERROR_DISPLAY_MS = 4000;
