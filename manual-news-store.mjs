import { randomBytes } from "node:crypto";
import { dateValue, ensureDatabaseSchema, getDatabasePool, withDatabaseTransaction } from "./db-store.mjs";

let cachedItems = null;

export async function loadManualNews() {
  if (cachedItems) return cachedItems;
  await ensureDatabaseSchema();
  const result = await getDatabasePool().query(`
    SELECT id, category, date, title, excerpt, detail, source, source_url,
           image_url, color, created_at, engagement
    FROM manual_news
    ORDER BY created_at DESC
  `);
  cachedItems = result.rows.map((row) => ({
    id: row.id,
    category: row.category,
    date: row.date,
    title: row.title,
    excerpt: row.excerpt,
    detail: row.detail,
    source: row.source,
    sourceUrl: row.source_url,
    imageUrl: row.image_url || "",
    color: row.color,
    createdAt: row.created_at.toISOString(),
    engagement: Number(row.engagement || 0),
  }));
  return cachedItems;
}

export async function saveManualNews(items) {
  const nextItems = Array.isArray(items) ? items : [];
  await withDatabaseTransaction(async (client) => {
    await client.query("DELETE FROM manual_news");
    for (const item of nextItems) {
      await client.query(
        `INSERT INTO manual_news
          (id, category, date, title, excerpt, detail, source, source_url, image_url, color, created_at, engagement)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
        [
          item.id,
          item.category,
          item.date,
          item.title,
          item.excerpt,
          item.detail,
          item.source,
          item.sourceUrl,
          item.imageUrl || "",
          item.color,
          dateValue(item.createdAt),
          Number(item.engagement || 0),
        ],
      );
    }
  });
  cachedItems = nextItems;
  return cachedItems;
}

export function createManualNewsId() {
  return `manual-${Date.now()}-${randomBytes(4).toString("hex")}`;
}