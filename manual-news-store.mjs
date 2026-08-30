import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const storePath = resolve(fileURLToPath(new URL(".", import.meta.url)), "data/manual-news.json");
const maxManualNewsItems = 8;
let cachedItems = null;

export async function loadManualNews() {
  if (cachedItems) return cachedItems;
  try {
    const content = await readFile(storePath, "utf8");
    const parsed = JSON.parse(content);
    cachedItems = Array.isArray(parsed) ? parsed.slice(0, maxManualNewsItems) : [];
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    cachedItems = [];
  }
  return cachedItems;
}

export async function saveManualNews(items) {
  const nextItems = Array.isArray(items) ? items.slice(0, maxManualNewsItems) : [];
  await mkdir(dirname(storePath), { recursive: true });
  const temporaryPath = `${storePath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(nextItems, null, 2)}\n`, "utf8");
  await rename(temporaryPath, storePath);
  cachedItems = nextItems;
  return cachedItems;
}

export function createManualNewsId() {
  return `manual-${Date.now()}-${randomBytes(4).toString("hex")}`;
}