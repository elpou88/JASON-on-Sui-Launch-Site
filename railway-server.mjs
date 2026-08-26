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
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" });
    response.end("Method Not Allowed");
    return;
  }

  const requestPath = decodeURIComponent((request.url || "/").split("?")[0]);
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