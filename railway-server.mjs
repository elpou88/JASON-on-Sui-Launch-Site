import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { adminSessionCookie, expiredAdminSessionCookie, isAdminRequest, verifyAdminPassword } from "./admin-auth.mjs";
import { ensureDatabaseSchema } from "./db-store.mjs";
import { handleCasinoApi } from "./casino-store.mjs";
import { createManualNewsId, loadManualNews, saveManualNews } from "./manual-news-store.mjs";
import { loadScamCasesForCrew, upsertScamCase } from "./scam-case-store.mjs";
import { getCrew, joinCrew, publicCrewSummary, recordCrewProof } from "./crew-store.mjs";
import { resolveTwitterPost } from "./twitter-post.mjs";
import {
  getHouseSportsBoard,
  getSportsSettlementStatus,
  listOpenSportsAccumulatorOffers,
  listOpenSportsOffers,
  startSportsSettlementWorker,
} from "./sports-settlement.mjs";
import { getUpcomingSportsFixtures } from "./sports-fixtures.mjs";

const publicDir = resolve(
  fileURLToPath(new URL(".", import.meta.url)),
  "artifacts/jason-sui-launch/dist/public",
);
const port = Number(process.env.PORT || 3000);

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
};

const officialUsername = "jason_sui__";
const xNewsCacheTtlMs = 6 * 60 * 60 * 1000;
const xBearerTokenEnvNames = [
  "X_BEARER_TOKEN",
  "TWITTER_BEARER_TOKEN",
  "X_API_BEARER_TOKEN",
];
const xAccessTokenEnvNames = [
  "TWITTER_ACCESS_TOKEN",
  "X_ACCESS_TOKEN",
  "TWITTER_API_BEARER_TOKEN",
  "TWITTER_API_ACCESS_TOKEN",
  "X_TOKEN",
  "TWITTER_TOKEN",
];
const xTokenEnvNames = [...xBearerTokenEnvNames, ...xAccessTokenEnvNames];
let xAppTokenCache = null;
let xNewsCache = null;

function sendJson(response, statusCode, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  response.writeHead(statusCode, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    ...extraHeaders,
  });
  response.end(body);
}

function containsJasonGtaSignal(text) {
  return /\bjason\b|\$jason|#jason|@jason_sui__/i.test(text)
    && /\bgta\b|grand theft auto|open[- ]world|\bsui\b/i.test(text);
}

function engagementScore(post) {
  const metrics = post.public_metrics || {};
  return (metrics.like_count || 0)
    + (metrics.reply_count || 0) * 2
    + (metrics.retweet_count || 0) * 3
    + (metrics.quote_count || 0) * 2
    + Math.round((metrics.impression_count || 0) / 1000);
}

function titleFromText(text) {
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > 88 ? `${compact.slice(0, 85)}...` : compact;
}

function excerptFromText(text) {
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > 180 ? `${compact.slice(0, 177)}...` : compact;
}

function formatNewsDate(createdAt) {
  if (!createdAt) return "RECENT POST";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(createdAt)).toUpperCase();
}

const manualNewsColors = {
  Official: "#ddff3f",
  Community: "#67c7ff",
};

function textValue(value) {
  return typeof value === "string" ? value.trim() : "";
}

function xPostUrlFromText(value) {
  const match = value.match(/https?:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/[^\s<]+\/status\/\d+[^\s<]*/i);
  return match?.[0]?.replace(/[.,!?;:)\]}]+$/, "") || "";
}

async function manualNewsFromPayload(payload, existing) {
  const input = payload && typeof payload === "object" ? payload : {};
  const typedTitle = textValue(input.title);
  const typedExcerpt = textValue(input.excerpt);
  const sourceUrl = textValue(input.sourceUrl);
  const typedImageUrl = textValue(input.imageUrl);
  if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) {
    throw new Error("Source URL must start with http:// or https://.");
  }
  const isPastedImage = /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(typedImageUrl);
  if (typedImageUrl && !/^https?:\/\//i.test(typedImageUrl) && !isPastedImage) {
    throw new Error("Image URL must be a public http(s) link or a pasted image.");
  }
  if (isPastedImage && typedImageUrl.length > 1_800_000) {
    throw new Error("Pasted image is too large. Copy a smaller image and try again.");
  }
  const resolvedPost = sourceUrl && (!typedTitle || !typedExcerpt) ? await resolveTwitterPost(sourceUrl) : null;
  const title = typedTitle || resolvedPost?.title || "";
  const excerpt = typedExcerpt || resolvedPost?.text || "";
  const savedSourceUrl = sourceUrl || xPostUrlFromText(`${title}\n${excerpt}`);
  if (!title || !excerpt) {
    throw new Error("Paste a public X/Twitter post link, or enter both a headline and post text.");
  }
  if (title.length > 160 || excerpt.length > 4000) {
    throw new Error("The headline or full post text is too long.");
  }
  const createdAt = existing?.createdAt || resolvedPost?.createdAt || new Date().toISOString();
  const category = input.category === "Community" ? "Community" : "Official";
  return {
    id: existing?.id || createManualNewsId(),
    category,
    date: formatNewsDate(createdAt),
    title,
    excerpt,
    detail: textValue(input.detail).slice(0, 1000) || (resolvedPost ? `Full post pulled from ${resolvedPost.author}.` : "Published manually by the Jason City dispatch desk."),
    source: textValue(input.source).slice(0, 80) || resolvedPost?.author || "Manual dispatch",
    sourceUrl: savedSourceUrl,
    imageUrl: typedImageUrl || resolvedPost?.imageUrl || "",
    color: manualNewsColors[category],
    createdAt,
    engagement: 0,
  };
}

function mergeNewsItems(manualItems, xItems = []) {
  return [...manualItems, ...xItems].sort((left, right) => Date.parse(right.createdAt || "") - Date.parse(left.createdAt || ""));
}

function publicScamCaseFromPayload(payload) {
  const input = payload && typeof payload === "object" ? payload : {};
  const address = textValue(input.address);
  const targetAddress = textValue(input.targetAddress);
  const creatorAddress = textValue(input.creatorAddress);
  if (!/^0x[0-9a-fA-F]{1,64}$/.test(address)) throw new Error("A valid public Sui address is required.");
  if (targetAddress && !/^0x[0-9a-fA-F]{1,64}$/.test(targetAddress)) throw new Error("The saved target address is invalid.");
  if (creatorAddress && !/^0x[0-9a-fA-F]{1,64}$/.test(creatorAddress)) throw new Error("The saved creator address is invalid.");
  const signals = Array.isArray(input.signals)
    ? input.signals
      .filter((signal) => Boolean(signal) && typeof signal === "object")
      .map((signal) => ({
        label: textValue(signal.label).slice(0, 120),
        status: signal.status === "REVIEW" || signal.status === "OBSERVED" || signal.status === "NOT PROVEN" ? signal.status : "NOT PROVEN",
        detail: textValue(signal.detail).slice(0, 500),
      }))
      .filter((signal) => signal.label && signal.detail)
      .slice(0, 12)
    : [];
  if (!signals.some((signal) => signal.status === "REVIEW")) throw new Error("Only cases with a review signal are saved.");
  return {
    address,
    targetAddress: targetAddress || null,
    targetKind: input.targetKind === "package" ? "package" : input.targetKind === "object" ? "object" : null,
    targetType: textValue(input.targetType).slice(0, 500) || null,
    creatorAddress: creatorAddress || null,
    creatorSource: textValue(input.creatorSource).slice(0, 120) || null,
    previousTransaction: textValue(input.previousTransaction).slice(0, 100) || null,
    signals,
    balanceCount: Number.isFinite(input.balanceCount) ? Math.max(0, Math.min(50, Number(input.balanceCount))) : 0,
    outgoingCount: Number.isFinite(input.outgoingCount) ? Math.max(0, Math.min(20, Number(input.outgoingCount))) : 0,
    affectedCount: Number.isFinite(input.affectedCount) ? Math.max(0, Math.min(20, Number(input.affectedCount))) : 0,
  };
}

async function handleScamCasesApi(request, response) {
  if (request.method === "GET") {
    const crewId = crewIdFromRequest(request);
    sendJson(response, 200, { cases: await loadScamCasesForCrew(crewId) });
    return true;
  }
  if (request.method !== "POST") {
    response.writeHead(405, { Allow: "GET, POST" });
    response.end("Method Not Allowed");
    return true;
  }
  try {
    const crewId = crewIdFromRequest(request);
    const crew = await getCrew(crewId);
    if (!crew) {
      sendJson(response, 403, { error: "Join a crew before saving trace proof." });
      return true;
    }
    const caseFile = await upsertScamCase(publicScamCaseFromPayload(await readJson(request)), {
      crewId: crew.id,
      crewName: crew.name,
    });
    await recordCrewProof(crew.id, caseFile);
    sendJson(response, 201, { caseFile });
  } catch (error) {
    sendJson(response, 400, { error: error instanceof Error ? error.message : "Could not save this case." });
  }
  return true;
}

function crewIdFromRequest(request) {
  const cookieHeader = request.headers.cookie || "";
  const match = cookieHeader.match(/(?:^|;\s*)jason_crew_id=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function crewCookie(crewId) {
  return `jason_crew_id=${encodeURIComponent(crewId)}; Path=/; HttpOnly; SameSite=Lax`;
}

async function handleCrewApi(request, response, requestPath) {
  if (requestPath === "/api/crew/leaderboard") {
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" });
      response.end("Method Not Allowed");
      return true;
    }
    const { loadCrewRegistry } = await import("./crew-store.mjs");
    const registry = await loadCrewRegistry();
    const leaderboard = registry.crews
      .map(publicCrewSummary)
      .sort((left, right) => right.points - left.points || right.proofCount - left.proofCount || left.name.localeCompare(right.name))
      .slice(0, 50);
    sendJson(response, 200, { crews: leaderboard });
    return true;
  }
  if (requestPath === "/api/crew/me") {
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" });
      response.end("Method Not Allowed");
      return true;
    }
    const crew = await getCrew(crewIdFromRequest(request));
    sendJson(response, 200, { crew: crew ? publicCrewSummary(crew) : null, cases: crew ? await loadScamCasesForCrew(crew.id) : [] });
    return true;
  }
  if (requestPath !== "/api/crew/join") return false;
  if (request.method !== "POST") {
    response.writeHead(405, { Allow: "POST" });
    response.end("Method Not Allowed");
    return true;
  }
  try {
    const existingId = crewIdFromRequest(request);
    const crew = await joinCrew((await readJson(request)).name, existingId);
    sendJson(response, 200, { crew: publicCrewSummary(crew) }, { "Set-Cookie": crewCookie(crew.id) });
  } catch (error) {
    sendJson(response, 400, { error: error instanceof Error ? error.message : "Could not join the crew." });
  }
  return true;
}

async function handleAdminApi(request, response, requestPath) {
  if (requestPath === "/api/admin/login") {
    if (request.method !== "POST") {
      response.writeHead(405, { Allow: "POST" });
      response.end("Method Not Allowed");
      return true;
    }
    let payload;
    try {
      payload = await readJson(request);
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : "Invalid request." });
      return true;
    }
    const result = verifyAdminPassword(payload?.password);
    if (!result.configured) {
      sendJson(response, 503, { error: "Admin is not configured. Add ADMIN_PASSWORD to this Railway service, then redeploy." });
      return true;
    }
    if (!result.ok) {
      sendJson(response, 401, { error: "That admin password is not correct." });
      return true;
    }
    sendJson(response, 200, { ok: true }, { "Set-Cookie": adminSessionCookie(request) });
    return true;
  }

  if (requestPath === "/api/admin/logout") {
    if (request.method !== "POST") {
      response.writeHead(405, { Allow: "POST" });
      response.end("Method Not Allowed");
      return true;
    }
    sendJson(response, 200, { ok: true }, { "Set-Cookie": expiredAdminSessionCookie() });
    return true;
  }

  if (!requestPath.startsWith("/api/admin/posts")) return false;
  if (!isAdminRequest(request)) {
    sendJson(response, 401, { error: "Admin login required." });
    return true;
  }

  const collectionPath = requestPath === "/api/admin/posts";
  const postId = collectionPath ? "" : decodeURIComponent(requestPath.slice("/api/admin/posts/".length));
  const items = await loadManualNews();

  if (request.method === "GET" && collectionPath) {
    sendJson(response, 200, { items });
    return true;
  }

  if (request.method === "POST" && collectionPath) {
    try {
      const item = await manualNewsFromPayload(await readJson(request));
      await saveManualNews([item, ...items]);
      sendJson(response, 201, { item });
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : "Could not publish the post." });
    }
    return true;
  }

  const itemIndex = items.findIndex((item) => item.id === postId);
  if (itemIndex < 0) {
    sendJson(response, 404, { error: "Manual post not found." });
    return true;
  }

  if (request.method === "PUT" || request.method === "PATCH") {
    try {
      const item = await manualNewsFromPayload(await readJson(request), items[itemIndex]);
      const nextItems = [...items];
      nextItems[itemIndex] = item;
      await saveManualNews(nextItems);
      sendJson(response, 200, { item });
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : "Could not update the post." });
    }
    return true;
  }

  if (request.method === "DELETE") {
    await saveManualNews(items.filter((item) => item.id !== postId));
    sendJson(response, 200, { ok: true });
    return true;
  }

  response.writeHead(405, { Allow: "GET, PUT, PATCH, DELETE" });
  response.end("Method Not Allowed");
  return true;
}

function readEnv(name) {
  const value = process.env[name]?.trim().replace(/^['"]|['"]$/g, "");
  return value || "";
}

async function getXAuthorization() {
  const directBearer = xBearerTokenEnvNames.map(readEnv).find(Boolean);
  if (directBearer) return `Bearer ${directBearer.replace(/^Bearer\s+/i, "")}`;

  const apiKey = readEnv("TWITTER_API_KEY");
  const apiSecret = readEnv("TWITTER_API_SECRET");
  if (apiKey && apiSecret) {
    if (xAppTokenCache && xAppTokenCache.expiresAt > Date.now()) {
      return `Bearer ${xAppTokenCache.token}`;
    }

    const upstream = await fetch("https://api.twitter.com/oauth2/token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body: "grant_type=client_credentials",
    });
    const responseText = await upstream.text().catch(() => "");
    if (!upstream.ok) {
      throw new Error(`X app-token exchange failed with ${upstream.status}`);
    }
    let tokenPayload;
    try {
      tokenPayload = JSON.parse(responseText);
    } catch {
      throw new Error("X app-token exchange returned invalid JSON");
    }
    const token = typeof tokenPayload?.access_token === "string" ? tokenPayload.access_token.trim() : "";
    if (!token) throw new Error("X app-token exchange returned no access token");
    const expiresIn = Number(tokenPayload?.expires_in);
    xAppTokenCache = {
      token,
      expiresAt: Date.now() + (Number.isFinite(expiresIn) && expiresIn > 60 ? (expiresIn - 60) * 1000 : 60 * 60 * 1000),
    };
    return `Bearer ${token}`;
  }

  const legacyAccessToken = xAccessTokenEnvNames.map(readEnv).find(Boolean);
  if (legacyAccessToken) return `Bearer ${legacyAccessToken.replace(/^Bearer\s+/i, "")}`;

  throw new Error(`No X credentials found. Set a bearer token (${xTokenEnvNames.join(", ")}) or TWITTER_API_KEY plus TWITTER_API_SECRET`);
}

async function readXForRailway(path, query) {
  const authorization = await getXAuthorization();
  if (!authorization) {
    throw new Error("No X authorization available");
  }

  const queryString = new URLSearchParams(query).toString();
  const upstream = await fetch(`https://api.x.com${path}?${queryString}`, {
    headers: {
      Accept: "application/json",
      Authorization: authorization,
    },
  });
  if (!upstream.ok) {
    const responseText = await upstream.text().catch(() => "");
    let detail = "";
    try {
      const errorPayload = JSON.parse(responseText);
      detail = errorPayload.detail
        || errorPayload.title
        || errorPayload.errors?.[0]?.message
        || "";
    } catch {
      detail = "";
    }
    throw new Error(`X API request failed with ${upstream.status}${detail ? `: ${detail}` : ""}`);
  }
  return upstream.json();
}

function toRailwayNewsItem(post, category, username) {
  const createdAt = post.created_at || new Date().toISOString();
  const authorPath = username || "i";
  return {
    id: `x-${post.id}`,
    category,
    date: formatNewsDate(post.created_at),
    title: titleFromText(post.text),
    excerpt: excerptFromText(post.text),
    detail: category === "Official"
      ? "Published by the official Jason X account. Follow the post for the source thread and current launch context."
      : "Public community post matched to the Jason/GTA/Sui signal. Open the original post to review the author and full context.",
    source: category === "Official" ? "Official X" : "Jason community on X",
    sourceUrl: `https://x.com/${authorPath}/status/${post.id}`,
    imageUrl: "",
    color: category === "Official" ? "#ddff3f" : "#67c7ff",
    createdAt,
    engagement: engagementScore(post),
  };
}

function imageUrlFromMedia(post, media = []) {
  const mediaKeys = post.attachments?.media_keys || [];
  const match = media.find((candidate) => mediaKeys.includes(candidate.media_key));
  return match?.url || match?.preview_image_url || "";
}

async function getRailwayNews() {
  if (xNewsCache && xNewsCache.expiresAt > Date.now()) {
    return xNewsCache;
  }

  const [userLookupResult, communityResult] = await Promise.allSettled([
    readXForRailway(`/2/users/by/username/${officialUsername}`, {
      "user.fields": "name,username",
    }),
    readXForRailway("/2/tweets/search/recent", {
      query: '("$JASON" OR #JASON OR @jason_sui__) (GTA OR "Grand Theft Auto" OR "open world" OR Sui) -is:retweet -is:reply',
      max_results: "25",
      "tweet.fields": "created_at,public_metrics,author_id,attachments",
      expansions: "author_id,attachments.media_keys",
      "media.fields": "media_key,type,url,preview_image_url",
      "user.fields": "name,username",
    }),
  ]);

  const failures = [];
  const userLookup = userLookupResult.status === "fulfilled" ? userLookupResult.value : null;
  const officialUser = userLookup?.data;
  if (userLookupResult.status === "rejected") {
    failures.push(`official account lookup: ${userLookupResult.reason?.message || "request failed"}`);
  }

  let officialResponse = null;
  if (officialUser?.id) {
    try {
      officialResponse = await readXForRailway(`/2/users/${officialUser.id}/tweets`, {
        max_results: "20",
        exclude: "retweets,replies",
        "tweet.fields": "created_at,public_metrics,author_id,attachments",
        expansions: "author_id,attachments.media_keys",
        "media.fields": "media_key,type,url,preview_image_url",
      });
    } catch (error) {
      failures.push(`official posts: ${error instanceof Error ? error.message : "request failed"}`);
    }
  }

  const communityResponse = communityResult.status === "fulfilled" ? communityResult.value : null;
  if (communityResult.status === "rejected") {
    failures.push(`community search: ${communityResult.reason?.message || "request failed"}`);
  }

  const officialPosts = (Array.isArray(officialResponse?.data) ? officialResponse.data : [])
    .sort((a, b) => Date.parse(b.created_at || "") - Date.parse(a.created_at || ""))
    .slice(0, 4)
    .map((post) => {
      const item = toRailwayNewsItem(post, "Official", officialUser?.username);
      item.imageUrl = imageUrlFromMedia(post, officialResponse?.includes?.media);
      return item;
    });
  const users = new Map((communityResponse?.includes?.users || []).map((user) => [user.id, user]));
  const communityPosts = (Array.isArray(communityResponse?.data) ? communityResponse.data : [])
    .filter((post) => containsJasonGtaSignal(post.text) && post.author_id !== officialUser?.id)
    .sort((a, b) => engagementScore(b) - engagementScore(a))
    .slice(0, 4)
    .map((post) => {
      const item = toRailwayNewsItem(post, "Community", users.get(post.author_id || "")?.username);
      item.imageUrl = imageUrlFromMedia(post, communityResponse?.includes?.media);
      return item;
    });
  const items = [...officialPosts, ...communityPosts]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  if (!items.length && failures.length) {
    throw new Error(failures.join(" | "));
  }

  xNewsCache = {
    expiresAt: Date.now() + xNewsCacheTtlMs,
    lastUpdated: new Date().toISOString(),
    items,
  };
  return xNewsCache;
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 2_000_000) {
        reject(new Error("Request body is too large"));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("Request body must be valid JSON"));
      }
    });
    request.on("error", reject);
  });
}

async function generateImage(request, response) {
  if (request.method !== "POST") {
    response.writeHead(405, { Allow: "POST" });
    response.end("Method Not Allowed");
    return;
  }

  let payload;
  try {
    payload = await readJson(request);
  } catch (error) {
    sendJson(response, 400, { error: error instanceof Error ? error.message : "Invalid request." });
    return;
  }

  const requestedPrompt = typeof payload.prompt === "string" ? payload.prompt.trim() : "";
  if (!requestedPrompt || requestedPrompt.length > 12_000) {
    sendJson(response, 400, { error: "Please provide a scene description up to 12,000 characters." });
    return;
  }
  const cleanedPrompt = requestedPrompt.replace(/^jason\s+/i, "").trim() || "smoking outside a neon Vice City convenience store at night";
  const lowerPrompt = cleanedPrompt.toLowerCase();
  const hasBallRequest = /\b(ball|football|soccer|basketball|rugby|tennis)\b/.test(lowerPrompt);
  const hasNudityRequest = /\b(naked|nude|nudity|topless)\b/.test(lowerPrompt);
  const continuityGuard = [
    "continuity lock: Jason must be clearly visible as the same recognizable character, exactly once, fully clothed in his locked outfit",
    !hasBallRequest ? "do not add any ball, sports equipment, or sports action because none was requested" : "",
    !hasNudityRequest ? "do not make Jason naked, shirtless, or missing clothing" : "",
    "do not replace Jason with a generic unknown man",
  ].filter(Boolean).join("; ");
  const actionDirection = lowerPrompt.includes("football") || lowerPrompt.includes("soccer")
    ? "Jason is playing association football (soccer) on a football pitch, actively dribbling exactly one standard black-and-white soccer ball with one foot; the single ball is on the ground beside his foot, both hands are completely empty and away from the ball, both feet and his full body are visible, and his arms are naturally out for balance"
    : lowerPrompt.includes("bike") || lowerPrompt.includes("bicycle") || lowerPrompt.includes("cycling")
      ? "Jason is actively riding a bicycle through Vice City, seated on the bike with both hands on the handlebars, wheels and the full bicycle clearly visible in a dynamic full-body action shot"
      : lowerPrompt.includes("joint") || lowerPrompt.includes("weed") || lowerPrompt.includes("cannabis") || lowerPrompt.includes("marijuana")
        ? "Jason is visibly smoking one rolled cannabis joint held between his lips, with the lit joint clearly in his mouth and a natural plume of smoke; both hands are empty and the scene makes the joint unmistakable"
        : /\b(driv|drive|driving)\w*\b/.test(lowerPrompt) && (lowerPrompt.includes("car") || lowerPrompt.includes("vehicle") || lowerPrompt.includes("auto"))
          ? "Jason is clearly driving one visible car through Vice City, seated in the driver's seat with both hands on the steering wheel, the dashboard, windshield, car body, and road visible; he is inside the car, not standing beside it"
          : lowerPrompt.includes("helicopter") || lowerPrompt.includes("chopper")
            ? "Jason is visibly piloting one helicopter, seated in the cockpit with his hands on the controls; the cockpit, rotorcraft body, and Vice City skyline are clearly visible"
        : /\b(plane|airplane|aircraft|parachut|skydive|skydiving|freefall|free fall)\b/.test(lowerPrompt)
          && /\b(jump|jumping|jumped|fall|falling|drop|dropping|skydive|skydiving|parachut)\b/.test(lowerPrompt)
          ? "Jason is clearly airborne in freefall immediately after jumping from the open door of one airplane high above Vice City; the airplane is large and unmistakably visible behind him, his full body is outside the aircraft in a dynamic skydiving pose, and a parachute is visibly deployed or strapped to his back"
            : lowerPrompt.includes("naked") || lowerPrompt.includes("nude") || lowerPrompt.includes("topless")
              ? "Jason is with an adult nude woman in a tasteful, non-explicit cinematic scene; both adults are clearly visible, no sexual act is shown, and the composition remains non-graphic"
              : lowerPrompt.includes("smok")
                ? "Jason is visibly smoking a cigarette, with the cigarette between his lips or fingers and a clear plume of smoke, shown in a natural full-body scene"
                : `Jason is clearly and literally performing this exact requested action: ${cleanedPrompt}; faithfully include every requested person, prop, location, and relationship, with the body position, hands, and environment needed to make it unmistakable; do not substitute the action or invent unrelated props`;
  const prompt = [
    `CRITICAL SCENE ACTION — show this first and make it unmistakable: ${actionDirection}`,
    `USER REQUEST — faithfully render this exact scene: ${cleanedPrompt}`,
    "A polished AAA open-world crime game screenshot inspired by Grand Theft Auto VI, set in Vice City",
    "the recurring protagonist Jason: tan athletic white male in his early 30s, square jaw, short dark-blond hair mostly hidden under a black baseball cap worn backwards, dark aviator sunglasses, light stubble, white sleeveless tank top, thick silver chain, black jacket slung over one shoulder",
    continuityGuard,
    "keep Jason's face, backwards cap, sunglasses, tank top, chain, and jacket consistent; only change the requested action and location",
    "make the requested action obvious with the correct pose, hands, props, and body position; for soccer use exactly one ball only, never put the ball in Jason's hands, and show no extra balls anywhere; the scene must be more important than a portrait",
    "wide cinematic in-game composition, full body or three-quarter body, sharp Jason in the foreground with a clearly visible Vice City background",
    "GTA-style Vice City atmosphere: saturated magenta and cyan neon, warm sunset or night lighting, palm trees, wet asphalt, Miami skyline, coastal roads, sports cars, gas stations, clubs, or city architecture appropriate to the request",
    "realistic game-rendered character and environment, dramatic lighting, crisp details, cinematic depth, not generic stock photography",
    `no words, captions, typography, readable signs, logos, watermark, user interface, extra soccer balls, two balls, ball in hands, holding a ball, juggling, goalkeeper pose, basketball, American football, unsafe driving pose, helicopter standing pose, explicit sexual activity, minors, ${!hasBallRequest ? "any ball or sports equipment, " : ""}jersey, shoulder holster, collared shirt, generic unrelated athlete, different character, naked Jason, shirtless Jason, missing clothing, or blurry empty background`,
  ].join(", ");

  const token = process.env.HUGGINGFACE_API_TOKEN || process.env.HF_TOKEN;
  if (!token) {
    sendJson(response, 503, { error: "Hugging Face image generation is not configured on this server." });
    return;
  }
  const inferenceCandidates = [
      {
        endpoint: "https://router.huggingface.co/fal-ai/fal-ai/flux/dev",
        body: {
          prompt,
          image_size: "square_hd",
          num_inference_steps: 8,
          guidance_scale: 3.5,
          num_images: 1,
        },
      },
      {
        endpoint: "https://router.huggingface.co/nscale/v1/images/generations",
        body: {
          prompt,
          model: "black-forest-labs/FLUX.1-schnell",
          width: 1024,
          height: 1024,
          response_format: "b64_json",
        },
      },
  ];
  let lastError = "Hugging Face image generation is not available.";
  for (const candidate of inferenceCandidates) {
      const { endpoint } = candidate;
      try {
        const upstream = await fetch(endpoint, {
          method: "POST",
          headers: {
            Accept: "image/*",
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(candidate.body),
        });
        if (upstream.ok) {
          const contentType = upstream.headers.get("content-type") || "";
          if (contentType.startsWith("image/")) {
            const image = Buffer.from(await upstream.arrayBuffer());
            response.writeHead(200, {
              "Cache-Control": "no-store",
              "Content-Type": contentType,
              "Content-Length": image.length,
            });
            response.end(image);
            return;
          }

          const result = JSON.parse(await upstream.text());
          const base64Image = result?.data?.[0]?.b64_json;
          const imageUrl = result?.images?.[0]?.url || result?.output?.[0];
          if (typeof base64Image === "string") {
            const image = Buffer.from(base64Image, "base64");
            response.writeHead(200, {
              "Cache-Control": "no-store",
              "Content-Type": "image/jpeg",
              "Content-Length": image.length,
            });
            response.end(image);
            return;
          }
          if (typeof imageUrl === "string") {
            const imageResponse = await fetch(imageUrl);
            if (imageResponse.ok) {
              const image = Buffer.from(await imageResponse.arrayBuffer());
              response.writeHead(200, {
                "Cache-Control": "no-store",
                "Content-Type": imageResponse.headers.get("content-type") || "image/jpeg",
                "Content-Length": image.length,
              });
              response.end(image);
              return;
            }
          }
          lastError = `${endpoint} returned a response without image data.`;
          continue;
        }
        const responseText = await upstream.text().catch(() => "");
        try {
          const errorPayload = JSON.parse(responseText);
          lastError = `${endpoint} returned ${upstream.status}: ${errorPayload.error || errorPayload.message || "provider rejected the request"}`;
        } catch {
          lastError = `${endpoint} returned ${upstream.status}.`;
        }
      } catch {
        lastError = `${endpoint} could not be reached.`;
      }
    }
  console.error(`Hugging Face image generation failed: ${lastError}`);
  sendJson(response, 502, { error: "Hugging Face could not generate this Jason scene.", details: lastError });
  return;

  const query = new URLSearchParams({
    width: "1024",
    height: "1024",
    model: "flux",
    enhance: "true",
    nologo: "true",
    seed: String(Math.floor(Math.random() * 1_000_000)),
    negative_prompt: [
      "duplicate Jason",
      "generic unknown man",
      "naked Jason",
      "shirtless Jason",
      "missing clothing",
      !hasBallRequest ? "ball, soccer ball, basketball, sports equipment" : "",
    ].filter(Boolean).join(", "),
  });

  try {
    const upstream = await fetch(
      `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?${query.toString()}`,
      { headers: { Accept: "image/*" } },
    );
    if (!upstream.ok) {
      console.error(`Pollinations image request failed with ${upstream.status}`);
      sendJson(response, upstream.status === 429 ? 429 : 502, {
        error: upstream.status === 429
          ? "The image service is busy. Please try again in a moment."
          : "The image service could not generate that scene.",
      });
      return;
    }

    const contentType = upstream.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) {
      console.error(`Pollinations image request returned non-image content: ${contentType || "unknown"}`);
      sendJson(response, 502, { error: "The image service returned an invalid image." });
      return;
    }
    const image = Buffer.from(await upstream.arrayBuffer());
    if (!image.length) {
      sendJson(response, 502, { error: "The image service returned an empty image." });
      return;
    }
    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": contentType,
      "Content-Length": image.length,
    });
    response.end(image);
  } catch (error) {
    console.error("Pollinations image request errored", error);
    sendJson(response, 502, { error: "The image service is unavailable. Please try again." });
  }
}

function isInsidePublicDir(filePath) {
  return filePath === publicDir || filePath.startsWith(`${publicDir}/`);
}

async function fileExists(filePath) {
  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}

function sendFile(response, filePath) {
  response.writeHead(200, {
    "Cache-Control": filePath.endsWith("index.html")
      ? "no-cache"
      : "public, max-age=31536000, immutable",
    "Content-Type": contentTypes[extname(filePath)] || "application/octet-stream",
  });
  createReadStream(filePath).pipe(response);
}

const server = createServer(async (request, response) => {
  const requestPath = decodeURIComponent((request.url || "/").split("?")[0]);
  if (await handleCrewApi(request, response, requestPath)) {
    return;
  }
  if (await handleAdminApi(request, response, requestPath)) {
    return;
  }
  if (await handleCasinoApi(request, response, requestPath)) {
    return;
  }
  if (requestPath === "/api/scam-cases") {
    await handleScamCasesApi(request, response);
    return;
  }
  if (requestPath === "/api/news") {
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" });
      response.end("Method Not Allowed");
      return;
    }
    const manualItems = await loadManualNews();
    try {
      const news = await getRailwayNews();
      sendJson(response, 200, {
        items: mergeNewsItems(manualItems, news.items),
        lastUpdated: news.lastUpdated,
        nextRefreshAt: new Date(news.expiresAt).toISOString(),
      });
    } catch (error) {
      console.error("X news feed request failed", error);
      if (manualItems.length) {
        sendJson(response, 200, {
          items: manualItems,
          lastUpdated: manualItems[0]?.createdAt || null,
          nextRefreshAt: new Date(Date.now() + xNewsCacheTtlMs).toISOString(),
          sourceStatus: "manual",
        });
        return;
      }
      sendJson(response, 200, {
        items: mergeNewsItems(manualItems, xNewsCache?.items || []),
        lastUpdated: xNewsCache?.lastUpdated || null,
        nextRefreshAt: new Date(Date.now() + xNewsCacheTtlMs).toISOString(),
        sourceStatus: "pending",
      });
    }
    return;
  }
  if (requestPath === "/api/generate-image") {
    await generateImage(request, response);
    return;
  }
  if (requestPath === "/api/sports/settlement-status") {
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" });
      response.end("Method Not Allowed");
      return;
    }
    sendJson(response, 200, getSportsSettlementStatus());
    return;
  }

  if (requestPath === "/api/sports/fixtures") {
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" });
      response.end("Method Not Allowed");
      return;
    }
    try {
      const requestUrl = new URL(request.url || "/", "http://localhost");
      const result = await getUpcomingSportsFixtures({
        sport: requestUrl.searchParams.get("sport") || "",
        league: requestUrl.searchParams.get("league") || "",
        days: requestUrl.searchParams.get("days") || 7,
      });
      sendJson(response, 200, result, {
        "Cache-Control": "public, max-age=15, stale-while-revalidate=60",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "The fixture schedule is unavailable.";
      const status = /supported|window|days/i.test(message) ? 400 : 502;
      sendJson(response, status, { error: message });
    }
    return;
  }

  if (requestPath === "/api/sports/house-board") {
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" });
      response.end("Method Not Allowed");
      return;
    }
    try {
      const board = await getHouseSportsBoard();
      sendJson(response, 200, {
        network: "mainnet",
        source: "sui-mainnet",
        ...board,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("House sports board request failed", error);
      sendJson(response, 502, { error: "The on-chain House sports board is temporarily unavailable." });
    }
    return;
  }

  if (requestPath === "/api/sports/offers") {
    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET" });
      response.end("Method Not Allowed");
      return;
    }
    try {
      const rawLimit = new URL(request.url || "/", "http://localhost").searchParams.get("limit");
      const limit = rawLimit ? Number(rawLimit) : 50;
      const [offers, accumulators] = await Promise.all([
        listOpenSportsOffers(limit),
        listOpenSportsAccumulatorOffers(limit),
      ]);
      sendJson(response, 200, {
        network: "mainnet",
        source: "sui-mainnet",
        offers,
        accumulators,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Open sports offer request failed", error);
      sendJson(response, 502, { error: "The on-chain sports offer board is temporarily unavailable." });
    }
    return;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" });
    response.end("Method Not Allowed");
    return;
  }

  const relativePath = normalize(requestPath).replace(/^(\.\.(\/|\\|$))+/, "");
  let filePath = resolve(join(publicDir, relativePath));

  if (!isInsidePublicDir(filePath) || !(await fileExists(filePath))) {
    filePath = join(publicDir, "index.html");
  }

  if (!(await fileExists(filePath))) {
    response.writeHead(503);
    response.end("The site build is unavailable.");
    return;
  }

  if (request.method === "HEAD") {
    response.writeHead(200, {
      "Cache-Control": filePath.endsWith("index.html")
        ? "no-cache"
        : "public, max-age=31536000, immutable",
      "Content-Type":
        contentTypes[extname(filePath)] || "application/octet-stream",
    });
    response.end();
    return;
  }

  sendFile(response, filePath);
});

async function startServer() {
  await ensureDatabaseSchema();
  await startSportsSettlementWorker();
  server.listen(port, "0.0.0.0", () => {
    console.log(`JASON launch site listening on port ${port}`);
  });
}

startServer().catch((error) => {
  console.error("JASON launch site could not initialize PostgreSQL", error);
  process.exitCode = 1;
});