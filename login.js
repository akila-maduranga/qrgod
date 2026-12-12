// POST /api/admin/login — checks ADMIN_PASSWORD and sets the session cookie.

import {
  passwordMatches,
  sessionCookie,
  clientIp,
  readJson,
} from "../_lib.js";

// Best-effort brute-force slowdown (per warm function instance).
const attempts = new Map();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;

function rateLimited(ip) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  attempts.set(ip, list);
  return list.length >= MAX_ATTEMPTS;
}

function recordAttempt(ip) {
  const list = attempts.get(ip) || [];
  list.push(Date.now());
  attempts.set(ip, list);
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!process.env.ADMIN_PASSWORD) {
    return res
      .status(503)
      .json({ ok: false, error: "ADMIN_PASSWORD is not set in Vercel env vars" });
  }

  const ip = clientIp(req) || "unknown";
  if (rateLimited(ip)) {
    return res
      .status(429)
      .json({ ok: false, error: "Too many attempts. Try again in 15 minutes." });
  }

  const body = await readJson(req);
  if (!passwordMatches(body.password)) {
    recordAttempt(ip);
    await new Promise((resolve) => setTimeout(resolve, 600));
    return res.status(401).json({ ok: false, error: "Wrong password" });
  }

  attempts.delete(ip);
  res.setHeader("Set-Cookie", sessionCookie());
  return res.status(200).json({ ok: true });
}
