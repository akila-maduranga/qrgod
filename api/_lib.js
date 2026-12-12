// Shared helpers for the Vercel functions: Neon connection, schema,
// admin auth cookie, and request parsing.
//
// Environment variables (set in Vercel > Settings > Environment Variables):
//   DATABASE_URL         Neon pooled connection string
//                        (NEON_DATABASE_URL / POSTGRES_URL also accepted,
//                        which is what the Vercel Neon integration sets)
//   ADMIN_PASSWORD       password for /admin
//   ADMIN_SESSION_SECRET long random string signing the login cookie
//                        (falls back to ADMIN_PASSWORD if unset)

import { neon } from "@neondatabase/serverless";
import { createHmac, createHash, timingSafeEqual } from "node:crypto";

export function databaseUrl() {
  return (
    process.env.DATABASE_URL ||
    process.env.NEON_DATABASE_URL ||
    process.env.POSTGRES_URL ||
    null
  );
}

let sqlClient = null;
let schemaReady = null;

export function getSql() {
  const url = databaseUrl();
  if (!url) return null;
  if (!sqlClient) sqlClient = neon(url);
  return sqlClient;
}

// Creates the tables on first use, so there is no migration step to run.
// Column adds are guarded with IF NOT EXISTS so an existing deployment is
// migrated in place on the next request after upgrading.
export async function ensureSchema(sql) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS scans (
          id BIGSERIAL PRIMARY KEY,
          session_id TEXT UNIQUE,
          visitor_hash TEXT,
          campaign TEXT NOT NULL DEFAULT 'general',
          path TEXT,
          referrer TEXT,
          ip TEXT,
          country TEXT,
          region TEXT,
          city TEXT,
          user_agent TEXT,
          device TEXT,
          os TEXT,
          browser TEXT,
          language TEXT,
          timezone TEXT,
          screen_width INT,
          screen_height INT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS clicks (
          id BIGSERIAL PRIMARY KEY,
          session_id TEXT,
          target TEXT NOT NULL,
          campaign TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      await sql`
        CREATE TABLE IF NOT EXISTS saved_qrs (
          id BIGSERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT NOT NULL UNIQUE,
          destination TEXT NOT NULL DEFAULT 'https://www.godzillacinegraph.com/',
          design JSONB NOT NULL DEFAULT '{}'::jsonb,
          logo_data_url TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )`;
      // Traceback: stable per-QR identifier that survives slug renames, so a
      // scanned printed code can always be traced back to its saved QR.
      await sql`ALTER TABLE saved_qrs ADD COLUMN IF NOT EXISTS trace_id TEXT`;
      await sql`
        UPDATE saved_qrs SET trace_id = 'TR-' || lower(substr(md5(random()::text), 1, 8))
        WHERE trace_id IS NULL`;
      await sql`CREATE UNIQUE INDEX IF NOT EXISTS saved_qrs_trace_id_idx ON saved_qrs (trace_id)`;
      // Field claiming: a bulk-printed sticker is anonymous until an admin
      // scans it in the field and gives it a location name; claimed_at marks
      // that moment (NULL = still unclaimed, shows a badge in the panel).
      await sql`ALTER TABLE saved_qrs ADD COLUMN IF NOT EXISTS claimed_at TIMESTAMPTZ`;
      // Campaign lookups: every stats query filters scans/clicks by campaign.
      await sql`CREATE INDEX IF NOT EXISTS scans_created_at_idx ON scans (created_at DESC)`;
      await sql`CREATE INDEX IF NOT EXISTS scans_campaign_idx ON scans (campaign)`;
      await sql`CREATE INDEX IF NOT EXISTS clicks_session_idx ON clicks (session_id)`;
      await sql`CREATE INDEX IF NOT EXISTS clicks_campaign_idx ON clicks (campaign)`;
    })().catch((err) => {
      schemaReady = null; // allow retry on the next request
      throw err;
    });
  }
  return schemaReady;
}

// New trace ids for saved QRs: TR- + 8 hex chars, collision-checked by the
// unique index (the caller retries on 23505 if it ever hit).
export function newTraceId() {
  const bytes = createHmac("sha256", String(Math.random())).update("trace").digest("hex");
  return `TR-${bytes.slice(0, 8)}`;
}

// ---- Admin auth -----------------------------------------------------------

const COOKIE_NAME = "gz_admin";
const SESSION_DAYS = 7;

function sessionSecret() {
  return process.env.ADMIN_SESSION_SECRET || process.env.ADMIN_PASSWORD || "";
}

function sign(value) {
  return createHmac("sha256", sessionSecret()).update(value).digest("hex");
}

export function passwordMatches(candidate) {
  const expected = process.env.ADMIN_PASSWORD || "";
  if (!expected || typeof candidate !== "string") return false;
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export function sessionCookie() {
  const exp = String(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const token = `${exp}.${sign(exp)}`;
  return `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 24 * 60 * 60}`;
}

export function clearCookie() {
  return `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

export function isAdmin(req) {
  if (!sessionSecret()) return false;
  const header = req.headers.cookie || "";
  const match = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));
  if (!match) return false;
  const token = decodeURIComponent(match.slice(COOKIE_NAME.length + 1));
  const [exp, signature] = token.split(".");
  if (!exp || !signature || Number(exp) < Date.now()) return false;
  const expected = sign(exp);
  if (signature.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

// ---- Request helpers ------------------------------------------------------

export function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) return String(forwarded).split(",")[0].trim();
  return req.headers["x-real-ip"] || null;
}

function header(req, name) {
  const value = req.headers[name];
  if (!value) return null;
  try {
    return decodeURIComponent(String(value));
  } catch (_) {
    return String(value);
  }
}

// Approximate location from Vercel's edge headers (IP-based, city level).
export function geo(req) {
  return {
    country: header(req, "x-vercel-ip-country"),
    region: header(req, "x-vercel-ip-country-region"),
    city: header(req, "x-vercel-ip-city"),
  };
}

export function parseUserAgent(ua) {
  const s = ua || "";
  let device = "Desktop";
  if (/iPad|Tablet/i.test(s)) device = "Tablet";
  else if (/Mobi|Android|iPhone/i.test(s)) device = "Mobile";

  let os = "Unknown";
  if (/iPhone|iPad|iPod/i.test(s)) os = "iOS";
  else if (/Android/i.test(s)) os = "Android";
  else if (/Windows/i.test(s)) os = "Windows";
  else if (/Mac OS X/i.test(s)) os = "macOS";
  else if (/Linux/i.test(s)) os = "Linux";

  let browser = "Unknown";
  if (/Edg\//i.test(s)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(s)) browser = "Opera";
  else if (/SamsungBrowser/i.test(s)) browser = "Samsung Internet";
  else if (/CriOS|Chrome\//i.test(s)) browser = "Chrome";
  else if (/FxiOS|Firefox\//i.test(s)) browser = "Firefox";
  else if (/Safari\//i.test(s)) browser = "Safari";

  // In-app browsers people often scan QR codes with.
  if (/Instagram/i.test(s)) browser = "Instagram in-app";
  else if (/FBAN|FBAV/i.test(s)) browser = "Facebook in-app";
  else if (/WhatsApp/i.test(s)) browser = "WhatsApp in-app";

  return { device, os, browser };
}

export function hashVisitor(visitorId) {
  if (!visitorId || typeof visitorId !== "string") return null;
  return createHash("sha256").update(visitorId.slice(0, 128)).digest("hex");
}

export function clean(value, max = 300) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim().slice(0, max);
  return s || null;
}

export function cleanInt(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n < 100000 ? Math.round(n) : null;
}

export async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body) {
    try {
      return JSON.parse(req.body);
    } catch (_) {
      return {};
    }
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (_) {
    return {};
  }
}
