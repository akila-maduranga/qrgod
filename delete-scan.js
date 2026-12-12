// POST /api/admin/delete-scan — deletes one scan row (and its clicks),
// e.g. a test scan. Requires the admin session cookie.

import { getSql, ensureSchema, isAdmin, readJson } from "../_lib.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!isAdmin(req)) {
    return res.status(401).json({ ok: false, error: "Not logged in" });
  }
  const body = await readJson(req);
  const id = Number(body.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ ok: false, error: "Invalid scan id" });
  }

  const sql = getSql();
  if (!sql) {
    return res
      .status(503)
      .json({ ok: false, error: "DATABASE_URL is not set in Vercel env vars" });
  }

  try {
    await ensureSchema(sql);
    await sql`
      DELETE FROM clicks
      WHERE session_id IN (SELECT session_id FROM scans WHERE id = ${id})`;
    const deleted = await sql`DELETE FROM scans WHERE id = ${id} RETURNING id`;
    if (!deleted.length) {
      return res.status(404).json({ ok: false, error: "Scan not found" });
    }
    return res.status(200).json({ ok: true, deletedId: id });
  } catch (err) {
    console.error("delete-scan failed", err);
    return res.status(500).json({ ok: false, error: "Could not delete scan" });
  }
}
