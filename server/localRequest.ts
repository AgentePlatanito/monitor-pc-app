// Shared by the Calendar/Tasks and Notes plugins: their routes only answer
// requests made from the PC itself.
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
