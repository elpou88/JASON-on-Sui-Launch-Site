import { randomBytes } from "node:crypto";
import { dateValue, ensureDatabaseSchema, getDatabasePool, withDatabaseTransaction } from "./db-store.mjs";

const maxCrews = 500;
const maxProofsPerCrew = 100;
let cachedRegistry = null;

function createCrewId() {
  return `crew-${Date.now()}-${randomBytes(6).toString("hex")}`;
}

function normalizeRegistry(value) {
  if (!value || typeof value !== "object") return { crews: [] };
  const record = value;
  return {
    crews: Array.isArray(record.crews) ? record.crews.slice(0, maxCrews) : [],
  };
}

export async function loadCrewRegistry() {
  if (cachedRegistry) return cachedRegistry;
  await ensureDatabaseSchema();
  const result = await getDatabasePool().query(`
    SELECT id, name, points, proof_count, joined_at, last_active_at, proof_keys
    FROM crews
    ORDER BY joined_at DESC
    LIMIT ${maxCrews}
  `);
  cachedRegistry = normalizeRegistry({
    crews: result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      points: Number(row.points || 0),
      proofCount: Number(row.proof_count || 0),
      joinedAt: row.joined_at.toISOString(),
      lastActiveAt: row.last_active_at.toISOString(),
      proofKeys: Array.isArray(row.proof_keys) ? row.proof_keys : [],
    })),
  });
  return cachedRegistry;
}

export async function saveCrewRegistry(registry) {
  const nextRegistry = normalizeRegistry(registry);
  await withDatabaseTransaction(async (client) => {
    await client.query("DELETE FROM crews");
    for (const crew of nextRegistry.crews) {
      await client.query(
        `INSERT INTO crews
          (id, name, points, proof_count, joined_at, last_active_at, proof_keys)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
        [
          crew.id,
          crew.name,
          Number(crew.points || 0),
          Number(crew.proofCount || 0),
          dateValue(crew.joinedAt),
          dateValue(crew.lastActiveAt),
          JSON.stringify(Array.isArray(crew.proofKeys) ? crew.proofKeys : []),
        ],
      );
    }
  });
  cachedRegistry = nextRegistry;
  return cachedRegistry;
}

export function sanitizeCrewName(value) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

export function validateCrewName(value) {
  const name = sanitizeCrewName(value);
  if (!/^[A-Za-z0-9][A-Za-z0-9 _-]{2,23}$/.test(name)) {
    throw new Error("Crew name must be 3–24 characters and use letters, numbers, spaces, - or _.");
  }
  return name;
}

export async function getCrew(crewId) {
  if (!crewId) return null;
  const registry = await loadCrewRegistry();
  return registry.crews.find((crew) => crew.id === crewId) || null;
}

export async function joinCrew(name, existingCrewId = "") {
  const registry = await loadCrewRegistry();
  const existing = await getCrew(existingCrewId);
  if (existing) return existing;

  const normalizedName = validateCrewName(name);
  const duplicate = registry.crews.find((crew) => crew.name.toLowerCase() === normalizedName.toLowerCase());
  if (duplicate) throw new Error("That crew name is already taken. Choose another name.");

  const now = new Date().toISOString();
  const crew = {
    id: createCrewId(),
    name: normalizedName,
    points: 100,
    proofCount: 0,
    joinedAt: now,
    lastActiveAt: now,
  };
  await saveCrewRegistry({ crews: [crew, ...registry.crews].slice(0, maxCrews) });
  return crew;
}

export async function recordCrewProof(crewId, caseFile) {
  const registry = await loadCrewRegistry();
  const crewIndex = registry.crews.findIndex((crew) => crew.id === crewId);
  if (crewIndex < 0) throw new Error("Crew session not found. Join again to save proof.");

  const crew = registry.crews[crewIndex];
  const proofKey = caseFile.targetAddress || caseFile.address;
  const now = new Date().toISOString();
  const previousProofCount = Number(crew.proofCount || 0);
  const isNewProof = !Array.isArray(crew.proofKeys) || !crew.proofKeys.includes(proofKey);
  const nextCrew = {
    ...crew,
    points: Number(crew.points || 0) + (isNewProof ? 250 : 0),
    proofCount: previousProofCount + (isNewProof ? 1 : 0),
    proofKeys: [...new Set([...(crew.proofKeys || []), proofKey])].slice(-maxProofsPerCrew),
    lastActiveAt: now,
  };
  const nextCrews = [...registry.crews];
  nextCrews[crewIndex] = nextCrew;
  await saveCrewRegistry({ crews: nextCrews });
  return nextCrew;
}

export function publicCrewSummary(crew) {
  return {
    id: crew.id,
    name: crew.name,
    points: Number(crew.points || 0),
    proofCount: Number(crew.proofCount || 0),
    joinedAt: crew.joinedAt,
  };
}