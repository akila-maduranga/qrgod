// POST /api/track — records a QR scan (page view) or a button click in Neon.

import {
  getSql,
  ensureSchema,
  clientIp,
  geo,
  parseUserAgent,
  hashVisitor,
  clean,
  cleanInt,
  readJson,
} from "./_lib.js";

const CAMPAIGNS = new Set([
  "general",
  "card",
  "flyer",
  "poster",
  "store",
  "portfolio",
  "contact",
]);

const TARGETS = new Set([
  "website",
  "whatsapp",
  "email",
  "facebook",
  "instagram",
  "tiktok",
  "youtube",
  "linkedin",
]);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const sql = getSql();
  if (!sql) {
    // Page still works; tracking just is not configured yet.
    return res
      .status(503)
      .json({ ok: false, error: "DATABASE_URL is not set in Vercel env vars" });
  }

  // Never record bots, crawlers, or headless test browsers — they only
  // pollute the dashboard with mock-looking rows.
  const uaHeader = String(req.headers["user-agent"] || "");
  if (/bot|crawl|spider|headless|phantom|puppeteer|playwright|lighthouse/i.test(uaHeader)) {
    return res.status(200).json({ ok: true, skipped: "bot" });
  }

  try {
    const body = await readJson(req);
    // Campaign is either a built-in route or a saved QR's slug (/q/<slug>),
    // which is how each named QR is tracked separately.
    const campaign =
      CAMPAIGNS.has(body.campaign) ||
      /^[a-z0-9][a-z0-9-]{0,63}$/.test(body.campaign || "")
        ? body.campaign
        : "general";
    const sessionId = clean(body.sessionId, 64);

    await ensureSchema(sql);

    if (body.type === "click") {
      const target = TARGETS.has(body.target) ? body.target : null;
      if (!target) return res.status(400).json({ ok: false, error: "Unknown target" });
      await sql`
        INSERT INTO clicks (session_id, target, campaign)
        VALUES (${sessionId}, ${target}, ${campaign})`;
      return res.status(200).json({ ok: true });
    }

    const ua = clean(req.headers["user-agent"], 500);
    const { device, os, browser } = parseUserAgent(ua);
    const { country, region, city } = geo(req);

    await sql`
      INSERT INTO scans (
        session_id, visitor_hash, campaign, path, referrer, ip,
        country, region, city, user_agent, device, os, browser,
        language, timezone, screen_width, screen_height
      ) VALUES (
        ${sessionId},
        ${hashVisitor(body.visitorId)},
        ${campaign},
        ${clean(body.path, 200)},
        ${clean(body.referrer, 500)},
        ${clientIp(req)},
        ${country},
        ${region},
        ${city},
        ${ua},
        ${device},
        ${os},
        ${browser},
        ${clean(body.language, 35)},
        ${clean(body.timezone, 64)},
        ${cleanInt(body.screenWidth)},
        ${cleanInt(body.screenHeight)}
      )
      ON CONFLICT (session_id) DO NOTHING`;

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("track failed", err);
    return res.status(500).json({ ok: false, error: "Tracking failed" });
  }
}
