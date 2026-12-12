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
  const campaign = slug || (known && code ? code : "general");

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

  send({ type: "scan" });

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
