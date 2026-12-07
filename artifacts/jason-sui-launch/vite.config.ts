import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';
import { ReplitConnectors } from '@replit/connectors-sdk';

import type { IncomingMessage, ServerResponse } from 'node:http';
import { adminSessionCookie, expiredAdminSessionCookie, isAdminRequest, verifyAdminPassword } from '../../admin-auth.mjs';
import { createManualNewsId, loadManualNews, saveManualNews } from '../../manual-news-store.mjs';
import { loadScamCasesForCrew, upsertScamCase } from '../../scam-case-store.mjs';
import { getCrew, joinCrew, loadCrewRegistry, publicCrewSummary, recordCrewProof } from '../../crew-store.mjs';
import { handleCasinoApi } from '../../casino-store.mjs';
import { resolveTwitterPost } from '../../twitter-post.mjs';
import { getHouseSportsBoard, listOpenSportsAccumulatorOffers, listOpenSportsOffers } from '../../sports-settlement.mjs';
import { getUpcomingSportsFixtures } from '../../sports-fixtures.mjs';

function suiBetsBrandColorPlugin(): Plugin {
  const sourceRoot = `${path.resolve(import.meta.dirname, 'src')}${path.sep}`;
  const replacements: Array<[RegExp, string]> = [
    [/#ddff3f\b/gi, '#00d7f7'],
    [/#ff2dbd\b/gi, '#137dff'],
    [/#ff6955\b/gi, '#58cfff'],
    [/#74d5e8\b/gi, '#58cfff'],
    [/#f5efd9\b/gi, '#f2f7fb'],
    [/(rgba?)\(\s*221\s*,\s*255\s*,\s*63/gi, '$1(0, 215, 247'],
    [/(rgba?)\(\s*255\s*,\s*45\s*,\s*189/gi, '$1(19, 125, 255'],
    [/(rgba?)\(\s*255\s*,\s*105\s*,\s*85/gi, '$1(88, 207, 255'],
    [/(rgba?)\(\s*116\s*,\s*213\s*,\s*232/gi, '$1(88, 207, 255'],
    [/(rgba?)\(\s*245\s*,\s*239\s*,\s*217/gi, '$1(242, 247, 251'],
  ];

  return {
    name: 'suibets-brand-color-palette',
    enforce: 'pre',
    transform(source, id) {
      const filePath = id.split('?')[0];
      // The home page has its own black, silver, and pink palette.
      if (
        !filePath.endsWith('.css')
        || !path.resolve(filePath).startsWith(sourceRoot)
        || path.basename(filePath) === 'home-brand.css'
      ) {
        return null;
      }

      const brandedSource = source.replace(/([^{}]+)\{([^{}]*)\}/g, (rule, selector, declarations) => {
        let brandedDeclarations = declarations as string;
        for (const [pattern, replacement] of replacements) {
          brandedDeclarations = brandedDeclarations.replace(pattern, replacement);
        }
        return `${selector}{${brandedDeclarations}}`;
      });

      return brandedSource === source ? null : { code: brandedSource, map: null };
    },
  };
}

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

function sendJson(response: ServerResponse, statusCode: number, data: unknown, extraHeaders: Record<string, string> = {}) {
  const body = JSON.stringify(data);
  response.writeHead(statusCode, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders,
  });
  response.end(body);
}

function readJson(request: IncomingMessage) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', (chunk) => {
      body += chunk;
      if (body.length > 2_000_000) {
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

const manualNewsColors = {
  Official: '#ddff3f',
  Community: '#67c7ff',
};

function textValue(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function xPostUrlFromText(value: string) {
  const match = value.match(/https?:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/[^\s<]+\/status\/\d+[^\s<]*/i);
  return match?.[0]?.replace(/[.,!?;:)\]}]+$/, '') || '';
}

function formatManualDate(createdAt: string) {
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(createdAt)).toUpperCase();
}

async function manualNewsFromPayload(payload: Record<string, unknown>, existing?: Record<string, string>) {
  const input = payload && typeof payload === 'object' ? payload : {};
  const typedTitle = textValue(input.title);
  const typedExcerpt = textValue(input.excerpt);
  const sourceUrl = textValue(input.sourceUrl);
  const typedImageUrl = textValue(input.imageUrl);
  if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) throw new Error('Source URL must start with http:// or https://.');
  const isPastedImage = /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(typedImageUrl);
  if (typedImageUrl && !/^https?:\/\//i.test(typedImageUrl) && !isPastedImage) throw new Error('Image URL must be a public http(s) link or a pasted image.');
  if (isPastedImage && typedImageUrl.length > 1_800_000) throw new Error('Pasted image is too large. Copy a smaller image and try again.');
  const resolvedPost = sourceUrl && (!typedTitle || !typedExcerpt) ? await resolveTwitterPost(sourceUrl) : null;
  const title = typedTitle || resolvedPost?.title || '';
  const excerpt = typedExcerpt || resolvedPost?.text || '';
  const savedSourceUrl = sourceUrl || xPostUrlFromText(`${title}\n${excerpt}`);
  if (!title || !excerpt) throw new Error('Paste a public X/Twitter post link, or enter both a headline and post text.');
  if (title.length > 160 || excerpt.length > 4000) throw new Error('The headline or full post text is too long.');
  const createdAt = existing?.createdAt || resolvedPost?.createdAt || new Date().toISOString();
  const category = input.category === 'Community' ? 'Community' : 'Official';
  return {
    id: existing?.id || createManualNewsId(),
    category,
    date: formatManualDate(createdAt),
    title,
    excerpt,
    detail: textValue(input.detail).slice(0, 1000) || (resolvedPost ? `Full post pulled from ${resolvedPost.author}.` : 'Published manually by the Jason City dispatch desk.'),
    source: textValue(input.source).slice(0, 80) || resolvedPost?.author || 'Manual dispatch',
    sourceUrl: savedSourceUrl,
    imageUrl: typedImageUrl || resolvedPost?.imageUrl || '',
    color: manualNewsColors[category],
    createdAt,
    engagement: 0,
  };
}

function mergeNewsItems(manualItems: Array<{ createdAt?: string }>, xItems: Array<{ createdAt?: string }> = []) {
  return [...manualItems, ...xItems].sort((left, right) => Date.parse(right.createdAt || '') - Date.parse(left.createdAt || ''));
}

async function handleAdminApi(request: IncomingMessage, response: ServerResponse, requestPath: string) {
  if (requestPath === '/api/admin/login') {
    if (request.method !== 'POST') {
      response.writeHead(405, { Allow: 'POST' });
      response.end('Method Not Allowed');
      return true;
    }
    let payload: Record<string, unknown>;
    try {
      payload = await readJson(request) as Record<string, unknown>;
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : 'Invalid request.' });
      return true;
    }
    const result = verifyAdminPassword(payload?.password);
    if (!result.configured) {
      sendJson(response, 503, { error: 'Admin is not configured. Add ADMIN_PASSWORD to this environment, then restart the preview.' });
      return true;
    }
    if (!result.ok) {
      sendJson(response, 401, { error: 'That admin password is not correct.' });
      return true;
    }
    sendJson(response, 200, { ok: true }, { 'Set-Cookie': adminSessionCookie(request) });
    return true;
  }

  if (requestPath === '/api/admin/logout') {
    if (request.method !== 'POST') {
      response.writeHead(405, { Allow: 'POST' });
      response.end('Method Not Allowed');
      return true;
    }
    sendJson(response, 200, { ok: true }, { 'Set-Cookie': expiredAdminSessionCookie() });
    return true;
  }

  if (!requestPath.startsWith('/api/admin/posts')) return false;
  if (!isAdminRequest(request)) {
    sendJson(response, 401, { error: 'Admin login required.' });
    return true;
  }
  const collectionPath = requestPath === '/api/admin/posts';
  const postId = collectionPath ? '' : decodeURIComponent(requestPath.slice('/api/admin/posts/'.length));
  const items = await loadManualNews();

  if (request.method === 'GET' && collectionPath) {
    sendJson(response, 200, { items });
    return true;
  }
  if (request.method === 'POST' && collectionPath) {
    try {
      const item = await manualNewsFromPayload(await readJson(request) as Record<string, unknown>);
      await saveManualNews([item, ...items]);
      sendJson(response, 201, { item });
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : 'Could not publish the post.' });
    }
    return true;
  }

  const itemIndex = items.findIndex((item) => item.id === postId);
  if (itemIndex < 0) {
    sendJson(response, 404, { error: 'Manual post not found.' });
    return true;
  }
  if (request.method === 'PUT' || request.method === 'PATCH') {
    try {
      const item = await manualNewsFromPayload(await readJson(request) as Record<string, unknown>, items[itemIndex]);
      const nextItems = [...items];
      nextItems[itemIndex] = item;
      await saveManualNews(nextItems);
      sendJson(response, 200, { item });
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : 'Could not update the post.' });
    }
    return true;
  }
  if (request.method === 'DELETE') {
    await saveManualNews(items.filter((item) => item.id !== postId));
    sendJson(response, 200, { ok: true });
    return true;
  }
  response.writeHead(405, { Allow: 'GET, PUT, PATCH, DELETE' });
  response.end('Method Not Allowed');
  return true;
}

function publicScamCaseFromPayload(payload: Record<string, unknown>) {
  const address = textValue(payload.address);
  const targetAddress = textValue(payload.targetAddress);
  const creatorAddress = textValue(payload.creatorAddress);
  if (!/^0x[0-9a-fA-F]{1,64}$/.test(address)) throw new Error('A valid public Sui address is required.');
  if (targetAddress && !/^0x[0-9a-fA-F]{1,64}$/.test(targetAddress)) throw new Error('The saved target address is invalid.');
  if (creatorAddress && !/^0x[0-9a-fA-F]{1,64}$/.test(creatorAddress)) throw new Error('The saved creator address is invalid.');
  const signals = Array.isArray(payload.signals)
    ? payload.signals
      .filter((signal): signal is Record<string, unknown> => Boolean(signal) && typeof signal === 'object')
      .map((signal) => ({
        label: textValue(signal.label).slice(0, 120),
        status: signal.status === 'REVIEW' || signal.status === 'OBSERVED' || signal.status === 'NOT PROVEN' ? signal.status : 'NOT PROVEN',
        detail: textValue(signal.detail).slice(0, 500),
      }))
      .filter((signal) => signal.label && signal.detail)
      .slice(0, 12)
    : [];
  if (!signals.some((signal) => signal.status === 'REVIEW')) throw new Error('Only cases with a review signal are saved.');
  return {
    address,
    targetAddress: targetAddress || null,
    targetKind: payload.targetKind === 'package' ? 'package' : payload.targetKind === 'object' ? 'object' : null,
    targetType: textValue(payload.targetType).slice(0, 500) || null,
    creatorAddress: creatorAddress || null,
    creatorSource: textValue(payload.creatorSource).slice(0, 120) || null,
    previousTransaction: textValue(payload.previousTransaction).slice(0, 100) || null,
    signals,
    balanceCount: Number.isFinite(payload.balanceCount) ? Math.max(0, Math.min(50, Number(payload.balanceCount))) : 0,
    outgoingCount: Number.isFinite(payload.outgoingCount) ? Math.max(0, Math.min(20, Number(payload.outgoingCount))) : 0,
    affectedCount: Number.isFinite(payload.affectedCount) ? Math.max(0, Math.min(20, Number(payload.affectedCount))) : 0,
  };
}

async function handleScamCasesApi(request: IncomingMessage, response: ServerResponse) {
  if (request.method === 'GET') {
    sendJson(response, 200, { cases: await loadScamCasesForCrew(crewIdFromRequest(request)) });
    return;
  }
  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'GET, POST' });
    response.end('Method Not Allowed');
    return;
  }
  try {
    const crew = await getCrew(crewIdFromRequest(request));
    if (!crew) {
      sendJson(response, 403, { error: 'Join a crew before saving trace proof.' });
      return;
    }
    const caseFile = await upsertScamCase(publicScamCaseFromPayload(await readJson(request)), {
      crewId: crew.id,
      crewName: crew.name,
    });
    await recordCrewProof(crew.id, caseFile);
    sendJson(response, 201, { caseFile });
  } catch (error) {
    sendJson(response, 400, { error: error instanceof Error ? error.message : 'Could not save this case.' });
  }
}

function crewIdFromRequest(request: IncomingMessage) {
  const cookieHeader = request.headers.cookie || '';
  const match = cookieHeader.match(/(?:^|;\s*)jason_crew_id=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

function crewCookie(crewId: string) {
  return `jason_crew_id=${encodeURIComponent(crewId)}; Path=/; HttpOnly; SameSite=Lax`;
}

async function handleCrewApi(request: IncomingMessage, response: ServerResponse, requestPath: string) {
  if (requestPath === '/api/crew/leaderboard') {
    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET' });
      response.end('Method Not Allowed');
      return true;
    }
    const leaderboard = (await loadCrewRegistry()).crews
      .map(publicCrewSummary)
      .sort((left, right) => right.points - left.points || right.proofCount - left.proofCount || left.name.localeCompare(right.name))
      .slice(0, 50);
    sendJson(response, 200, { crews: leaderboard });
    return true;
  }
  if (requestPath === '/api/crew/me') {
    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET' });
      response.end('Method Not Allowed');
      return true;
    }
    const crew = await getCrew(crewIdFromRequest(request));
    sendJson(response, 200, { crew: crew ? publicCrewSummary(crew) : null, cases: crew ? await loadScamCasesForCrew(crew.id) : [] });
    return true;
  }
  if (requestPath !== '/api/crew/join') return false;
  if (request.method !== 'POST') {
    response.writeHead(405, { Allow: 'POST' });
    response.end('Method Not Allowed');
    return true;
  }
  try {
    const existingId = crewIdFromRequest(request);
    const crew = await joinCrew((await readJson(request)).name, existingId);
    sendJson(response, 200, { crew: publicCrewSummary(crew) }, { 'Set-Cookie': crewCookie(crew.id) });
  } catch (error) {
    sendJson(response, 400, { error: error instanceof Error ? error.message : 'Could not join the crew.' });
  }
  return true;
}

type XPost = {
  id: string;
  text: string;
  author_id?: string;
  created_at?: string;
  attachments?: { media_keys?: string[] };
  public_metrics?: {
    like_count?: number;
    reply_count?: number;
    retweet_count?: number;
    quote_count?: number;
    impression_count?: number;
  };
};

type XUser = { id: string; name: string; username: string };
type XMedia = { media_key?: string; type?: string; url?: string; preview_image_url?: string };
type XResponse = { data?: XPost[] | XUser; includes?: { users?: XUser[]; media?: XMedia[] } };
type DevNewsItem = {
  id: string;
  category: 'Official' | 'Community';
  date: string;
  title: string;
  excerpt: string;
  detail: string;
  source: string;
  sourceUrl: string;
  imageUrl: string;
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
    imageUrl: '',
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
      'tweet.fields': 'created_at,public_metrics,author_id,attachments',
      expansions: 'attachments.media_keys',
      'media.fields': 'media_key,type,url,preview_image_url',
    }),
    readXForReplit('/2/tweets/search/recent', {
      query: '("$JASON" OR #JASON OR @jason_sui__) (GTA OR "Grand Theft Auto" OR "open world" OR Sui) -is:retweet -is:reply',
      max_results: '50',
      'tweet.fields': 'created_at,public_metrics,author_id,attachments',
      expansions: 'author_id,attachments.media_keys',
      'media.fields': 'media_key,type,url,preview_image_url',
      'user.fields': 'name,username',
    }),
  ]);

  const officialPosts = (Array.isArray(officialResponse.data) ? officialResponse.data : [])
    .sort((a, b) => Date.parse(b.created_at || '') - Date.parse(a.created_at || ''))
    .slice(0, 4)
    .map((post) => {
      const item = makeDevNewsItem(post, 'Official', officialUser.username);
      const media = officialResponse.includes?.media?.find((candidate) => candidate.media_key && post.attachments?.media_keys?.includes(candidate.media_key));
      item.imageUrl = media?.url || media?.preview_image_url || '';
      return item;
    });
  const users = new Map((communityResponse.includes?.users || []).map((user) => [user.id, user]));
  const communityPosts = (Array.isArray(communityResponse.data) ? communityResponse.data : [])
    .filter((post) => isJasonGtaPost(post.text) && post.author_id !== officialUser.id)
    .sort((a, b) => postEngagement(b) - postEngagement(a))
    .slice(0, 4)
    .map((post) => {
      const item = makeDevNewsItem(post, 'Community', users.get(post.author_id || '')?.username);
      const media = communityResponse.includes?.media?.find((candidate) => candidate.media_key && post.attachments?.media_keys?.includes(candidate.media_key));
      item.imageUrl = media?.url || media?.preview_image_url || '';
      return item;
    });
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
  if (!requestedPrompt || requestedPrompt.length > 12_000) {
    sendJson(response, 400, { error: 'Please provide a scene description up to 12,000 characters.' });
    return;
  }
  const cleanedPrompt = requestedPrompt.replace(/^jason\s+/i, '').trim() || 'smoking outside a neon Vice City convenience store at night';
  const lowerPrompt = cleanedPrompt.toLowerCase();
  const hasBallRequest = /\b(ball|football|soccer|basketball|rugby|tennis)\b/.test(lowerPrompt);
  const hasNudityRequest = /\b(naked|nude|nudity|topless)\b/.test(lowerPrompt);
  const continuityGuard = [
    'continuity lock: Jason must be clearly visible as the same recognizable character, exactly once, fully clothed in his locked outfit',
    !hasBallRequest ? 'do not add any ball, sports equipment, or sports action because none was requested' : '',
    !hasNudityRequest ? 'do not make Jason naked, shirtless, or missing clothing' : '',
    'do not replace Jason with a generic unknown man',
  ].filter(Boolean).join('; ');
  const actionDirection = lowerPrompt.includes('football') || lowerPrompt.includes('soccer')
    ? 'Jason is playing association football (soccer) on a football pitch, actively dribbling exactly one standard black-and-white soccer ball with one foot; the single ball is on the ground beside his foot, both hands are completely empty and away from the ball, both feet and his full body are visible, and his arms are naturally out for balance'
    : lowerPrompt.includes('bike') || lowerPrompt.includes('bicycle') || lowerPrompt.includes('cycling')
      ? 'Jason is actively riding a bicycle through Vice City, seated on the bike with both hands on the handlebars, wheels and the full bicycle clearly visible in a dynamic full-body action shot'
      : lowerPrompt.includes('joint') || lowerPrompt.includes('weed') || lowerPrompt.includes('cannabis') || lowerPrompt.includes('marijuana')
        ? 'Jason is visibly smoking one rolled cannabis joint held between his lips, with the lit joint clearly in his mouth and a natural plume of smoke; both hands are empty and the scene makes the joint unmistakable'
        : /\b(driv|drive|driving)\w*\b/.test(lowerPrompt) && (lowerPrompt.includes('car') || lowerPrompt.includes('vehicle') || lowerPrompt.includes('auto'))
          ? 'Jason is clearly driving one visible car through Vice City, seated in the driver\'s seat with both hands on the steering wheel, the dashboard, windshield, car body, and road visible; he is inside the car, not standing beside it'
          : lowerPrompt.includes('helicopter') || lowerPrompt.includes('chopper')
            ? 'Jason is visibly piloting one helicopter, seated in the cockpit with his hands on the controls; the cockpit, rotorcraft body, and Vice City skyline are clearly visible'
        : /\b(plane|airplane|aircraft|parachut|skydive|skydiving|freefall|free fall)\b/.test(lowerPrompt)
          && /\b(jump|jumping|jumped|fall|falling|drop|dropping|skydive|skydiving|parachut)\b/.test(lowerPrompt)
          ? 'Jason is clearly airborne in freefall immediately after jumping from the open door of one airplane high above Vice City; the airplane is large and unmistakably visible behind him, his full body is outside the aircraft in a dynamic skydiving pose, and a parachute is visibly deployed or strapped to his back'
            : lowerPrompt.includes('naked') || lowerPrompt.includes('nude') || lowerPrompt.includes('topless')
              ? 'Jason is with an adult nude woman in a tasteful, non-explicit cinematic scene; both adults are clearly visible, no sexual act is shown, and the composition remains non-graphic'
              : lowerPrompt.includes('smok')
                ? 'Jason is visibly smoking a cigarette, with the cigarette between his lips or fingers and a clear plume of smoke, shown in a natural full-body scene'
                : `Jason is clearly and literally performing this exact requested action: ${cleanedPrompt}; faithfully include every requested person, prop, location, and relationship, with the body position, hands, and environment needed to make it unmistakable; do not substitute the action or invent unrelated props`;
  const prompt = [
    `CRITICAL SCENE ACTION — show this first and make it unmistakable: ${actionDirection}`,
    `USER REQUEST — faithfully render this exact scene: ${cleanedPrompt}`,
    'A polished AAA open-world crime game screenshot inspired by Grand Theft Auto VI, set in Vice City',
    'the recurring protagonist Jason: tan athletic white male in his early 30s, square jaw, short dark-blond hair mostly hidden under a black baseball cap worn backwards, dark aviator sunglasses, light stubble, white sleeveless tank top, thick silver chain, black jacket slung over one shoulder',
    continuityGuard,
    "keep Jason's face, backwards cap, sunglasses, tank top, chain, and jacket consistent; only change the requested action and location",
    "make the requested action obvious with the correct pose, hands, props, and body position; for soccer use exactly one ball only, never put the ball in Jason's hands, and show no extra balls anywhere; the scene must be more important than a portrait",
    'wide cinematic in-game composition, full body or three-quarter body, sharp Jason in the foreground with a clearly visible Vice City background',
    'GTA-style Vice City atmosphere: saturated magenta and cyan neon, warm sunset or night lighting, palm trees, wet asphalt, Miami skyline, coastal roads, sports cars, gas stations, clubs, or city architecture appropriate to the request',
    'realistic game-rendered character and environment, dramatic lighting, crisp details, cinematic depth, not generic stock photography',
    `no words, captions, typography, readable signs, logos, watermark, user interface, extra soccer balls, two balls, ball in hands, holding a ball, juggling, goalkeeper pose, basketball, American football, unsafe driving pose, helicopter standing pose, explicit sexual activity, minors, ${!hasBallRequest ? 'any ball or sports equipment, ' : ''}jersey, shoulder holster, collared shirt, generic unrelated athlete, different character, naked Jason, shirtless Jason, missing clothing, or blurry empty background`,
  ].join(', ');

  const token = process.env.HUGGINGFACE_API_TOKEN || process.env.HF_TOKEN;
  if (!token) {
    sendJson(response, 503, { error: 'Hugging Face image generation is not configured on this server.' });
    return;
  }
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
  let lastError = 'Hugging Face image generation is not available.';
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
  console.error(`Hugging Face image generation failed: ${lastError}`);
  sendJson(response, 502, { error: 'Hugging Face could not generate this Jason scene.', details: lastError });
  return;

  const query = new URLSearchParams({
    width: '1024',
    height: '1024',
    model: 'flux',
    enhance: 'true',
    nologo: 'true',
    seed: String(Math.floor(Math.random() * 1_000_000)),
    negative_prompt: [
      'duplicate Jason',
      'generic unknown man',
      'naked Jason',
      'shirtless Jason',
      'missing clothing',
      !hasBallRequest ? 'ball, soccer ball, basketball, sports equipment' : '',
    ].filter(Boolean).join(', '),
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

    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) {
      console.error(`Pollinations image request returned non-image content: ${contentType || 'unknown'}`);
      sendJson(response, 502, { error: 'The image service returned an invalid image.' });
      return;
    }
    const image = Buffer.from(await upstream.arrayBuffer());
    if (!image.length) {
      sendJson(response, 502, { error: 'The image service returned an empty image.' });
      return;
    }
    response.writeHead(200, {
      'Cache-Control': 'no-store',
      'Content-Type': contentType,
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

const scamCasesDevApi: Plugin = {
  name: 'scam-cases-dev-api',
  configureServer(server) {
    server.middlewares.use('/api/scam-cases', (request, response) => {
      void handleScamCasesApi(request, response).catch((error) => {
        console.error('Scam case API failed', error);
        sendJson(response, 500, { error: 'The scam case archive is unavailable.' });
      });
    });
  },
};

const crewDevApi: Plugin = {
  name: 'crew-ledger-dev-api',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const requestPath = new URL(request.url || '/', 'http://localhost').pathname;
      if (!requestPath.startsWith('/api/crew/')) {
        next();
        return;
      }
      void handleCrewApi(request, response, requestPath).catch((error) => {
        console.error('Crew ledger API failed', error);
        sendJson(response, 500, { error: 'The crew ledger is unavailable.' });
      });
    });
  },
};

const casinoDevApi: Plugin = {
  name: 'casino-ledger-api',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const requestPath = new URL(request.url || '/', 'http://localhost').pathname;
      if (!requestPath.startsWith('/api/casino/')) {
        next();
        return;
      }
      void handleCasinoApi(request, response, requestPath).catch((error) => {
        console.error('Casino ledger API failed', error);
        sendJson(response, 500, { error: 'The casino ledger is unavailable.' });
      });
    });
  },
};

const sportsOffersDevApi: Plugin = {
  name: 'sports-offers-api',
  configureServer(server) {
    server.middlewares.use('/api/sports/house-board', async (request, response) => {
      if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET' });
        response.end('Method Not Allowed');
        return;
      }
      try {
        const board = await getHouseSportsBoard();
        sendJson(response, 200, {
          network: 'mainnet',
          source: 'sui-mainnet',
          ...board,
          fetchedAt: new Date().toISOString(),
        });
      } catch (error) {
        console.error('House sports board request failed', error);
        sendJson(response, 502, { error: 'The on-chain House sports board is temporarily unavailable.' });
      }
    });
    server.middlewares.use('/api/sports/offers', async (request, response) => {
      if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET' });
        response.end('Method Not Allowed');
        return;
      }
      try {
        const requestUrl = new URL(request.url || '/', 'http://localhost');
        const rawLimit = requestUrl.searchParams.get('limit');
        const limit = rawLimit ? Number(rawLimit) : 50;
        const [offers, accumulators] = await Promise.all([
          listOpenSportsOffers(limit),
          listOpenSportsAccumulatorOffers(limit),
        ]);
        sendJson(response, 200, {
          network: 'mainnet',
          source: 'sui-mainnet',
          offers,
          accumulators,
          fetchedAt: new Date().toISOString(),
        });
      } catch (error) {
        console.error('Open sports offer request failed', error);
        sendJson(response, 502, { error: 'The on-chain sports offer board is temporarily unavailable.' });
      }
    });
  },
};

const sportsFixturesDevApi: Plugin = {
  name: 'sports-fixtures-api',
  configureServer(server) {
    server.middlewares.use('/api/sports/fixtures', async (request, response) => {
      if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET' });
        response.end('Method Not Allowed');
        return;
      }
      try {
        const requestUrl = new URL(request.url || '/', 'http://localhost');
        const result = await getUpcomingSportsFixtures({
          sport: requestUrl.searchParams.get('sport') || '',
          league: requestUrl.searchParams.get('league') || '',
          days: requestUrl.searchParams.get('days') || 7,
        });
        sendJson(response, 200, result, {
          'Cache-Control': 'public, max-age=15, stale-while-revalidate=60',
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The fixture schedule is unavailable.';
        const status = /supported|window|days/i.test(message) ? 400 : 502;
        sendJson(response, status, { error: message });
      }
    });
  },
};

const sportsSettlementStatusDevApi: Plugin = {
  name: 'sports-settlement-status-api',
  configureServer(server) {
    server.middlewares.use('/api/sports/settlement-status', (request, response) => {
      if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET' });
        response.end('Method Not Allowed');
        return;
      }
      sendJson(response, 200, {
        enabled: false,
        ready: false,
        accumulatorReady: false,
        accumulatorReadinessReason: 'development_worker_not_running',
        houseReady: false,
        houseReadinessReason: 'development_worker_not_running',
        readinessReason: 'development_worker_not_running',
        lastSuccessAt: null,
      });
    });
  },
};

const adminApi: Plugin = {
  name: 'manual-admin-api',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const requestPath = new URL(request.url || '/', 'http://localhost').pathname;
      if (!requestPath.startsWith('/api/admin')) {
        next();
        return;
      }
      void handleAdminApi(request, response, requestPath).catch((error) => {
        console.error('Manual admin API failed', error);
        sendJson(response, 500, { error: 'The admin action could not be completed.' });
      });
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
        const manualItems = await loadManualNews();
        const body = JSON.stringify({
          items: mergeNewsItems(manualItems, news.items),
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
        const manualItems = await loadManualNews();
        if (manualItems.length) {
          const body = JSON.stringify({
            items: manualItems,
            lastUpdated: manualItems[0]?.createdAt || null,
            nextRefreshAt: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
            sourceStatus: 'manual',
          });
          response.writeHead(200, {
            'Cache-Control': 'no-store',
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Length': Buffer.byteLength(body),
          });
          response.end(body);
          return;
        }
        const body = JSON.stringify({
          items: replitNewsCache?.items || [],
          lastUpdated: replitNewsCache?.lastUpdated || null,
          nextRefreshAt: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
          sourceStatus: 'pending',
        });
        response.writeHead(200, {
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
    suiBetsBrandColorPlugin(),
    react(),
    tailwindcss(),
    adminApi,
    pollinationsDevApi,
    scamCasesDevApi,
    crewDevApi,
    casinoDevApi,
    sportsFixturesDevApi,
      sportsOffersDevApi,
      sportsSettlementStatusDevApi,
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
