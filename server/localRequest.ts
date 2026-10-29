// Shared by the Calendar/Tasks, Notes and app launcher plugins: their routes
// (the launcher's /launch, not its /list) only answer requests made from the PC itself.
// isSameOriginPost is also used by the PTZ plugin, which answers the LAN.
import type { IncomingMessage } from 'node:http';

function isLoopbackAddress(address: string | undefined): boolean {
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function hostname(req: IncomingMessage): string {
  const host = req.headers.host ?? '';
  // "[::1]:5173" keeps its brackets; "localhost:5173" drops the port.
  return host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0];
}

// Google only accepts the http redirect on localhost, and a spoofed Host from
// the LAN is rejected by also requiring a loopback peer.
export function isLocalRequest(req: IncomingMessage): boolean {
  return isLoopbackAddress(req.socket.remoteAddress) && hostname(req).toLowerCase() === 'localhost';
}

function hasBody(req: IncomingMessage): boolean {
  return req.headers['transfer-encoding'] !== undefined || Number(req.headers['content-length'] ?? 0) > 0;
}

// A page from another site open in the PC's browser also passes
// isLocalRequest. For every side-effecting POST (launcher, Calendar sign out,
// Tasks, Notes, PTZ): a body must be declared JSON (a cross-site fetch then
// needs a CORS preflight, which these routes never grant) and, when the
// browser says where the request comes from (it always does on a cross-site
// POST), it must be this same origin.
export function isSameOriginPost(req: IncomingMessage): boolean {
  const contentType = (req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
  if (hasBody(req) && contentType !== 'application/json') return false;
  const fetchSite = req.headers['sec-fetch-site'];
  if (fetchSite !== undefined && fetchSite !== 'same-origin' && fetchSite !== 'none') return false;
  const origin = req.headers.origin;
  if (origin === undefined) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}
