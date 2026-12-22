// Global guard (spec 26): the dashboard only answers a browser on this PC at
// http://localhost. Registered first in `plugins`, so its middleware runs before
// every route plugin and before Vite's own middlewares (static files and the
// /go2rtc proxy), in both `vite` (dev) and `vite preview`.
//
//   peer not loopback          → 403 "Only available on this PC"
//   Host 127.0.0.1[:port]      → 308 to http://localhost[:port] + same path and query
//   Host other than localhost  → 403 "Only available on http://localhost"
//
// The Host check also stops DNS rebinding. The redirect keeps a single origin,
// so localStorage isn't split between 127.0.0.1 and localhost.

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { hostname, isLoopbackAddress } from './localRequest.ts';

function sendText(res: ServerResponse, status: number, text: string) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end(text);
}

// The port is taken from the request's Host, not a fixed one, in case Vite
// moved to another port.
function localhostUrl(req: IncomingMessage): string {
  const host = req.headers.host ?? '';
  const port = host.slice(hostname(req).length); // ":4173" or ""
  return `http://localhost${port}${req.url ?? '/'}`;
}

const middleware: Connect.NextHandleFunction = (req, res, next) => {
  if (!isLoopbackAddress(req.socket.remoteAddress)) {
    sendText(res, 403, 'Only available on this PC');
    return;
  }
  const name = hostname(req).toLowerCase();
  if (name === '127.0.0.1') {
    res.statusCode = 308;
    res.setHeader('Location', localhostUrl(req));
    res.end();
    return;
  }
  if (name !== 'localhost') {
    sendText(res, 403, 'Only available on http://localhost');
    return;
  }
  next();
};

export function localhostOnlyPlugin(): Plugin {
  return {
    name: 'localhost-only',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
