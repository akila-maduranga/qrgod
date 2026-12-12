// GET /api/resolve?slug=<slug> — public lookup for a saved QR's
// destination, used by the landing page when someone scans /q/<slug>.
// Returns only the name and destination; no stats or design data.

import { getSql, ensureSchema } from "./_lib.js";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  const slug = String(req.query?.slug || "").toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) {
    return res.status(400).json({ ok: false, error: "Invalid slug" });
  }
  const sql = getSql();
  if (!sql) {
    return res.status(503).json({ ok: false, error: "Database not configured" });
  }
  try {
    await ensureSchema(sql);
    const rows = await sql`
      SELECT name, slug, destination FROM saved_qrs WHERE slug = ${slug}`;
    if (!rows.length) {
      return res.status(404).json({ ok: false, error: "QR not found" });
    }
    return res.status(200).json({ ok: true, qr: rows[0] });
  } catch (err) {
    console.error("resolve failed", err);
    return res.status(500).json({ ok: false, error: "Lookup failed" });
  }
}
