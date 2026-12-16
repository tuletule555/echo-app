import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Local dev-only stateless forwarding proxy (`/__echo_proxy`) so browser preview
 * can test BYOK endpoints (Anthropic, Gemini, Seedream, Flux, etc.) without CORS.
 * Not included in production bundle; native Capacitor iOS uses EchoHttpStreamPlugin.
 */
function echoDevProxyPlugin(): Plugin {
  return {
    name: 'echo-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/__echo_proxy', async (req: IncomingMessage, res: ServerResponse) => {
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,PATCH,OPTIONS',
            'Access-Control-Allow-Headers': '*',
          });
          res.end();
          return;
        }

        const targetUrl = req.headers['x-echo-target-url'];
        if (typeof targetUrl !== 'string' || !/^https?:\/\//i.test(targetUrl)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Missing or invalid X-Echo-Target-Url header' }));
          return;
        }

        try {
          const forwardHeaders: Record<string, string> = {};
          const rawHeaderJson = req.headers['x-echo-forward-headers'];
          if (typeof rawHeaderJson === 'string') {
            const parsed = JSON.parse(rawHeaderJson) as Record<string, string>;
            for (const [k, v] of Object.entries(parsed)) {
              if (typeof v === 'string') forwardHeaders[k] = v;
            }
          }

          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const bodyBuf = chunks.length ? Buffer.concat(chunks) : undefined;
          const method = (req.headers['x-echo-method'] as string) || req.method || 'POST';

          const controller = new AbortController();
          req.on('close', () => controller.abort());

          const upstream = await fetch(targetUrl, {
            method,
            headers: forwardHeaders,
            body: method === 'GET' || method === 'HEAD' ? undefined : bodyBuf,
            signal: controller.signal,
          });

          const outHeaders: Record<string, string> = {
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'no-cache',
          };
          const ct = upstream.headers.get('content-type');
          if (ct) outHeaders['Content-Type'] = ct;

          res.writeHead(upstream.status, outHeaders);

          if (upstream.body) {
            const reader = upstream.body.getReader();
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                res.write(Buffer.from(value));
              }
            } finally {
              reader.releaseLock();
            }
          }
          res.end();
        } catch (err) {
          if (!res.headersSent) {
            res.writeHead(502, { 'Content-Type': 'application/json' });
          }
          const msg = err instanceof Error ? err.message : String(err);
          res.end(JSON.stringify({ error: `Proxy error: ${msg}` }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), echoDevProxyPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    host: '0.0.0.0',
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
});
