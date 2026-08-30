import { createHmac, timingSafeEqual } from "node:crypto";

const cookieName = "jason_admin_session";
const sessionLifetimeSeconds = 8 * 60 * 60;

function readEnv(name) {
  const value = process.env[name]?.trim().replace(/^['"]|['"]$/g, "");
  return value || "";
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function signature(expiresAt) {
  const secret = readEnv("SESSION_SECRET") || "local-jason-admin-session-secret";
  return createHmac("sha256", secret).update(`jason-admin:${expiresAt}`).digest("hex");
}

function cookieValue(request) {
  const cookies = request.headers?.cookie || "";
  const match = cookies.split(";").map((cookie) => cookie.trim()).find((cookie) => cookie.startsWith(`${cookieName}=`));
  return match ? decodeURIComponent(match.slice(cookieName.length + 1)) : "";
}

export function verifyAdminPassword(password) {
  const configuredPassword = readEnv("ADMIN_PASSWORD");
  if (!configuredPassword) return { ok: false, configured: false };
  return { ok: safeEqual(String(password || ""), configuredPassword), configured: true };
}

export function isAdminRequest(request) {
  const [expiresAtText, providedSignature] = cookieValue(request).split(".");
  const expiresAt = Number(expiresAtText);
  return Number.isFinite(expiresAt)
    && expiresAt > Math.floor(Date.now() / 1000)
    && Boolean(providedSignature)
    && safeEqual(providedSignature, signature(expiresAt));
}

export function adminSessionCookie(request) {
  const expiresAt = Math.floor(Date.now() / 1000) + sessionLifetimeSeconds;
  const secure = request.headers?.["x-forwarded-proto"] === "https" || process.env.NODE_ENV === "production";
  return `${cookieName}=${encodeURIComponent(`${expiresAt}.${signature(expiresAt)}`)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${sessionLifetimeSeconds}${secure ? "; Secure" : ""}`;
}

export function expiredAdminSessionCookie() {
  return `${cookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
}