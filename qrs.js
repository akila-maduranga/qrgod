// /api/admin/qrs — named, saved QR codes, each tracked separately.
//   GET    list saved QRs with per-QR scan/click stats
//   POST   create or update a saved QR { id?, name, slug, destination,
//          design, logoDataUrl }
//   DELETE delete a saved QR { id } (its past scans stay in the stats)
// A saved QR encodes https://YOUR-DOMAIN/q/<slug>; scans of that link are
// recorded with campaign = slug, so every named QR is tracked on its own.
// Requires the admin session cookie.

import { getSql, ensureSchema, isAdmin, readJson, clean } from "../_lib.js";

const RESERVED = new Set([
  "admin", "api", "q", "general", "card", "flyer", "poster", "store",
  "portfolio", "contact", "vendor", "style", "app", "index",
]);

function validSlug(slug) {
  return (
    typeof slug === "string" &&
    /^[a-z0-9][a-z0-9-]{0,63}$/.test(slug) &&
    !RESERVED.has(slug)
  );
}

function validDestination(value) {
  if (!value) return "https://www.godzillacinegraph.com/";
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.href;
  } catch (_) {
    return null;
  }
}

export default async function handler(req, res) {
  if (!isAdmin(req)) {
    return res.status(401).json({ ok: false, error: "Not logged in" });
  }
  const sql = getSql();
  if (!sql) {
    return res
      .status(503)
      .json({ ok: false, error: "DATABASE_URL is not set in Vercel env vars" });
  }

  try {
    await ensureSchema(sql);

    if (req.method === "GET") {
      const qrs = await sql`
        SELECT
          q.id, q.name, q.slug, q.destination, q.design, q.logo_data_url,
          q.created_at, q.updated_at,
          COUNT(DISTINCT s.id)::int AS scans,
          COUNT(DISTINCT s.visitor_hash)::int AS unique_visitors,
          COUNT(DISTINCT c.id)::int AS clicks,
          MAX(s.created_at) AS last_scan_at
        FROM saved_qrs q
        LEFT JOIN scans s ON s.campaign = q.slug
        LEFT JOIN clicks c ON c.campaign = q.slug
        GROUP BY q.id
        ORDER BY q.updated_at DESC
        LIMIT 200`;
      return res.status(200).json({ ok: true, qrs });
    }

    if (req.method === "POST") {
      const body = await readJson(req);
      const name = clean(body.name, 80);
      const slug = clean(body.slug, 64)?.toLowerCase();
      const destination = validDestination(clean(body.destination, 500));
      const design = body.design && typeof body.design === "object" ? body.design : {};
      const logoDataUrl =
        typeof body.logoDataUrl === "string" && body.logoDataUrl.startsWith("data:image/")
          ? body.logoDataUrl
          : null;

      if (!name) return res.status(400).json({ ok: false, error: "Give the QR a name" });
      if (!validSlug(slug)) {
        return res.status(400).json({
          ok: false,
          error: "Slug must be lowercase letters, numbers and hyphens, and not a reserved word",
        });
      }
      if (!destination) {
        return res.status(400).json({ ok: false, error: "Destination must be a valid http(s) URL" });
      }
      if (JSON.stringify(design).length > 200000) {
        return res.status(400).json({ ok: false, error: "Design data is too large" });
      }
      if (logoDataUrl && logoDataUrl.length > 1500000) {
        return res.status(400).json({
          ok: false,
          error: "Logo is too large to save (over ~1 MB). Use a smaller logo file.",
        });
      }

      const id = Number(body.id) || null;
      let rows;
      if (id) {
        rows = await sql`
          UPDATE saved_qrs
          SET name = ${name}, slug = ${slug}, destination = ${destination},
              design = ${JSON.stringify(design)}::jsonb,
              logo_data_url = ${logoDataUrl}, updated_at = now()
          WHERE id = ${id}
          RETURNING id, name, slug, destination, created_at, updated_at`;
        if (!rows.length) {
          return res.status(404).json({ ok: false, error: "Saved QR not found" });
        }
      } else {
        rows = await sql`
          INSERT INTO saved_qrs (name, slug, destination, design, logo_data_url)
          VALUES (${name}, ${slug}, ${destination},
                  ${JSON.stringify(design)}::jsonb, ${logoDataUrl})
          RETURNING id, name, slug, destination, created_at, updated_at`;
      }
      return res.status(200).json({ ok: true, qr: rows[0] });
    }

    if (req.method === "DELETE") {
      const body = await readJson(req);
      const id = Number(body.id || req.query?.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ ok: false, error: "Invalid QR id" });
      }
      const deleted = await sql`DELETE FROM saved_qrs WHERE id = ${id} RETURNING id, name`;
      if (!deleted.length) {
        return res.status(404).json({ ok: false, error: "Saved QR not found" });
      }
      return res.status(200).json({ ok: true, deleted: deleted[0] });
    }

    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (err) {
    if (err && err.code === "23505") {
      return res.status(409).json({
        ok: false,
        error: "That slug is already used by another saved QR. Pick a different one.",
      });
    }
    console.error("qrs failed", err);
    return res.status(500).json({ ok: false, error: "Could not save/load QR codes" });
  }
}
