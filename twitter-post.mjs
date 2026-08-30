function decodeHtml(value) {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\u00a0/g, " ")
    .trim();
}

function firstImageUrl(payload) {
  const candidates = [
    ...(Array.isArray(payload?.mediaDetails) ? payload.mediaDetails : [])
      .filter((media) => media?.type === "photo")
      .flatMap((media) => [media?.media_url_https, media?.media_url, media?.url]),
    ...(Array.isArray(payload?.photos) ? payload.photos : []).flatMap((photo) => [photo?.url, photo?.image_url]),
    payload?.image,
  ];
  return candidates.find((value) => typeof value === "string" && /^https?:\/\//i.test(value)) || "";
}

export function twitterPostId(sourceUrl) {
  try {
    const url = new URL(sourceUrl);
    if (!["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"].includes(url.hostname.toLowerCase())) return "";
    const match = url.pathname.match(/\/status\/(\d+)/i);
    return match?.[1] || "";
  } catch {
    return "";
  }
}

function titleFromPostText(text) {
  const firstLine = text.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || "Jason City dispatch";
  return firstLine.length > 96 ? `${firstLine.slice(0, 93)}...` : firstLine;
}

export async function resolveTwitterPost(sourceUrl) {
  const id = twitterPostId(sourceUrl);
  if (!id) throw new Error("Paste a public X/Twitter post link ending in /status/...");

  try {
    const syndicationResponse = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en`, {
      headers: { Accept: "application/json", "User-Agent": "Jason-City-Dispatch/1.0" },
    });
    if (syndicationResponse.ok) {
      const payload = await syndicationResponse.json();
      const text = typeof payload?.text === "string" ? payload.text.trim() : "";
      if (text) {
        return {
          id,
          text,
          title: titleFromPostText(text),
          author: payload?.user?.screen_name ? `@${payload.user.screen_name} on X` : "X post",
          createdAt: typeof payload?.created_at === "string" ? new Date(payload.created_at).toISOString() : new Date().toISOString(),
          imageUrl: firstImageUrl(payload),
        };
      }
    }
  } catch {
    // Try the public oEmbed response below.
  }

  try {
    const oembedResponse = await fetch(`https://publish.twitter.com/oembed?url=${encodeURIComponent(sourceUrl)}&omit_script=1`, {
      headers: { Accept: "application/json", "User-Agent": "Jason-City-Dispatch/1.0" },
    });
    if (oembedResponse.ok) {
      const payload = await oembedResponse.json();
      const text = typeof payload?.html === "string"
        ? decodeHtml(payload.html.replace(/<script[\s\S]*?<\/script>/gi, ""))
        : "";
      if (text) {
        return {
          id,
          text,
          title: titleFromPostText(text),
          author: typeof payload?.author_name === "string" ? `${payload.author_name} on X` : "X post",
          createdAt: new Date().toISOString(),
          imageUrl: "",
        };
      }
    }
  } catch {
    // Report a single actionable error below.
  }

  throw new Error("That X/Twitter post could not be read. Make sure it is public, then try again.");
}