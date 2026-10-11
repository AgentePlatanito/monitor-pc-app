// Starts go2rtc for the security camera view (spec 08).
// Loads .env, validates the camera variables and binaries, then launches
// bin/go2rtc.exe with go2rtc.yaml. Usage: npm run camera

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = resolve(root, '.env');
const go2rtcBin = resolve(root, 'bin', 'go2rtc.exe');
const ffmpegBin = resolve(root, 'bin', 'ffmpeg.exe');
const configPath = resolve(root, 'go2rtc.yaml');

try {
  process.loadEnvFile(envPath);
} catch {
  console.error(`[camera] Could not read ${envPath}.`);
  console.error('[camera] Create .env from .env.example and fill in CAMERA_IP and CAMERA_VERIFICATION_CODE.');
  process.exit(1);
}

const missing = ['CAMERA_IP', 'CAMERA_VERIFICATION_CODE'].filter(
  (name) => !process.env[name]?.trim(),
);
if (missing.length > 0) {
  console.error(`[camera] Missing or empty in .env: ${missing.join(', ')}`);
  process.exit(1);
}

if (!existsSync(go2rtcBin)) {
  console.error(`[camera] go2rtc not found at ${go2rtcBin}`);
  console.error('[camera] Download go2rtc_win64.zip from https://github.com/AlexxIT/go2rtc/releases');
  console.error('[camera] and extract go2rtc.exe into the bin/ folder.');
  process.exit(1);
}

if (!existsSync(ffmpegBin)) {
  console.warn(`[camera] ffmpeg not found at ${ffmpegBin}: starting without audio (video works the same).`);
}

const child = spawn(go2rtcBin, ['-config', configPath], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    // The code goes into the URL userinfo: characters like ^ make go2rtc
    // reject the whole RTSP URL unless they are percent-encoded.
    CAMERA_VERIFICATION_CODE: encodeURIComponent(process.env.CAMERA_VERIFICATION_CODE.trim()),
    GO2RTC_FFMPEG_BIN: ffmpegBin,
  },
});

child.on('error', (err) => {
  console.error(`[camera] Failed to start go2rtc: ${err.message}`);
  process.exit(1);
});

child.on('exit', (code) => process.exit(code ?? 0));
