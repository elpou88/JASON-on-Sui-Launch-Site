import { randomBytes } from "node:crypto";
import { dateValue, ensureDatabaseSchema, getDatabasePool, withDatabaseTransaction } from "./db-store.mjs";

const maxCases = 200;
let cachedCases = null;

export async function loadScamCases() {
  if (cachedCases) return cachedCases;
  await ensureDatabaseSchema();
  const result = await getDatabasePool().query(`
    SELECT id, crew_id, crew_name, address, target_address, target_kind, target_type,
           creator_address, creator_source, previous_transaction, signals,
           balance_count, outgoing_count, affected_count, first_seen_at, last_seen_at, scan_count
    FROM scam_cases
    ORDER BY last_seen_at DESC
    LIMIT ${maxCases}
  `);
  cachedCases = result.rows.map(fromRow);
  return cachedCases;
}

export async function saveScamCases(cases) {
  const nextCases = Array.isArray(cases) ? cases.slice(0, maxCases) : [];
  await withDatabaseTransaction(async (client) => {
    await client.query("DELETE FROM scam_cases");
    for (const item of nextCases) {
      await client.query(
        `INSERT INTO scam_cases
          (id, crew_id, crew_name, address, target_address, target_kind, target_type,
           creator_address, creator_source, previous_transaction, signals,
           balance_count, outgoing_count, affected_count, first_seen_at, last_seen_at, scan_count)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13, $14, $15, $16, $17)`,
        [
          item.id,
          item.crewId || null,
          item.crewName || null,
          item.address,
          item.targetAddress || null,
          item.targetKind || null,
          item.targetType || null,
          item.creatorAddress || null,
          item.creatorSource || null,
          item.previousTransaction || null,
          JSON.stringify(Array.isArray(item.signals) ? item.signals : []),
          Number(item.balanceCount || 0),
          Number(item.outgoingCount || 0),
          Number(item.affectedCount || 0),
          dateValue(item.firstSeenAt),
          dateValue(item.lastSeenAt),
          Number(item.scanCount || 1),
        ],
      );
    }
  });
  cachedCases = nextCases;
  return cachedCases;
}

export async function upsertScamCase(caseFile, ownership = {}) {
  const cases = await loadScamCases();
  const targetKey = `${ownership.crewId || caseFile.crewId || "public"}:${caseFile.targetAddress || caseFile.address}`;
  const existingIndex = cases.findIndex((entry) => `${entry.crewId || "public"}:${entry.targetAddress || entry.address}` === targetKey);
  const existing = existingIndex >= 0 ? cases[existingIndex] : null;
  const now = new Date().toISOString();
  const nextCase = {
    ...caseFile,
    crewId: ownership.crewId || caseFile.crewId || null,
    crewName: ownership.crewName || caseFile.crewName || null,
    id: existing?.id || createScamCaseId(),
    firstSeenAt: existing?.firstSeenAt || now,
    lastSeenAt: now,
    scanCount: Number(existing?.scanCount || 0) + 1,
  };
  const nextCases = [
    nextCase,
    ...cases.filter((_entry, index) => index !== existingIndex),
  ].slice(0, maxCases);
  await saveScamCases(nextCases);
  return nextCase;
}

export async function loadScamCasesForCrew(crewId) {
  if (!crewId) return [];
  await ensureDatabaseSchema();
  const result = await getDatabasePool().query(
    `SELECT id, crew_id, crew_name, address, target_address, target_kind, target_type,
            creator_address, creator_source, previous_transaction, signals,
            balance_count, outgoing_count, affected_count, first_seen_at, last_seen_at, scan_count
     FROM scam_cases
     WHERE crew_id = $1
     ORDER BY last_seen_at DESC
     LIMIT ${maxCases}`,
    [crewId],
  );
  return result.rows.map(fromRow);
}

export function createScamCaseId() {
  return `case-${Date.now()}-${randomBytes(4).toString("hex")}`;
}

function fromRow(row) {
  return {
    id: row.id,
    crewId: row.crew_id,
    crewName: row.crew_name,
    address: row.address,
    targetAddress: row.target_address,
    targetKind: row.target_kind,
    targetType: row.target_type,
    creatorAddress: row.creator_address,
    creatorSource: row.creator_source,
    previousTransaction: row.previous_transaction,
    signals: Array.isArray(row.signals) ? row.signals : [],
    balanceCount: Number(row.balance_count || 0),
    outgoingCount: Number(row.outgoing_count || 0),
    affectedCount: Number(row.affected_count || 0),
    firstSeenAt: row.first_seen_at.toISOString(),
    lastSeenAt: row.last_seen_at.toISOString(),
    scanCount: Number(row.scan_count || 1),
  };
}