import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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

function sendJson(response, statusCode, data) {
  const body = JSON.stringify(data);
  response.writeHead(statusCode, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  response.end(body);
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 16_000) {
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

  const apiKey = process.env.POLLINATIONS_API_KEY;
  if (!apiKey) {
    sendJson(response, 503, { error: "Image generation is not configured yet." });
    return;
  }

  let payload;
  try {
    payload = await readJson(request);
  } catch (error) {
    sendJson(response, 400, { error: error instanceof Error ? error.message : "Invalid request." });
    return;
  }

  const prompt = typeof payload.prompt === "string" ? payload.prompt.trim() : "";
  if (!prompt || prompt.length > 1_200) {
    sendJson(response, 400, { error: "Please provide a scene description." });
    return;
  }

  const query = new URLSearchParams({
    model: "flux",
    width: "1024",
    height: "1024",
    nologo: "true",
    enhance: "true",
    seed: String(Math.floor(Math.random() * 1_000_000)),
  });

  try {
    const upstream = await fetch(
      `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}?${query.toString()}`,
      {
        headers: {
          Accept: "image/*",
          Authorization: `Bearer ${apiKey}`,
        },
      },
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

    const image = Buffer.from(await upstream.arrayBuffer());
    response.writeHead(200, {
      "Cache-Control": "no-store",
      "Content-Type": upstream.headers.get("content-type") || "image/jpeg",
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
  if (requestPath === "/api/generate-image") {
    await generateImage(request, response);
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

server.listen(port, "0.0.0.0", () => {
  console.log(`JASON launch site listening on port ${port}`);
});