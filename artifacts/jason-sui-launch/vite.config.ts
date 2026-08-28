import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

import runtimeErrorOverlay from '@replit/vite-plugin-runtime-error-modal';
import type { IncomingMessage, ServerResponse } from 'node:http';

const rawPort = process.env.PORT;

if (!rawPort) {
  throw new Error(
    'PORT environment variable is required but was not provided.',
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH;

if (!basePath) {
  throw new Error(
    'BASE_PATH environment variable is required but was not provided.',
  );
}

function sendJson(response: ServerResponse, statusCode: number, data: Record<string, string>) {
  const body = JSON.stringify(data);
  response.writeHead(statusCode, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  response.end(body);
}

function readJson(request: IncomingMessage) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      body += chunk;
      if (body.length > 16_000) {
        reject(new Error('Request body is too large'));
        request.destroy();
      }
    });
    request.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}') as Record<string, unknown>);
      } catch {
        reject(new Error('Request body must be valid JSON'));
      }
    });
    request.on('error', reject);
  });
}

async function generateImage(request: IncomingMessage, response: ServerResponse) {
  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'POST' });
    response.end('Method Not Allowed');
    return;
  }

  const apiKey = process.env.POLLINATIONS_API_KEY;
  if (!apiKey) {
    sendJson(response, 503, { error: 'Image generation is not configured yet.' });
    return;
  }

  let payload: Record<string, unknown>;
  try {
    payload = await readJson(request);
  } catch (error) {
    sendJson(response, 400, { error: error instanceof Error ? error.message : 'Invalid request.' });
    return;
  }

  const prompt = typeof payload.prompt === 'string' ? payload.prompt.trim() : '';
  if (!prompt || prompt.length > 1_200) {
    sendJson(response, 400, { error: 'Please provide a scene description.' });
    return;
  }

  const query = new URLSearchParams({
    model: 'flux',
    width: '1024',
    height: '1024',
    nologo: 'true',
    enhance: 'true',
    seed: String(Math.floor(Math.random() * 1_000_000)),
  });

  try {
    const upstream = await fetch(`https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?${query.toString()}`, {
      headers: { Accept: 'image/*', Authorization: `Bearer ${apiKey}` },
    });
    if (!upstream.ok) {
      console.error(`Pollinations image request failed with ${upstream.status}`);
      sendJson(response, upstream.status === 429 ? 429 : 502, {
        error: upstream.status === 429
          ? 'The image service is busy. Please try again in a moment.'
          : 'The image service could not generate that scene.',
      });
      return;
    }

    const image = Buffer.from(await upstream.arrayBuffer());
    response.writeHead(200, {
      'Cache-Control': 'no-store',
      'Content-Type': upstream.headers.get('content-type') || 'image/jpeg',
      'Content-Length': image.length,
    });
    response.end(image);
  } catch (error) {
    console.error('Pollinations image request errored', error);
    sendJson(response, 502, { error: 'The image service is unavailable. Please try again.' });
  }
}

const pollinationsDevApi: Plugin = {
  name: 'pollinations-dev-api',
  configureServer(server) {
    server.middlewares.use('/api/generate-image', (request, response) => {
      void generateImage(request, response);
    });
  },
};

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
    pollinationsDevApi,
    ...(process.env.NODE_ENV !== 'production' &&
    process.env.REPL_ID !== undefined
      ? [
          await import('@replit/vite-plugin-cartographer').then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, '..'),
            }),
          ),
          await import('@replit/vite-plugin-dev-banner').then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@assets': path.resolve(
        import.meta.dirname,
        '..',
        '..',
        'attached_assets',
      ),
    },
    dedupe: ['react', 'react-dom'],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/public'),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: '0.0.0.0',
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
