// Real Windows icons for the app dock (spec 18): entries without `icon` or
// `image` show the icon Windows draws for their `target` file (.exe, .lnk, …),
// read at 256px through the Shell (IShellItemImageFactory, the same icons as
// Explorer and the taskbar) by a short-lived PowerShell process.
//
// PNGs are cached in the git-ignored .app-icon-cache/, keyed by the target
// path + its size and modification time, so an updated program gets its new
// icon and every other request is a file read. Failures are remembered in
// memory (per key) so a broken target does not spawn PowerShell on every
// request.

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const CACHE_DIR = resolve(process.cwd(), '.app-icon-cache');
const ICON_SIZE = 256;
const EXTRACT_TIMEOUT_MS = 20_000;

// The paths travel in environment variables, never inside the script.
const EXTRACT_SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

public static class AppIconExtractor {
  [StructLayout(LayoutKind.Sequential)]
  struct SIZE { public int cx; public int cy; }

  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellItemImageFactory {
    [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr phbm);
  }

  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(
    string path, IntPtr pbc, [MarshalAs(UnmanagedType.LPStruct)] Guid riid,
    [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory factory);

  [DllImport("gdi32.dll")]
  static extern bool DeleteObject(IntPtr handle);

  const int SIIGBF_ICONONLY = 0x4;

  public static void Save(string source, string output, int size) {
    IShellItemImageFactory factory;
    SHCreateItemFromParsingName(source, IntPtr.Zero, typeof(IShellItemImageFactory).GUID, out factory);
    IntPtr hbitmap;
    int hr = factory.GetImage(new SIZE { cx = size, cy = size }, SIIGBF_ICONONLY, out hbitmap);
    if (hr != 0) Marshal.ThrowExceptionForHR(hr);
    try {
      // FromHbitmap drops the alpha channel; the pixels still carry it
      // (premultiplied), so they are read again as PArgb.
      using (Bitmap opaque = Image.FromHbitmap(hbitmap)) {
        Rectangle rect = new Rectangle(0, 0, opaque.Width, opaque.Height);
        BitmapData data = opaque.LockBits(rect, ImageLockMode.ReadOnly, opaque.PixelFormat);
        try {
          using (Bitmap icon = new Bitmap(data.Width, data.Height, data.Stride, PixelFormat.Format32bppPArgb, data.Scan0)) {
            icon.Save(output, ImageFormat.Png);
          }
        } finally {
          opaque.UnlockBits(data);
        }
      }
    } finally {
      DeleteObject(hbitmap);
    }
  }
}
'@
[AppIconExtractor]::Save($env:APP_ICON_SOURCE, $env:APP_ICON_OUTPUT, [int]$env:APP_ICON_SIZE)
`;

const inFlight = new Map<string, Promise<Buffer>>();
const failedKeys = new Set<string>();

function runExtractor(source: string, output: string): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Sta',
        '-ExecutionPolicy',
        'Bypass',
        '-EncodedCommand',
        Buffer.from(EXTRACT_SCRIPT, 'utf16le').toString('base64'),
      ],
      {
        stdio: ['ignore', 'ignore', 'pipe'],
        windowsHide: true,
        env: { ...process.env, APP_ICON_SOURCE: source, APP_ICON_OUTPUT: output, APP_ICON_SIZE: String(ICON_SIZE) },
      },
    );
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    const timeoutId = setTimeout(() => child.kill(), EXTRACT_TIMEOUT_MS);
    child.on('error', (error) => {
      clearTimeout(timeoutId);
      reject(error);
    });
    child.on('exit', (code) => {
      clearTimeout(timeoutId);
      if (code === 0) resolvePromise();
      else reject(new Error(stderr.trim() || `powershell.exe exited with code ${code}`));
    });
  });
}

async function extract(source: string, file: string, key: string): Promise<Buffer> {
  try {
    return await readFile(file);
  } catch {
    // Not cached yet.
  }
  mkdirSync(CACHE_DIR, { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  try {
    await runExtractor(source, temp);
    renameSync(temp, file);
    return await readFile(file);
  } catch (error) {
    rmSync(temp, { force: true });
    failedKeys.add(key);
    throw error;
  }
}

export interface AppIcon {
  png: Buffer;
  /** Changes when the target file changes; usable as an ETag. */
  key: string;
}

/**
 * The 256px PNG icon of `source` (an absolute path), from the cache or
 * extracted once. Rejects when the file is missing or Windows gives no icon.
 */
export async function getAppIcon(source: string): Promise<AppIcon> {
  const stats = statSync(source); // throws ENOENT for a missing target
  const key = createHash('sha1')
    .update(`${source.toLowerCase()}|${stats.size}|${stats.mtimeMs}|${ICON_SIZE}`)
    .digest('hex');
  if (failedKeys.has(key)) throw new Error('icon extraction already failed for this file');

  let pending = inFlight.get(key);
  if (!pending) {
    pending = extract(source, join(CACHE_DIR, `${key}.png`), key).finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
  }
  return { png: await pending, key };
}
