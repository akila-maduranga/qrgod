// Godzilla Cinegraph QR landing page: campaign links + scan/click tracking.
// Tracking posts to /api/track (Vercel function -> Neon). If the database
// env vars are not set yet, tracking fails silently and the page still works.

const MAIN_SITE = "https://www.godzillacinegraph.com";

// QR path -> page on the main site. Add a line for each new QR code.
const ROUTES = {
  "": "/",
  card: "/",
  flyer: "/",
  poster: "/",
  store: "/store",
  portfolio: "/portfolio",
  contact: "/contact",
};

function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

(function () {
  const code = location.pathname.replace(/^\/+|\/+$/g, "").toLowerCase();
  const known = Object.prototype.hasOwnProperty.call(ROUTES, code);
  // Saved named QRs live at /q/<slug> and are tracked by their slug.
  const slugMatch = code.match(/^q\/([a-z0-9][a-z0-9-]{0,63})$/);
  const slug = slugMatch ? slugMatch[1] : null;
  // Traceback: printed codes can carry /t/<trace_id>, which is stable across
  // slug renames. Scans are tracked under the QR's CURRENT slug (fetched
  // from the public resolver) so stats stay attached to the right QR, while
  // identifying and claiming the code is admin-only.
  const traceMatch = code.match(/^t\/(tr-[a-z0-9-]{2,32})$/);
  const traceId = traceMatch ? traceMatch[1] : null;
  let campaign = slug || (known && code ? code : "general");

  // Website button keeps the QR campaign tracking parameters.
  function setWebsiteHref(destination) {
    try {
      const url = new URL(destination, MAIN_SITE);
      url.searchParams.set("utm_source", "qr");
      url.searchParams.set("utm_medium", "offline");
      url.searchParams.set("utm_campaign", campaign);
      document.querySelectorAll("[data-go]").forEach((a) => (a.href = url.href));
    } catch (_) {}
  }
  setWebsiteHref(known ? ROUTES[code] : "/");

  // ---- Public side of a /t/<trace_id> scan ------------------------------
  // /api/track records the scan, but it needs the QR's slug. That lookup
  // is public (name-free): /api/resolve-by-trace returns only slug +
  // destination — never the QR's name, destination URL of admin records.
  // The claim form below appears only when the admin-gated GET /api/trace
  // answers 200, i.e. this browser carries the admin session cookie.
  async function resolveTrace(id) {
    try {
      const res = await fetch(`/api/resolve-by-trace?trace_id=${encodeURIComponent(id)}`);
      const data = await res.json().catch(() => ({}));
      if (data && data.ok && data.qr && data.qr.slug) {
        // Attach this scan (and future clicks) to the QR's current slug so
        // the stats follow the QR even while it is still unclaimed.
        campaign = data.qr.slug;
        setWebsiteHref(data.qr.destination || "/");
        if (typeof window.__gzApplyCampaign === "function") {
          window.__gzApplyCampaign(campaign);
        }
      }
    } catch (_) {}
    // Admin gate: only a logged-in admin session gets the identifying
    // banner + claim form. The public response is a plain 404 — nothing
    // renders for a random scanner.
    try {
      const res = await fetch(`/api/trace?trace_id=${encodeURIComponent(id)}`);
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (data && data.ok && data.qr) {
        showTracePanel(data.qr);
      }
    } catch (_) {}
  }

  // Admin-only banner + inline claim form ("stuck it at" location name).
  function showTracePanel(qr) {
    const el = document.getElementById("trace-banner");
    if (!el) return;
    el.hidden = false;
    const claimed = qr.claimed || qr.claimed_at;
    el.innerHTML =
      `<b>${esc(qr.name)}</b> · trace ${esc(qr.trace_id)} · /q/${esc(qr.slug)}` +
      (qr.scans ? ` · ${qr.scans} scans` : " · no scans yet") +
      `<form id="claim-form" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
         <label style="display:flex;gap:6px;align-items:center;font-size:13px">
           <span>${claimed ? "Rename this QR to" : "You stuck this at (location name)"}</span>
           <input type="text" id="claim-name" placeholder="e.g. Kandy bus stand" maxlength="80"
                  value="${esc(claimed ? qr.name : "")}" style="padding:6px 8px;border-radius:8px;border:1px solid rgba(139,123,255,.5);background:rgba(0,0,0,.4);color:inherit">
         </label>
         <button type="submit" style="padding:6px 14px;border-radius:8px;border:1px solid rgba(139,123,255,.5);background:rgba(139,123,255,.25);color:inherit;cursor:pointer">
           ${claimed ? "Rename" : "Claim this QR"}
         </button>
       </form>
       <p id="claim-status" style="margin:6px 0 0;font-size:12px;color:rgba(245,245,247,.7)"></p>`;
    const form = document.getElementById("claim-form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const status = document.getElementById("claim-status");
      const name = document.getElementById("claim-name").value.trim();
      status.textContent = "Saving…";
      try {
        const res = await fetch("/api/trace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ trace_id: qr.trace_id, name }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          status.textContent = `Saved — this QR is now "${data.qr.name}" (/q/${data.qr.slug}).`;
          el.querySelector("b").textContent = data.qr.name;
        } else {
          status.textContent = (data && data.error) || "Could not save — check you are still logged in.";
        }
      } catch (_) {
        status.textContent = "Could not save — check your connection.";
      }
    });
  }

  function esc(s) {
    return String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  // For a named QR, point the Website button at its saved destination.
  if (slug) {
    fetch(`/api/resolve?slug=${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data && data.ok && data.qr && data.qr.destination) {
          setWebsiteHref(data.qr.destination);
        }
      })
      .catch(() => {});
  }

  // Traceback: identify + claim (admin-only UI; tracking handled above).
  // traceReady resolves when the QR's slug is known (or lookup failed) so
  // the first scan below is recorded under the QR's real slug, not
  // "general", even for an unclaimed field QR.
  let traceReady = Promise.resolve();
  if (traceId) {
    traceReady = resolveTrace(traceId);
  }

  // Anonymous visitor id (stored only in this browser) so the admin panel
  // can tell first-time scanners from repeat ones. The server stores a
  // hash of it, never the raw value.
  let visitorId = null;
  try {
    visitorId = localStorage.getItem("gz_visitor_id");
    if (!visitorId) {
      visitorId = uuid();
      localStorage.setItem("gz_visitor_id", visitorId);
    }
  } catch (_) {
    visitorId = null;
  }
  const sessionId = uuid();

  // Don't record local development or explicit test visits (?notrack=1),
  // so the admin database only ever holds real scans.
  const trackingOff =
    ["localhost", "127.0.0.1", ""].includes(location.hostname) ||
    new URLSearchParams(location.search).has("notrack");

  function send(payload) {
    if (trackingOff) return;
    const body = JSON.stringify({
      sessionId,
      visitorId,
      campaign,
      path: location.pathname,
      referrer: document.referrer || null,
      language: navigator.language || null,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || null,
      screenWidth: window.screen ? window.screen.width : null,
      screenHeight: window.screen ? window.screen.height : null,
      ...payload,
    });
    try {
      if (navigator.sendBeacon) {
        const ok = navigator.sendBeacon(
          "/api/track",
          new Blob([body], { type: "application/json" })
        );
        if (ok) return;
      }
    } catch (_) {}
    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  }

  // First scan waits for the trace slug (if any) so it lands under the
  // right QR; button clicks after that are always post-resolve.
  traceReady.then(() => send({ type: "scan" }));

  document.querySelectorAll("[data-track]").forEach((a) => {
    a.addEventListener("click", () => {
      send({ type: "click", target: a.getAttribute("data-track") });
      // Also report to Vercel Web Analytics as a custom event.
      if (window.va) {
        window.va("event", {
          name: "qr_button_click",
          data: { target: a.getAttribute("data-track"), campaign },
        });
      }
    });
  });
})();
