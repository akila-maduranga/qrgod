// GET /api/resolve-by-trace?trace_id=TR-xxxx — PUBLIC lookup for a
// /t/<trace_id> scan, parallel to /api/resolve for /q/<slug> scans.
//
// Returns only what the landing page needs to track the scan and aim the
// Website button: the QR's slug and destination. Never the QR's name,
// claim status, or any stats — traceback/identifying is admin-only
// (/api/trace), so a public scanner of a stuck sticker learns nothing.
// Unknown/invalid ids get a plain 404.

import { getSql, ensureSchema } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  const traceId = String(req.query?.trace_id || "").toLowerCase().trim();
  if (!/^tr-[a-z0-9-]{2,32}$/.test(traceId)) {
    return res.status(404).json({ ok: false, error: "Not found" });
  }
  const sql = getSql();
  if (!sql) {
    return res.status(503).json({ ok: false, error: "Database not configured" });
  }
  try {
    await ensureSchema(sql);
    const rows = await sql`
      SELECT slug, destination FROM saved_qrs WHERE lower(trace_id) = ${traceId}`;
    if (!rows.length) {
      return res.status(404).json({ ok: false, error: "Not found" });
    }
    return res.status(200).json({ ok: true, qr: rows[0] });
  } catch (err) {
    console.error("resolve-by-trace failed", err);
    return res.status(500).json({ ok: false, error: "Lookup failed" });
  }
}
