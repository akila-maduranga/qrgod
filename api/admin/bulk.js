// POST /api/admin/bulk — create a batch of anonymous field QRs in one go.
//
// Workflow this enables: print a bulk of identical-looking sticker QRs
// (each encodes /t/<its own trace id>), stick them anywhere — walls,
// shops, events — then walk around with your phone: scanning a sticker
// opens the admin-gated claim form, you type the location name, and the
// QR joins the tracked list under that name. Until then it sits in the
// list as "Unclaimed", its scans still being recorded.
//
// Body: { count: 1..100, prefix?: "field", destination?, design?: object }
// Each QR gets: slug  <prefix>-<trace hex>   (unique, never typed by hand)
//               trace_id TR-xxxxxxxx         (printed in the QR itself)
//               name    "Unclaimed <trace_id>" (renamed at claim time)
// `design` is the studio's current design snapshot (frame, texts, colors,
// module styles) minus content: it is stored on every QR of the batch, so a
// later "Load" of a claimed QR shows exactly the design that was printed
// on its sticker.
//
// Requires the admin session cookie.

import { getSql, ensureSchema, isAdmin, readJson, clean, newTraceId } from "../_lib.js";

const MAX_BATCH = 100;
// Design keys accepted into the DB: the studio state minus per-sticker
// (content) and volatile (logo data URLs travel in a separate column).
const DESIGN_KEYS = new Set([
  "preset", "ecc", "margin", "fg", "fg2", "gradient", "gradientAngle",
  "bg", "transparentBg", "moduleStyle", "moduleRotation", "moduleScale",
  "eyeStyle", "eyeOuter", "eyeInner", "frame", "frameBg", "frameRadius",
  "accent", "topText", "bottomText", "subText", "font", "textColor",
  "textCase", "textEffect", "letterSpacing", "subWidth", "logoSize",
  "logoX", "logoY", "logoShape", "logoFit", "logoBg", "logoClear",
]);

function sanitizeDesign(raw) {
  if (!raw || typeof raw !== "object") return null;
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (DESIGN_KEYS.has(k) && v !== null && v !== undefined) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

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
    // Sanitized design snapshot stored on every QR of the batch.
    const designJson = sanitizeDesign(body.design);
    while (qrs.length < count && attempts < count * 3) {
      attempts++;
      const traceId = newTraceId();
      const hex = traceId.slice(3); // reuse the random hex for a readable slug
      const slug = `${prefix}-${hex}`.slice(0, 64);
      try {
        const rows = await sql`
          INSERT INTO saved_qrs (name, slug, destination, design, trace_id)
          VALUES (${"Unclaimed " + traceId}, ${slug}, ${destination},
                  ${designJson ? JSON.stringify(designJson) : "{}"}::jsonb, ${traceId})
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
