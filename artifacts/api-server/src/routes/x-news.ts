import { Router, type IRouter } from "express";
import { ReplitConnectors } from "@replit/connectors-sdk";

const router: IRouter = Router();
const connectors = new ReplitConnectors();
const officialUsername = "jason_sui__";
const cacheTtlMs = 6 * 60 * 60 * 1000;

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

type XUser = {
  id: string;
  name: string;
  username: string;
};

type XResponse = {
  data?: XPost[] | XUser;
  includes?: { users?: XUser[] };
};

type NewsItem = {
  id: string;
  category: "Official" | "Community";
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

let cachedNews: { expiresAt: number; lastUpdated: string; items: NewsItem[] } | null = null;

function containsJasonGtaSignal(text: string) {
  return /\bjason\b|\$jason|#jason|@jason_sui__/i.test(text)
    && /\bgta\b|grand theft auto|open[- ]world|\bsui\b/i.test(text);
}

function engagementScore(post: XPost) {
  const metrics = post.public_metrics || {};
  return (metrics.like_count || 0)
    + (metrics.reply_count || 0) * 2
    + (metrics.retweet_count || 0) * 3
    + (metrics.quote_count || 0) * 2
    + Math.round((metrics.impression_count || 0) / 1000);
}

function titleFromText(text: string) {
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > 88 ? `${compact.slice(0, 85)}...` : compact;
}

function excerptFromText(text: string) {
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > 180 ? `${compact.slice(0, 177)}...` : compact;
}

function formatDate(createdAt?: string) {
  if (!createdAt) return "RECENT POST";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(createdAt)).toUpperCase();
}

async function readX(path: string, query: Record<string, string>) {
  const queryString = new URLSearchParams(query).toString();
  const response = await connectors.proxy("x", `${path}?${queryString}`, { method: "GET" });
  if (!response.ok) {
    throw new Error(`X API request failed with ${response.status}`);
  }
  return response.json() as Promise<XResponse>;
}

function toNewsItem(post: XPost, category: NewsItem["category"], username: string): NewsItem {
  const createdAt = post.created_at || new Date().toISOString();
  const engagement = engagementScore(post);
  return {
    id: `x-${post.id}`,
    category,
    date: formatDate(post.created_at),
    title: titleFromText(post.text),
    excerpt: excerptFromText(post.text),
    detail: category === "Official"
      ? "Published by the official Jason X account. Follow the post for the source thread and current launch context."
      : "Public community post matched to the Jason/GTA/Sui signal. Open the original post to review the author and full context.",
    source: category === "Official" ? "Official X" : "Jason community on X",
    sourceUrl: `https://x.com/${username}/status/${post.id}`,
    color: category === "Official" ? "#ddff3f" : "#67c7ff",
    createdAt,
    engagement,
  };
}

router.get("/news", async (_request, response) => {
  if (cachedNews && cachedNews.expiresAt > Date.now()) {
    response.setHeader("Cache-Control", "public, max-age=300");
    response.json({
      items: cachedNews.items,
      lastUpdated: cachedNews.lastUpdated,
      nextRefreshAt: new Date(cachedNews.expiresAt).toISOString(),
    });
    return;
  }

  try {
    const userLookup = await readX(`/2/users/by/username/${officialUsername}`, {
      "user.fields": "name,username",
    });
    const officialUser = (userLookup.data && !Array.isArray(userLookup.data)) ? userLookup.data : null;
    if (!officialUser) {
      throw new Error("The official Jason X account could not be found.");
    }

    const [officialResponse, communityResponse] = await Promise.all([
      readX(`/2/users/${officialUser.id}/tweets`, {
        max_results: "20",
        exclude: "retweets,replies",
        "tweet.fields": "created_at,public_metrics,author_id",
      }),
      readX("/2/tweets/search/recent", {
        query: '("$JASON" OR #JASON OR @jason_sui__) (GTA OR "Grand Theft Auto" OR "open world" OR Sui) -is:retweet -is:reply',
        max_results: "50",
        sort_order: "relevancy",
        "tweet.fields": "created_at,public_metrics,author_id",
        expansions: "author_id",
        "user.fields": "name,username",
      }),
    ]);

    const officialPosts = (Array.isArray(officialResponse.data) ? officialResponse.data : [])
      .filter((post) => containsJasonGtaSignal(post.text))
      .sort((a, b) => Date.parse(b.created_at || "") - Date.parse(a.created_at || ""))
      .slice(0, 4)
      .map((post) => toNewsItem(post, "Official", officialUser.username));

    const users = new Map((communityResponse.includes?.users || []).map((user) => [user.id, user]));
    const communityPosts = (Array.isArray(communityResponse.data) ? communityResponse.data : [])
      .filter((post) => containsJasonGtaSignal(post.text) && post.author_id !== officialUser.id)
      .sort((a, b) => engagementScore(b) - engagementScore(a))
      .slice(0, 4)
      .map((post) => toNewsItem(post, "Community", users.get(post.author_id || "")?.username || "i"));

    const items = [...officialPosts, ...communityPosts].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    cachedNews = {
      expiresAt: Date.now() + cacheTtlMs,
      lastUpdated: new Date().toISOString(),
      items,
    };
    response.setHeader("Cache-Control", "public, max-age=300");
    response.json({
      items,
      lastUpdated: cachedNews.lastUpdated,
      nextRefreshAt: new Date(cachedNews.expiresAt).toISOString(),
    });
  } catch (error) {
    console.error("X news feed request failed", error);
    response.status(502).json({
      error: "The X news feed is temporarily unavailable.",
      items: cachedNews?.items || [],
      lastUpdated: cachedNews?.lastUpdated || null,
    });
  }
});

export default router;