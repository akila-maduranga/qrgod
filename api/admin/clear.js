// POST /api/admin/clear — deletes ALL scan and click rows (e.g. test or
// mock data) so the dashboard starts from a clean database.
// Requires the admin session cookie and an explicit confirm flag.
// Note: this code never seeds mock/sample data; rows only come from
// real page loads recorded by /api/track.

import { getSql, ensureSchema, isAdmin, readJson } from "../_lib.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!isAdmin(req)) {
    return res.status(401).json({ ok: false, error: "Not logged in" });
  }
  const body = await readJson(req);
  if (body.confirm !== "DELETE_ALL_SCAN_DATA") {
    return res.status(400).json({ ok: false, error: "Confirmation missing" });
  }

  const sql = getSql();
  if (!sql) {
    return res
      .status(503)
      .json({ ok: false, error: "DATABASE_URL is not set in Vercel env vars" });
  }

  try {
    await ensureSchema(sql);
    const [before] = await sql`
      SELECT (SELECT COUNT(*)::int FROM scans) AS scans,
             (SELECT COUNT(*)::int FROM clicks) AS clicks`;
    await sql`TRUNCATE TABLE clicks, scans RESTART IDENTITY`;
    return res.status(200).json({ ok: true, deleted: before });
  } catch (err) {
    console.error("clear failed", err);
    return res.status(500).json({ ok: false, error: "Could not clear data" });
  }
}
