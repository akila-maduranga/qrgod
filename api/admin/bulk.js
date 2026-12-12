// POST /api/admin/bulk — create a batch of anonymous field QRs in one go.
//
// Workflow this enables: print a bulk of identical-looking sticker QRs
// (each encodes /t/<its own trace id>), stick them anywhere — walls,
// shops, events — then walk around with your phone: scanning a sticker
// opens the admin-gated claim form, you type the location name, and the
// QR joins the tracked list under that name. Until then it sits in the
// list as "Unclaimed", its scans still being recorded.
//
// Body: { count: 1..100, prefix?: "field", destination? }
// Each QR gets: slug  <prefix>-<trace hex>   (unique, never typed by hand)
//               trace_id TR-xxxxxxxx         (printed in the QR itself)
//               name    "Unclaimed <trace_id>" (renamed at claim time)
//
// Requires the admin session cookie.

import { getSql, ensureSchema, isAdmin, readJson, clean, newTraceId } from "../_lib.js";

const MAX_BATCH = 100;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!isAdmin(req)) {
    return res.status(401).json({ ok: false, error: "Not logged in" });
  }
  const sql = getSql();
  if (!sql) {
    return res.status(503).json({ ok: false, error: "DATABASE_URL is not set in Vercel env vars" });
  }

  try {
    await ensureSchema(sql);
    const body = await readJson(req);
    const count = Math.max(1, Math.min(MAX_BATCH, Number(body.count) || 0));
    const prefixRaw = clean(body.prefix, 40)?.toLowerCase().replace(/[^a-z0-9-]+/g, "-") || "field";
    const prefix = prefixRaw.replace(/^-+|-+$/g, "") || "field";
    const destination =
      typeof body.destination === "string" && /^https?:\/\//i.test(body.destination.trim())
        ? body.destination.trim()
        : "https://www.godzillacinegraph.com/";

    const qrs = [];
    let attempts = 0;
    while (qrs.length < count && attempts < count * 3) {
      attempts++;
      const traceId = newTraceId();
      const hex = traceId.slice(3); // reuse the random hex for a readable slug
      const slug = `${prefix}-${hex}`.slice(0, 64);
      try {
        const rows = await sql`
          INSERT INTO saved_qrs (name, slug, destination, design, trace_id)
          VALUES (${"Unclaimed " + traceId}, ${slug}, ${destination}, '{}'::jsonb, ${traceId})
          RETURNING id, name, slug, destination, trace_id, created_at`;
        qrs.push(rows[0]);
      } catch (err) {
        // 23505 = trace_id/slug collision with an existing row: re-roll a
        // new random id and try again (8 hex chars, very rare).
        if (!err || err.code !== "23505") throw err;
      }
    }
    if (!qrs.length) {
      return res.status(500).json({ ok: false, error: "Could not create the batch — try again" });
    }
    return res.status(200).json({ ok: true, created: qrs.length, qrs });
  } catch (err) {
    console.error("bulk failed", err);
    return res.status(500).json({ ok: false, error: "Could not create the batch" });
  }
}
