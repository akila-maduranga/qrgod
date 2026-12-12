// /admin dashboard: login, stats rendering, per-QR drill-down, CSV export.

const loginView = document.getElementById("login-view");
const dashboardView = document.getElementById("dashboard-view");
const loginError = document.getElementById("login-error");
const dashboardError = document.getElementById("dashboard-error");
let lastData = null;
let currentFilter = "all";

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function fmtTime(iso) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Colombo",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(iso));
}

function table(el, headers, rows) {
  el.innerHTML =
    "<thead><tr>" +
    headers.map((h) => `<th>${esc(h)}</th>`).join("") +
    "</tr></thead><tbody>" +
    (rows.length
      ? rows
          .map(
            (row) =>
              "<tr>" +
              row
                .map((cell) => {
                  if (cell && typeof cell === "object" && cell.html)
                    return `<td>${cell.html}</td>`;
                  if (cell && typeof cell === "object")
                    return `<td class="${cell.wrap ? "wrap" : ""}">${esc(cell.text)}</td>`;
                  return `<td>${esc(cell)}</td>`;
                })
                .join("") +
              "</tr>"
          )
          .join("")
      : `<tr><td colspan="${headers.length}" class="muted">No data yet</td></tr>`) +
    "</tbody>";
}

// ---- Per-QR filter (the "show tracking for each QR separately" selector) --

function filterLabel(slug, qrName) {
  if (slug === "general") return "General (home page QR)";
  return qrName ? `${qrName} (/q/${slug})` : slug;
}

function fillFilter(data) {
  const select = document.getElementById("qr-filter");
  const qrs = data.qrs || [];
  // Saved QRs first (most recently updated), then built-ins with scans.
  // Zero-scan QRs still appear — that is the point: made codes show up
  // before anyone scans them.
  const sorted = [...qrs].sort((a, b) => {
    const aSaved = a.qr_name ? 0 : 1, bSaved = b.qr_name ? 0 : 1;
    if (aSaved !== bSaved) return aSaved - bSaved;
    return (b.scans || 0) - (a.scans || 0);
  });
  const options = [`<option value="all">All QR codes</option>`]
    .concat(
      sorted.map(
        (q) =>
          `<option value="${esc(q.slug)}">${esc(filterLabel(q.slug, q.qr_name))} — ${q.scans || 0} scans</option>`
      )
    )
    .join("");
  select.innerHTML = options;
  select.value = sorted.some((q) => q.slug === currentFilter) ? currentFilter : "all";
  if (select.value !== currentFilter) currentFilter = "all";
}

function filterHint(data) {
  const el = document.getElementById("qr-filter-hint");
  const slug = currentFilter;
  if (slug === "all") {
    el.textContent = "Showing every QR code together. Pick one above to see its own tracking.";
    return;
  }
  const q = (data.qrs || []).find((x) => x.slug === slug);
  if (!q) {
    el.textContent = `Showing only QR "${slug}".`;
    return;
  }
  const parts = [`Showing only ${filterLabel(slug, q.qr_name)}.`];
  parts.push(`Scans: ${q.scans} · Unique scanners: ${q.unique_visitors}`);
  if (q.last_scan_at) parts.push(`Last scan ${fmtTime(q.last_scan_at)}`);
  if (q.first_scan_at) parts.push(`First scan ${fmtTime(q.first_scan_at)}`);
  el.textContent = parts.join(" · ");
}

// ---- Trend chart (inline SVG bars, no dependencies) -----------------------

function renderTrend(data) {
  const wrap = document.getElementById("trend-chart");
  const note = document.getElementById("trend-note");
  const trend = (data.trend || []).map((d) => ({
    day: d.day,
    scans: Number(d.scans) || 0,
    unique: Number(d.unique_visitors) || 0,
  }));
  if (!trend.length) {
    wrap.innerHTML = `<p class="muted">No scans in this window yet.</p>`;
    note.textContent = "";
    return;
  }
  // Fill the full window so empty days show as zero, not missing.
  const days = Number(data.days) || 30;
  const byDay = new Map(trend.map((d) => [d.day, d]));
  const series = [];
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(start);
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    const row = byDay.get(key);
    series.push({ day: key, scans: row ? row.scans : 0, unique: row ? row.unique : 0 });
  }
  const max = Math.max(...series.map((d) => Math.max(d.scans, d.unique)), 1);
  const W = 720;
  const H = 180;
  const padL = 28;
  const padB = 22;
  const plotW = W - padL - 8;
  const plotH = H - padB - 10;
  const bw = plotW / series.length;
  const bars = series
    .map((d, i) => {
      const hS = (d.scans / max) * plotH;
      const hU = (d.unique / max) * plotH;
      const x = padL + i * bw;
      return (
        `<rect x="${(x + bw * 0.08).toFixed(1)}" y="${(H - padB - hU).toFixed(1)}" width="${(bw * 0.32).toFixed(1)}" height="${hU.toFixed(1)}" fill="rgba(139,123,255,.45)"><title>${d.day}: ${d.unique} unique</title></rect>` +
        `<rect x="${(x + bw * 0.46).toFixed(1)}" y="${(H - padB - hS).toFixed(1)}" width="${(bw * 0.32).toFixed(1)}" height="${hS.toFixed(1)}" fill="url(#trendGrad)"><title>${d.day}: ${d.scans} scans</title></rect>`
      );
    })
    .join("");
  // X labels: first, middle, last day only, so they never collide.
  const labelIdx = [0, Math.floor(series.length / 2), series.length - 1];
  const labels = labelIdx
    .filter((v, i, a) => a.indexOf(v) === i)
    .map((i) => {
      const x = padL + i * bw + bw / 2;
      return `<text x="${x.toFixed(1)}" y="${H - 6}" font-size="10" fill="rgba(245,245,247,.55)" text-anchor="middle">${series[i].day.slice(5)}</text>`;
    })
    .join("");
  wrap.innerHTML =
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Scans per day">
      <defs><linearGradient id="trendGrad" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stop-color="#5ee7ff"/><stop offset="1" stop-color="#8b7bff"/>
      </linearGradient></defs>
      ${[0, 0.5, 1]
        .map((f) => {
          const y = (H - padB - f * plotH).toFixed(1);
          const v = Math.round(f * max);
          return `<line x1="${padL}" y1="${y}" x2="${W - 8}" y2="${y}" stroke="rgba(255,255,255,.1)"/>` +
            `<text x="${padL - 4}" y="${y}" font-size="10" fill="rgba(245,245,247,.55)" text-anchor="end">${v}</text>`;
        })
        .join("")}
      ${bars}${labels}
    </svg>
    <div class="trend-legend"><span><i class="sw scans"></i>Scans</span><span><i class="sw unique"></i>Unique scanners</span></div>`;
  const total = series.reduce((a, d) => a + d.scans, 0);
  const best = series.reduce((a, d) => (d.scans > a.scans ? d : a), series[0]);
  note.textContent =
    `${total} scans in the last ${days} days · busiest day ${best.day} (${best.scans} scans) · peak ${max} in a day`;
}

// ---- Dashboard rendering -----------------------------------------------------

function render(data) {
  lastData = data;
  const t = data.totals || {};
  const who = currentFilter === "all" ? "" : ` · ${filterLabel(currentFilter, (data.qrs || []).find((q) => q.slug === currentFilter)?.qr_name)}`;
  const cards = [
    [t.total_scans, `Total scans${who}`],
    [t.unique_visitors, `Unique scanners${who}`],
    [t.scans_today, `Scans today${who}`],
    [t.scans_7d, `Last 7 days${who}`],
    [t.scans_30d, `Last 30 days${who}`],
    [t.total_clicks, `Button clicks${who}`],
  ];
  document.getElementById("stat-grid").innerHTML = cards
    .map(
      ([value, label]) =>
        `<div class="stat-card"><b>${esc(value ?? 0)}</b><span>${esc(label)}</span></div>`
    )
    .join("");

  fillFilter(data);
  filterHint(data);
  renderTrend(data);

  const qrName = (slug) => {
    const q = (data.qrs || []).find((x) => x.slug === slug);
    return q && q.qr_name ? `${q.qr_name} (${slug})` : slug;
  };

  table(
    document.getElementById("campaign-table"),
    ["QR code", "Scans", "Unique", "Last 24h", "7 days", "30 days", "Last scan", ""],
    (data.qrs || []).map((r) => [
        { text: qrName(r.slug), wrap: true },
        { html: `<b>${esc(r.scans)}</b>` },
        r.unique_visitors,
        r.scans_24h,
        r.scans_7d,
        r.scans_30d,
        r.last_scan_at ? fmtTime(r.last_scan_at) : "—",
        { html: `<button class="btn ghost small" type="button" data-focus-qr="${esc(r.slug)}">View</button>` },
      ])
  );
  table(
    document.getElementById("target-table"),
    ["Button", "Clicks", "Sessions"],
    (data.byTarget || []).map((r) => [r.target, r.clicks, r.sessions])
  );
  table(
    document.getElementById("country-table"),
    ["Country", "Scans", "Unique"],
    (data.byCountry || []).map((r) => [r.country, r.scans, r.unique_visitors])
  );
  table(
    document.getElementById("city-table"),
    ["City", "Country", "Scans"],
    (data.byCity || []).map((r) => [r.city, r.country || "—", r.scans])
  );
  table(
    document.getElementById("device-table"),
    ["Device", "Scans", "Unique"],
    (data.byDevice || []).map((r) => [r.device, r.scans, r.unique_visitors])
  );
  table(
    document.getElementById("os-table"),
    ["Operating system", "Scans"],
    (data.byOs || []).map((r) => [r.os, r.scans])
  );
  table(
    document.getElementById("browser-table"),
    ["Browser", "Scans"],
    (data.byBrowser || []).map((r) => [r.browser, r.scans])
  );
  table(
    document.getElementById("language-table"),
    ["Language", "Scans"],
    (data.byLanguage || []).map((r) => [r.language, r.scans])
  );
  table(
    document.getElementById("hour-table"),
    ["Hour of day", "Scans"],
    (data.byHour || []).map((r) => [
      `${String(r.hour).padStart(2, "0")}:00–${String(r.hour).padStart(2, "0")}:59`,
      r.scans,
    ])
  );

  table(
    document.getElementById("recent-table"),
    ["When", "QR code", "Location", "Device", "Language / timezone", "Clicked", "Visits", "IP", ""],
    (data.recent || []).map((r) => [
      fmtTime(r.created_at),
      r.qr_name ? `${r.qr_name} (${r.campaign})` : r.campaign,
      {
        text: [r.city, r.region, r.country].filter(Boolean).join(", ") || "Unknown",
        wrap: true,
      },
      {
        text: [r.device, r.os, r.browser].filter(Boolean).join(" · "),
        wrap: true,
      },
      {
        text: [r.language, r.timezone].filter(Boolean).join(" · "),
        wrap: true,
      },
      { text: r.clicked || "—", wrap: true },
      r.visitor_scan_count > 1 ? `${r.visitor_scan_count} scans` : "First scan",
      r.ip || "",
      { html: `<button class="btn ghost small danger" type="button" data-delete-scan="${esc(r.id)}">Delete</button>` },
    ])
  );
}

async function loadStats() {
  dashboardError.textContent = "";
  const days = document.getElementById("trend-days").value;
  const url = `/api/admin/stats?qr=${encodeURIComponent(currentFilter)}&days=${days}`;
  let res;
  try {
    res = await fetch(url);
  } catch (_) {
    // Network-level failure (offline, DNS, proxy) — not an API response.
    loginView.hidden = true;
    dashboardView.hidden = false;
    dashboardError.textContent =
      "Could not reach the stats API. Check your connection and that the site is deployed.";
    return;
  }
  if (res.status === 401) {
    dashboardView.hidden = true;
    loginView.hidden = false;
    return;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    loginView.hidden = true;
    dashboardView.hidden = false;
    // Distinct, actionable causes instead of one dead-end message:
    if (res.status === 404) {
      dashboardError.textContent =
        "The stats API returned 404 — the deployment does not have the /api functions. " +
        "Redeploy the full project folder (Vercel preset: Other, no build command) so /api/ is uploaded too.";
    } else if (res.status === 503) {
      dashboardError.textContent =
        "DATABASE_URL is not set in Vercel env vars. Add it (Neon pooled connection string), " +
        "then redeploy — the tables create themselves on first use.";
    } else if (res.status === 500 && data.error) {
      dashboardError.textContent = data.error;
    } else {
      dashboardError.textContent =
        data.error ||
        `Stats failed (HTTP ${res.status}). Open the browser dev console / Vercel function logs for details.`;
    }
    return;
  }
  loginView.hidden = true;
  dashboardView.hidden = false;
  render(data);
}

document.getElementById("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";
  const password = document.getElementById("password").value;
  const res = await fetch("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    loginError.textContent = data.error || "Login failed";
    return;
  }
  document.getElementById("password").value = "";
  loadStats();
});

// Tabs: scan stats / QR generator / Image QR
const statsView = document.getElementById("stats-view");
const qrView = document.getElementById("qr-view");
const imageView = document.getElementById("image-view");
const tabStats = document.getElementById("tab-stats");
const tabQr = document.getElementById("tab-qr");
const tabImage = document.getElementById("tab-image");
function showTab(which) {
  const qr = which === "qr";
  const image = which === "image";
  statsView.hidden = qr || image;
  qrView.hidden = !qr || image;
  imageView.hidden = !image;
  tabStats.classList.toggle("ghost", qr || image);
  tabQr.classList.toggle("ghost", !qr);
  tabImage.classList.toggle("ghost", !image);
}
tabStats.addEventListener("click", () => {
  history.replaceState(null, "", location.pathname);
  showTab("stats");
});
tabQr.addEventListener("click", () => {
  history.replaceState(null, "", "#qr");
  showTab("qr");
});
tabImage.addEventListener("click", () => {
  history.replaceState(null, "", "#image");
  showTab("image");
});
if (location.hash === "#qr") showTab("qr");
else if (location.hash === "#image") showTab("image");

// Per-QR filter controls
document.getElementById("qr-filter").addEventListener("change", (event) => {
  currentFilter = event.target.value;
  loadStats();
});
document.getElementById("trend-days").addEventListener("change", loadStats);
document.getElementById("refresh-btn").addEventListener("click", loadStats);

// "View" button on a QR row jumps the dashboard to that QR's tracking.
document.getElementById("campaign-table").addEventListener("click", (event) => {
  const btn = event.target.closest("[data-focus-qr]");
  if (!btn) return;
  currentFilter = btn.getAttribute("data-focus-qr");
  loadStats();
  document.getElementById("qr-filter").focus();
});

// Delete one scan (e.g. a test scan)
document.getElementById("recent-table").addEventListener("click", async (event) => {
  const btn = event.target.closest("[data-delete-scan]");
  if (!btn) return;
  if (!confirm("Delete this scan and its clicks?")) return;
  const res = await fetch("/api/admin/delete-scan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: Number(btn.getAttribute("data-delete-scan")) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    dashboardError.textContent = data.error || "Could not delete that scan.";
    return;
  }
  loadStats();
});

// Clear ALL scan data (test/mock rows) — double confirmation, irreversible
document.getElementById("clear-data-btn").addEventListener("click", async () => {
  if (!confirm("Delete ALL scan and click data from the database? This cannot be undone.")) return;
  if (!confirm("Really sure? Every recorded scan will be permanently removed.")) return;
  const res = await fetch("/api/admin/clear", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: "DELETE_ALL_SCAN_DATA" }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    dashboardError.textContent = data.error || "Could not clear the data.";
    return;
  }
  loadStats();
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
  dashboardView.hidden = true;
  loginView.hidden = false;
});

// CSV of the currently loaded view — filtered rows when a QR is selected.
document.getElementById("csv-btn").addEventListener("click", () => {
  const rows = (lastData && lastData.recent) || [];
  const headers = [
    "created_at", "campaign", "path", "city", "region", "country",
    "device", "os", "browser", "language", "timezone",
    "screen_width", "screen_height", "clicked", "visitor_scan_count",
    "ip", "referrer",
  ];
  const csv = [headers.join(",")]
    .concat(
      rows.map((r) =>
        headers
          .map((h) => `"${String(r[h] ?? "").replaceAll('"', '""')}"`)
          .join(",")
      )
    )
    .join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = `godzilla-qr-scans-${currentFilter}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
});

loadStats();
