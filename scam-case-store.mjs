import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const storePath = resolve(fileURLToPath(new URL(".", import.meta.url)), "data/scam-cases.json");
const maxCases = 200;
let cachedCases = null;

export async function loadScamCases() {
  if (cachedCases) return cachedCases;
  try {
    const content = await readFile(storePath, "utf8");
    const parsed = JSON.parse(content);
    cachedCases = Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
    cachedCases = [];
  }
  return cachedCases;
}

export async function saveScamCases(cases) {
  const nextCases = Array.isArray(cases) ? cases.slice(0, maxCases) : [];
  await mkdir(dirname(storePath), { recursive: true });
  const temporaryPath = `${storePath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(nextCases, null, 2)}\n`, "utf8");
  await rename(temporaryPath, storePath);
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
  const cases = await loadScamCases();
  return cases.filter((entry) => entry.crewId === crewId);
}

export function createScamCaseId() {
  return `case-${Date.now()}-${randomBytes(4).toString("hex")}`;
}