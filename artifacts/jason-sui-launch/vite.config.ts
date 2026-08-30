import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';
import { ReplitConnectors } from '@replit/connectors-sdk';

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

type XPost = {
  id: string;
  text: string;
  author_id?: string;
  created_at?: string;
  public_metrics?: {
    like_count?: number;
    reply_count?: number;
    retweet_count?: number;
    quote_count?: number;
    impression_count?: number;
  };
};

type XUser = { id: string; name: string; username: string };
type XResponse = { data?: XPost[] | XUser; includes?: { users?: XUser[] } };
type DevNewsItem = {
  id: string;
  category: 'Official' | 'Community';
  date: string;
  title: string;
  excerpt: string;
  detail: string;
  source: string;
  sourceUrl: string;
  color: string;
  createdAt: string;
  engagement: number;
};

const replitConnectors = new ReplitConnectors();
let replitNewsCache: { expiresAt: number; lastUpdated: string; items: DevNewsItem[] } | null = null;

function isJasonGtaPost(text: string) {
  return /\bjason\b|\$jason|#jason|@jason_sui__/i.test(text)
    && /\bgta\b|grand theft auto|open[- ]world|\bsui\b/i.test(text);
}

function postEngagement(post: XPost) {
  const metrics = post.public_metrics || {};
  return (metrics.like_count || 0)
    + (metrics.reply_count || 0) * 2
    + (metrics.retweet_count || 0) * 3
    + (metrics.quote_count || 0) * 2
    + Math.round((metrics.impression_count || 0) / 1000);
}

function makeDevNewsItem(post: XPost, category: DevNewsItem['category'], username?: string): DevNewsItem {
  const createdAt = post.created_at || new Date().toISOString();
  const compact = post.text.replace(/\s+/g, ' ').trim();
  return {
    id: `x-${post.id}`,
    category,
    date: new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(createdAt)).toUpperCase(),
    title: compact.length > 88 ? `${compact.slice(0, 85)}...` : compact,
    excerpt: compact.length > 180 ? `${compact.slice(0, 177)}...` : compact,
    detail: category === 'Official'
      ? 'Published by the official Jason X account. Follow the post for the source thread and current launch context.'
      : 'Public community post matched to the Jason/GTA/Sui signal. Open the original post to review the author and full context.',
    source: category === 'Official' ? 'Official X' : 'Jason community on X',
    sourceUrl: `https://x.com/${username || 'i'}/status/${post.id}`,
    color: category === 'Official' ? '#ddff3f' : '#67c7ff',
    createdAt,
    engagement: postEngagement(post),
  };
}

async function readXForReplit(pathname: string, query: Record<string, string>) {
  const queryString = new URLSearchParams(query).toString();
  const response = await replitConnectors.proxy('x', `${pathname}?${queryString}`, { method: 'GET' });
  if (!response.ok) {
    const responseText = await response.text().catch(() => '');
    let detail = '';
    try {
      const errorPayload = JSON.parse(responseText) as { detail?: string; title?: string; errors?: Array<{ message?: string }> };
      detail = errorPayload.detail || errorPayload.title || errorPayload.errors?.[0]?.message || '';
    } catch {
      detail = '';
    }
    throw new Error(`X API request failed with ${response.status}${detail ? `: ${detail}` : ''}`);
  }
  return response.json() as Promise<XResponse>;
}

async function getReplitNews() {
  if (replitNewsCache && replitNewsCache.expiresAt > Date.now()) return replitNewsCache;

  const userLookup = await readXForReplit('/2/users/by/username/jason_sui__', {
    'user.fields': 'name,username',
  });
  const officialUser = userLookup.data && !Array.isArray(userLookup.data) ? userLookup.data : null;
  if (!officialUser) throw new Error('The official Jason X account could not be found');

  const [officialResponse, communityResponse] = await Promise.all([
    readXForReplit(`/2/users/${officialUser.id}/tweets`, {
      max_results: '20',
      exclude: 'retweets,replies',
      'tweet.fields': 'created_at,public_metrics,author_id',
    }),
    readXForReplit('/2/tweets/search/recent', {
      query: '("$JASON" OR #JASON OR @jason_sui__) (GTA OR "Grand Theft Auto" OR "open world" OR Sui) -is:retweet -is:reply',
      max_results: '50',
      'tweet.fields': 'created_at,public_metrics,author_id',
      expansions: 'author_id',
      'user.fields': 'name,username',
    }),
  ]);

  const officialPosts = (Array.isArray(officialResponse.data) ? officialResponse.data : [])
    .sort((a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || ''))
    .slice(0, 4)
    .map((post) => makeDevNewsItem(post, 'Official', officialUser.username));
  const users = new Map((communityResponse.includes?.users || []).map((user) => [user.id, user]));
  const communityPosts = (Array.isArray(communityResponse.data) ? communityResponse.data : [])
    .filter((post) => isJasonGtaPost(post.text) && post.author_id !== officialUser.id)
    .sort((a, b) => postEngagement(b) - postEngagement(a))
    .slice(0, 4)
    .map((post) => makeDevNewsItem(post, 'Community', users.get(post.author_id || '')?.username));
  const items = [...officialPosts, ...communityPosts]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  replitNewsCache = {
    expiresAt: Date.now() + 6 * 60 * 60 * 1000,
    lastUpdated: new Date().toISOString(),
    items,
  };
  return replitNewsCache;
}

async function generateImage(request: IncomingMessage, response: ServerResponse) {
  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'POST' });
    response.end('Method Not Allowed');
    return;
  }

  let payload: Record<string, unknown>;
  try {
    payload = await readJson(request);
  } catch (error) {
    sendJson(response, 400, { error: error instanceof Error ? error.message : 'Invalid request.' });
    return;
  }

  const requestedPrompt = typeof payload.prompt === 'string' ? payload.prompt.trim() : '';
  if (!requestedPrompt || requestedPrompt.length > 1_200) {
    sendJson(response, 400, { error: 'Please provide a scene description.' });
    return;
  }
  const cleanedPrompt = requestedPrompt.replace(/^jason\s+/i, '').trim() || 'smoking outside a neon Vice City convenience store at night';
  const lowerPrompt = cleanedPrompt.toLowerCase();
  const actionDirection = lowerPrompt.includes('football') || lowerPrompt.includes('soccer')
    ? 'Jason is actively playing football on a football pitch, dribbling a clearly visible black-and-white ball, with both legs, his feet, and the ball visible in a dynamic full-body sports action shot'
    : lowerPrompt.includes('bike') || lowerPrompt.includes('bicycle') || lowerPrompt.includes('cycling')
      ? 'Jason is actively riding a bicycle through Vice City, seated on the bike with both hands on the handlebars, wheels and the full bicycle clearly visible in a dynamic full-body action shot'
      : lowerPrompt.includes('smok')
        ? 'Jason is visibly smoking a cigarette, with the cigarette between his fingers and a clear plume of smoke, shown in a natural full-body scene'
        : `Jason is clearly performing this requested action: ${cleanedPrompt}; show the body position, hands, props, and environment needed to make the action unmistakable`;
  const prompt = [
    'A polished AAA open-world crime game screenshot inspired by Grand Theft Auto VI, set in Vice City',
    'the recurring protagonist Jason: tan athletic white male in his early 30s, square jaw, short dark-blond hair mostly hidden under a black baseball cap worn backwards, dark aviator sunglasses, light stubble, white sleeveless tank top, thick silver chain, black jacket slung over one shoulder',
    actionDirection,
    "keep Jason's face, backwards cap, sunglasses, tank top, chain, and jacket consistent; only change the requested action and location",
    'make the requested action obvious with the correct pose, hands, props, and body position; the scene must be more important than a portrait',
    'wide cinematic in-game composition, full body or three-quarter body, sharp Jason in the foreground with a clearly visible Vice City background',
    'GTA-style Vice City atmosphere: saturated magenta and cyan neon, warm sunset or night lighting, palm trees, wet asphalt, Miami skyline, coastal roads, sports cars, gas stations, clubs, or city architecture appropriate to the request',
    'realistic game-rendered character and environment, dramatic lighting, crisp details, cinematic depth, not generic stock photography',
    'no words, captions, typography, readable signs, logos, watermark, user interface, jersey, shoulder holster, collared shirt, generic unrelated athlete, different character, or blurry empty background',
  ].join(', ');

  const token = process.env.HUGGINGFACE_API_TOKEN || process.env.HF_TOKEN;
  const useHostedImage = payload.model !== 'pollinations' && Boolean(token);
  if (useHostedImage) {
    const inferenceCandidates = [
      {
        endpoint: 'https://router.huggingface.co/fal-ai/fal-ai/flux/dev',
        body: {
          prompt,
          image_size: 'square_hd',
          num_inference_steps: 8,
          guidance_scale: 3.5,
          num_images: 1,
        },
      },
      {
        endpoint: 'https://router.huggingface.co/nscale/v1/images/generations',
        body: {
          prompt,
          model: 'black-forest-labs/FLUX.1-schnell',
          width: 1024,
          height: 1024,
          response_format: 'b64_json',
        },
      },
    ];
    let lastError = 'Hosted Hugging Face image generation is not available.';
    for (const candidate of inferenceCandidates) {
      const { endpoint } = candidate;
      try {
        const upstream = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Accept: 'image/*',
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(candidate.body),
        });
        if (upstream.ok) {
          const contentType = upstream.headers.get('content-type') || '';
          if (contentType.startsWith('image/')) {
            const image = Buffer.from(await upstream.arrayBuffer());
            response.writeHead(200, {
              'Cache-Control': 'no-store',
              'Content-Type': contentType,
              'Content-Length': image.length,
            });
            response.end(image);
            return;
          }

          const result = JSON.parse(await upstream.text());
          const base64Image = result?.data?.[0]?.b64_json;
          const imageUrl = result?.images?.[0]?.url || result?.output?.[0];
          if (typeof base64Image === 'string') {
            const image = Buffer.from(base64Image, 'base64');
            response.writeHead(200, {
              'Cache-Control': 'no-store',
              'Content-Type': 'image/jpeg',
              'Content-Length': image.length,
            });
            response.end(image);
            return;
          }
          if (typeof imageUrl === 'string') {
            const imageResponse = await fetch(imageUrl);
            if (imageResponse.ok) {
              const image = Buffer.from(await imageResponse.arrayBuffer());
              response.writeHead(200, {
                'Cache-Control': 'no-store',
                'Content-Type': imageResponse.headers.get('content-type') || 'image/jpeg',
                'Content-Length': image.length,
              });
              response.end(image);
              return;
            }
          }
          lastError = `${endpoint} returned a response without image data.`;
          continue;
        }
        const responseText = await upstream.text().catch(() => '');
        try {
          const errorPayload = JSON.parse(responseText) as { error?: string; message?: string };
          lastError = `${endpoint} returned ${upstream.status}: ${errorPayload.error || errorPayload.message || 'provider rejected the request'}`;
        } catch {
          lastError = `${endpoint} returned ${upstream.status}.`;
        }
      } catch {
        lastError = `${endpoint} could not be reached.`;
      }
    }
    console.warn(`Hosted image generation unavailable; using free fallback: ${lastError}`);
  }

  const query = new URLSearchParams({
    width: '1024',
    height: '1024',
    nologo: 'true',
    seed: String(Math.floor(Math.random() * 1_000_000)),
  });

  try {
    const upstream = await fetch(`https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${query.toString()}`, {
      headers: { Accept: 'image/*' },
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

const xNewsDevApi: Plugin = {
  name: 'x-news-dev-api',
  configureServer(server) {
    server.middlewares.use('/api/news', async (request, response) => {
      if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET' });
        response.end('Method Not Allowed');
        return;
      }
      try {
        const news = await getReplitNews();
        const body = JSON.stringify({
          items: news.items,
          lastUpdated: news.lastUpdated,
          nextRefreshAt: new Date(news.expiresAt).toISOString(),
        });
        response.writeHead(200, {
          'Cache-Control': 'public, max-age=300',
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(body),
        });
        response.end(body);
      } catch (error) {
        console.error('X news feed request failed', error);
        const body = JSON.stringify({
          error: 'The X news feed is temporarily unavailable.',
          details: error instanceof Error ? error.message : 'Unknown X API error',
          items: replitNewsCache?.items || [],
          lastUpdated: replitNewsCache?.lastUpdated || null,
        });
        response.writeHead(502, {
          'Cache-Control': 'no-store',
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': Buffer.byteLength(body),
        });
        response.end(body);
      }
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
    xNewsDevApi,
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
