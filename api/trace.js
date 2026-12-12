// /api/trace — traceback for printed codes, now admin-gated.
//
// The whole idea: print a bulk of anonymous sticker QRs, stick them
// anywhere, then — only from a logged-in admin session — scan one and
// CLAIM it with a location name, which adds it to the QR list on the
// spot. Traceback and editing are admin-only; the public gets nothing
// (404), so the stickers reveal nothing until you scan them yourself.
//
//   GET  /api/trace?trace_id=TR-xxxx        (admin session cookie)
//        Identifies the QR: name, slug, destination, claimed status,
//        scan counts, and the admin panel URL for editing.
//   POST /api/trace { trace_id, name, destination? }   (admin session)
//        Claim/rename: sets the QR's name (e.g. the location you just
//        stuck it at) and stamps claimed_at. Renaming a claimed QR later
//        just updates the name; claimed_at keeps its first-claim time.
//
// The public landing page tracks scans of /t/<trace_id> via /api/track
// under the QR's slug (app.js resolves it), so scans attach to the QR
// even while it is still unclaimed.

import { getSql, ensureSchema, isAdmin, readJson, clean } from "./_lib.js";

function validTraceId(value) {
  return /^tr-[a-z0-9-]{2,32}$/.test(String(value || "").toLowerCase().trim());
}

export default async function handler(req, res) {
  const sql = getSql();
  if (!sql) {
    return res.status(503).json({ ok: false, error: "Database not configured" });
  }

  try {
    await ensureSchema(sql);

    if (req.method === "GET") {
      // Admin-only: no cookie, no info. A 404 (not 401) so a random public
      // scanner of /t/… learns nothing, not even that tracing exists.
      if (!isAdmin(req)) {
        return res.status(404).json({ ok: false, error: "Not found" });
      }
      const traceId = String(req.query?.trace_id || "").toLowerCase().trim();
      if (!validTraceId(traceId)) {
        return res.status(400).json({ ok: false, error: "Invalid trace id" });
      }
      // Trace ids are stored uppercase (TR-…) but scanned/typed lowercase —
      // compare case-insensitively so both resolve to the same QR.
      const rows = await sql`
        SELECT q.id, q.name, q.slug, q.trace_id, q.destination,
               q.claimed_at, q.created_at, q.updated_at,
               (SELECT COUNT(*)::int FROM scans s WHERE s.campaign = q.slug) AS scans,
               (SELECT COUNT(DISTINCT s.visitor_hash)::int
                  FROM scans s WHERE s.campaign = q.slug) AS unique_visitors,
               (SELECT MAX(s.created_at) FROM scans s WHERE s.campaign = q.slug) AS last_scan_at
        FROM saved_qrs q WHERE lower(q.trace_id) = ${traceId}`;
      if (!rows.length) {
        return res.status(404).json({
          ok: false,
          error: "No saved QR matches this trace id — it may have been deleted.",
        });
      }
      const qr = rows[0];
      qr.claimed = !!qr.claimed_at;
      return res.status(200).json({ ok: true, qr });
    }

    if (req.method === "POST") {
      if (!isAdmin(req)) {
        return res.status(404).json({ ok: false, error: "Not found" });
      }
      const body = await readJson(req);
      const traceId = String(body.trace_id || "").toLowerCase().trim();
      const name = clean(body.name, 80);
      if (!validTraceId(traceId)) {
        return res.status(400).json({ ok: false, error: "Invalid trace id" });
      }
      if (!name) {
        return res.status(400).json({ ok: false, error: "Give this QR a name (e.g. the location you stuck it at)" });
      }
      const destination =
        typeof body.destination === "string" && /^https?:\/\//i.test(body.destination.trim())
          ? body.destination.trim()
          : null;

      const rows = await sql`
        UPDATE saved_qrs
        SET name = ${name},
            destination = COALESCE(${destination}, destination),
            claimed_at = COALESCE(claimed_at, now()),
            updated_at = now()
        WHERE lower(trace_id) = ${traceId}
        RETURNING id, name, slug, trace_id, destination, claimed_at, created_at, updated_at`;
      if (!rows.length) {
        return res.status(404).json({
          ok: false,
          error: "No saved QR matches this trace id — it may have been deleted.",
        });
      }
      return res.status(200).json({ ok: true, qr: rows[0], claimed: true });
    }

    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (err) {
    console.error("trace failed", err);
    return res.status(500).json({ ok: false, error: "Trace lookup failed" });
  }
}
