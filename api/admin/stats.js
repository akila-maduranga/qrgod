// GET /api/admin/stats[?qr=<slug>|all] — scan totals, breakdowns, trend, and
// recent scans, optionally filtered to one QR code (saved slug, built-in
// campaign, or "all"). Requires the admin session cookie.
//
// Query params:
//   qr   — "all" (default) or a campaign/slug to filter every stat to.
//   days — trend window length, default 30, clamped to 7..90.

import { getSql, ensureSchema, isAdmin } from "../_lib.js";

function cleanQr(value) {
  const s = String(value || "").toLowerCase().trim();
  if (!s || s === "all") return null; // null = no filter (all QRs)
  return /^[a-z0-9][a-z0-9-]{0,63}$/.test(s) ? s : null;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!isAdmin(req)) {
    return res.status(401).json({ ok: false, error: "Not logged in" });
  }

  const sql = getSql();
  if (!sql) {
    return res
      .status(503)
      .json({ ok: false, error: "DATABASE_URL is not set in Vercel env vars" });
  }

  const qr = cleanQr(req.query?.qr);
  const days = Math.max(7, Math.min(90, Number(req.query?.days) || 30));

  // One SQL fragment reused in every filtered query below.
  const scanFilter = qr ? sql`WHERE s.campaign = ${qr}` : sql``;
  const clickFilter = qr ? sql`WHERE c.campaign = ${qr}` : sql``;

  try {
    await ensureSchema(sql);

    // The list of every QR that exists (saved or built-in with scans),
    // with per-QR detail, for the dashboard's QR selector.
    const qrs = await sql`
      SELECT s.campaign AS slug, q.name AS qr_name,
             COUNT(*)::int AS scans,
             COUNT(DISTINCT s.visitor_hash)::int AS unique_visitors,
             COUNT(*) FILTER (
               WHERE s.created_at >= now() - interval '1 day'
             )::int AS scans_24h,
             COUNT(*) FILTER (
               WHERE s.created_at >= now() - interval '7 days'
             )::int AS scans_7d,
             COUNT(*) FILTER (
               WHERE s.created_at >= now() - interval '30 days'
             )::int AS scans_30d,
             MIN(s.created_at) AS first_scan_at,
             MAX(s.created_at) AS last_scan_at
      FROM scans s
      LEFT JOIN saved_qrs q ON q.slug = s.campaign
      GROUP BY s.campaign, q.name
      ORDER BY scans DESC`;

    const [totals] = await sql`
      SELECT
        COUNT(*)::int AS total_scans,
        COUNT(DISTINCT visitor_hash)::int AS unique_visitors,
        COUNT(*) FILTER (
          WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Colombo')
                            AT TIME ZONE 'Asia/Colombo'
        )::int AS scans_today,
        COUNT(*) FILTER (WHERE created_at >= now() - interval '7 days')::int AS scans_7d,
        COUNT(*) FILTER (WHERE created_at >= now() - interval '30 days')::int AS scans_30d
      FROM scans s ${scanFilter}`;

    const [clickTotals] = await sql`
      SELECT COUNT(*)::int AS total_clicks FROM clicks c ${clickFilter}`;

    // Scans per day over the window, so the dashboard can draw a trend
    // chart per QR (or for all QRs at once).
    // make_interval(days => $1): a bare ${days} * interval '1 day' makes
    // Neon's prepared statement fail with "could not determine data type
    // of parameter", which showed up as a generic 500 in the dashboard.
    const trend = await sql`
      SELECT to_char(date_trunc('day', s.created_at
             AT TIME ZONE 'Asia/Colombo'), 'YYYY-MM-DD') AS day,
             COUNT(*)::int AS scans,
             COUNT(DISTINCT s.visitor_hash)::int AS unique_visitors
      FROM scans s
      ${qr
        ? sql`WHERE s.campaign = ${qr}
                AND s.created_at >= now() - make_interval(days => ${days}) - interval '1 day'`
        : sql`WHERE s.created_at >= now() - make_interval(days => ${days}) - interval '1 day'`}
      GROUP BY 1 ORDER BY 1`;

    const byTarget = await sql`
      SELECT c.target, COUNT(*)::int AS clicks,
             COUNT(DISTINCT c.session_id)::int AS sessions
      FROM clicks c ${clickFilter}
      GROUP BY c.target ORDER BY clicks DESC`;

    const byCountry = await sql`
      SELECT COALESCE(s.country, 'Unknown') AS country, COUNT(*)::int AS scans,
             COUNT(DISTINCT s.visitor_hash)::int AS unique_visitors
      FROM scans s ${scanFilter}
      GROUP BY s.country ORDER BY scans DESC LIMIT 10`;

    const byCity = await sql`
      SELECT COALESCE(NULLIF(s.city, '') || COALESCE(', ' || NULLIF(s.region, ''), ''), 'Unknown') AS city,
             s.country, COUNT(*)::int AS scans
      FROM scans s ${scanFilter}
      GROUP BY 1, s.country ORDER BY scans DESC LIMIT 10`;

    const byDevice = await sql`
      SELECT COALESCE(s.device, 'Unknown') AS device, COUNT(*)::int AS scans,
             COUNT(DISTINCT s.visitor_hash)::int AS unique_visitors
      FROM scans s ${scanFilter}
      GROUP BY s.device ORDER BY scans DESC`;

    const byOs = await sql`
      SELECT COALESCE(s.os, 'Unknown') AS os, COUNT(*)::int AS scans
      FROM scans s ${scanFilter}
      GROUP BY s.os ORDER BY scans DESC`;

    const byBrowser = await sql`
      SELECT COALESCE(s.browser, 'Unknown') AS browser, COUNT(*)::int AS scans
      FROM scans s ${scanFilter}
      GROUP BY s.browser ORDER BY scans DESC`;

    const byLanguage = await sql`
      SELECT COALESCE(s.language, 'Unknown') AS language, COUNT(*)::int AS scans
      FROM scans s ${scanFilter}
      GROUP BY s.language ORDER BY scans DESC LIMIT 8`;

    const byHour = await sql`
      SELECT EXTRACT(HOUR FROM s.created_at AT TIME ZONE 'Asia/Colombo')::int AS hour,
             COUNT(*)::int AS scans
      FROM scans s ${scanFilter}
      GROUP BY 1 ORDER BY 1`;

    const recent = await sql`
      SELECT
        s.id, s.created_at, s.campaign, q.name AS qr_name,
        s.path, s.referrer, s.ip,
        s.country, s.region, s.city, s.device, s.os, s.browser,
        s.language, s.timezone, s.screen_width, s.screen_height,
        (SELECT string_agg(c.target, ', ' ORDER BY c.created_at)
           FROM clicks c WHERE c.session_id = s.session_id) AS clicked,
        (SELECT COUNT(*)::int FROM scans s2
          WHERE s2.visitor_hash IS NOT NULL
            AND s2.visitor_hash = s.visitor_hash) AS visitor_scan_count
      FROM scans s
      LEFT JOIN saved_qrs q ON q.slug = s.campaign
      ${qr ? sql`WHERE s.campaign = ${qr}` : sql``}
      ORDER BY s.created_at DESC
      LIMIT 200`;

    return res.status(200).json({
      ok: true,
      qr: qr || "all",
      days,
      totals: { ...totals, ...clickTotals },
      qrs,
      trend,
      byTarget,
      byCountry,
      byCity,
      byDevice,
      byOs,
      byBrowser,
      byLanguage,
      byHour,
      recent,
    });
  } catch (err) {
    console.error("stats failed", err);
    // The dashboard shows this string, so make it actionable: the real
    // Postgres error message (e.g. a schema/permission problem) instead
    // of a dead-end "check your env vars".
    const reason =
      err && err.message ? String(err.message).slice(0, 300) : "unknown error";
    return res.status(500).json({
      ok: false,
      error: `Stats query failed: ${reason}`,
    });
  }
}
