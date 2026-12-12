# Godzilla Cinegraph QR page + scan tracking

Linktree-style contact page for QR codes, with scan tracking in Neon
(Postgres) and a password-protected admin panel at `/admin`.
Hosted on Vercel: static page + serverless functions in `api/`.

## What gets tracked

Every page load records one scan, and every button tap records a click:

- Which QR code (`/card`, `/flyer`, `/poster`, `/store`, `/portfolio`,
  `/contact`, or `/` = general)
- Time of the scan
- Approximate location from the IP address (city / region / country,
  via Vercel's edge headers — no GPS, no permission prompt)
- Device, operating system, browser (including in-app browsers)
- Language, timezone, screen size, referrer
- IP address
- A random anonymous visitor ID kept in the scanner's browser
  (only a hash is stored) so repeat scanners can be recognised
- Which buttons they tapped (Website, WhatsApp, Email, socials)

It cannot tell you a scanner's name or phone number — nobody can get
that from a QR scan. You find out who they are when they message you.

## Setup (one time)

### 1. Create the Neon database
- In Neon, create a project (or use an existing one) and copy the
  **pooled** connection string from Connect.
- Or in Vercel, open the project > Storage > Neon and connect it —
  Vercel then sets the database env vars for you automatically.
- No tables to create: the app creates `scans` and `clicks` on first use.

### 2. Set env vars in Vercel
Project > Settings > Environment Variables (Production, Preview,
Development), then redeploy:

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon pooled connection string |
| `ADMIN_PASSWORD` | Password for `/admin` |
| `ADMIN_SESSION_SECRET` | Long random string (`openssl rand -hex 32`) |

`NEON_DATABASE_URL` and `POSTGRES_URL` are also accepted instead of
`DATABASE_URL`. See `.env.example`.

### 3. Deploy
- **CLI:** run `npx vercel --prod` inside this folder.
- **GitHub:** push these files to a repository, then import it at
  vercel.com/new. Framework preset: Other. Leave the build command empty.
  Vercel installs `@neondatabase/serverless` from `package.json`.

### 4. Use your own domain (do this before printing)
In the Vercel project, open Settings > Domains, add
`qr.godzillacinegraph.com`, and create the DNS record Vercel shows you.
Point QR codes at this domain so you can change hosting later without
reprinting.

## Vercel Web Analytics

`@vercel/analytics` is installed, and the public page loads it the
plain-HTML way (`/_vercel/insights/script.js`) — the
`@vercel/analytics/next` import is only for Next.js apps and would not
work on this static site. Button taps are also sent as a
`qr_button_click` custom event.

One dashboard step: in Vercel, open the project > **Analytics** >
**Enable**, then redeploy. Until then the script simply does nothing.
The admin page is not tracked.

## QR generator

In `/admin`, open the **QR generator** tab (or go straight to
`/admin#qr`). Everything is customizable with a live preview:

- **Content:** pick a QR route (card, flyer, poster, store, portfolio,
  contact, general) and the URL fills in automatically, or type any
  custom URL/text. Error-correction level and quiet-zone size included.
- **Presets:** Classic, Godzilla dark, Godzilla iris, Minimal light,
  Neon night, Sunset fade, Gold lux — plus three full **poster
  layouts**: Poster: event (elegant Playfair headline, gold border),
  Poster: promo (dark card, Anton, gradient modules, shadowed text) and
  Poster: bold (gold Bebas on near-black).
- **Colors:** module, background, eye outer/inner, gradient modules
  (end color + angle), transparent background.
- **Shapes:** module style (square, rounded, dots, diamond, bars, star,
  leaf, hexagon, heart, cross), eye style (square, rounded, circle,
  squircle, leaf), module size and module rotation.
- **Design file:** export the whole design (colors, shapes, text, frame
  plus logo) as a small JSON file and import it in another browser or on
  a teammate's machine. **Undo** steps back through edits; **Randomize**
  picks a new scannable look.
- **Logo:** add one by file picker, by dropping an image on the live
  preview, or by pasting from the clipboard (Ctrl/Cmd+V) — non-images are
  rejected with a clear message. Size, padding, background color, shape
  (rounded/square/circle), clear modules behind it. Error correction
  switches to H automatically. The area cleared for the logo snaps to
  whole QR modules (a half-cleared module row reads as noise to
  scanners), and oversized logos are downscaled with high-quality
  filtering so they stay crisp in exports. Positioning is robust: drag
  the logo directly on the preview (snaps to centre, double-click
  re-centres), use Centre/Top/Bottom/Left/Right buttons or X/Y offset
  sliders, and rotate it. The logo is clamped inside the QR area,
  wide/tall logos keep their aspect ratio in Contain fit (Cover fills and
  may crop), and you get a warning if it overlaps a corner eye pattern
  or sits too far off-centre to scan reliably.
- **Text & frame:** top/bottom/sub text, font, size, color, letter
  spacing, bold; alignment (left/centre/right) and placement (above or
  below the QR) for the top and bottom text, so e.g. the headline can
  sit under the code; frame style (none, card, border, banner, rounded
  card, ticket dashed border), frame and accent colors, padding, corner
  radius. Text sizes are measured against the shaped glyphs and fitted
  once, so the preview, the PNG and the SVG all show the same sizes and
  over-wide text scales down proportionally instead of being squashed.
- **Poster typography:** 24 fonts in grouped lists — poster display
  (Anton, Bebas Neue, Archivo Black, Alfa Slab One, Bungee, Righteous),
  elegant/event (Playfair Display, DM Serif Display, Abril Fatface,
  Lobster, Pacifico, Caveat), clean/body (Inter, Oswald, Space Grotesk,
  Georgia, Courier New…) and Noto Sans Sinhala. Text **case** (as
  typed / UPPER / lower) is applied before measuring, and a **text
  style** effect (solid, outline-only, shadow) renders identically on
  canvas, PNG and SVG. Bottom text can go up to 140 px and sub text to
  80 px for poster-scale type.
- **Print / poster export:** pick a paper size (A4, A3, A2, A1, US
  Letter, US Tabloid, 4×6 and 5×7 photo/flyer) and DPI (150/300/600)
  and download a print-ready PNG of the whole poster — texts, frame and
  QR — at exact paper proportions. The note shows the pixel size and
  how wide the QR prints in mm plus the distance it will scan from
  (rule of thumb: the QR should be about 1/10 of the scan distance,
  and never under 2 cm on paper). The regular PNG export now reaches
  8192 px for large posters.
- **Sinhala text:** type සිංහල in any text field — it renders shaped
  (conjuncts and vowel signs) in the preview, PNG and SVG. The **Noto
  Sans Sinhala** font is available in the font list, every other font
  falls back to it automatically for Sinhala glyphs, letter-spacing is
  skipped for complex scripts so the shaping stays intact, and long
  runs shrink to fit the card. Sinhala in the QR content itself is
  UTF-8 encoded and scans fine.
- **Export:** PNG at 512–4096 px or SVG for print. The design
  auto-saves in your browser.

The generator warns about low contrast, inverted colors, a too-small
quiet zone, and oversized logos. Always test-scan before printing.

## Image QR Maker

The third tab in `/admin` (**Image QR**, or `/admin#image`) turns a
picture into a QR code, entirely in the browser:

- The image is **halftoned through the QR modules** with Floyd–Steinberg
  error diffusion (the reference implementation's algorithm): the picture
  is sampled into a 3×-per-module sub-cell grid, thresholded so the image
  shows through as a halftone, while the centre sub-cell of every module
  keeps the module's real value (the "1/3 dot floor" from QR-art
  research) and the timing strip and alignment blocks stay pure.
- **Styled finder eyes**: the three corner eyes are overdrawn as crisp
  rounded rings in your chosen colors (exact 7-module geometry, 1:1:3:1:1
  ratio preserved), so the code reads as a designed object instead of a
  dithered blob.
- **One-click color themes** (Godzilla, Iris, Ocean, Sunset, Forest,
  Graphite) set the ink gradient, eye ring/core colors and background at
  once; ink can also be a solid color, a linear gradient at any angle, or
  a radial gradient.
- **Verdict chip**: after every change the canvas is re-decoded with
  jsQR and the status line shows "Scans ✓ decodes to your link" or a
  concrete retry hint — no more guessing whether the picture broke the
  code.
- Add the image by clicking the drop-zone card, by dropping a file on
  the preview, or by pasting from the clipboard (Ctrl/Cmd+V); non-images
  are rejected with a clear message. The chosen picture shows as a
  thumbnail in the drop zone.
- Controls: link/text, error correction (L/M/Q/H), QR version 4–25
  (detail), contrast, brightness, square or round dot style, invert, ink
  style/colors, gradient angle, eye ring/core colors, background.
- Export as PNG (512–4096 px) or as a vector SVG (compact path, one
  segment per horizontal run) for print.
- This is a static code: the link is encoded directly, with no scan
  tracking. Keep the ink dark and the background light, leave the quiet
  zone clear, print at least 1.5 inches (4 cm) wide, and test on both
  iPhone and Android before printing.

### Named, saved QR codes (track each one)

At the top of the QR generator tab, give the QR a **name** (the slug
auto-fills, e.g. "Kandy shop counter" -> `kandy-shop-counter`), set a
**destination**, and click **Save QR**. Saved QRs are stored in Neon
(`saved_qrs` table: name, slug, destination, full design, logo).

- A saved QR encodes `https://YOUR-DOMAIN/q/<slug>`. Every scan is
  recorded under that slug, so the stats show it by name
  ("Kandy shop counter (kandy-shop-counter)") in By QR code and
  Recent scans.
- The saved list shows per-QR scans, unique scanners, clicks, and
  last scan time. Load, Duplicate, Copy link, or Delete any of them;
  search by name or slug.
- The destination is where the landing page's Website button sends
  people (with `utm_campaign=<slug>`), so you can change it later in
  the admin panel without reprinting the QR code.
- Editing a loaded QR and saving updates it in place. Duplicate
  creates a separately tracked copy. Deleting a saved QR keeps its
  past scans in the stats, but printed copies will no longer resolve
  to its destination.
- Clear all scan data does not delete saved QR designs.
- **Every saved QR also appears immediately in the stats selector — even
  with zero scans.** (The list is built from the saved QRs themselves, not
  from scan rows, so a freshly made code shows up before anyone scans it.)

### Traceback — identify a printed QR by scanning it (admin-only)

Each saved QR carries a stable **trace id** (like `TR-a1b2c3d4`) that
survives slug renames, shown in the saved list's **Trace** column.

- **Tracing and editing are admin-only now.** A member of the public who
  scans a `/t/…` trace link sees only the normal landing page — no QR
  name, no claim form, nothing. When **you** scan it while logged into
  `/admin` (same browser, the session cookie does the gating), the page
  shows the QR's record: name, trace id, tracking slug, scan count.
- In the admin panel's QR tab, the **Traceback lookup** box accepts a
  trace id (or a pasted `/t/…` link): on a hit it loads that QR record
  straight into the editor so you can fix its name and press Save QR.
- The lookup is case-insensitive, so a lowercase scanned link and the
  stored `TR-…` id match. Trace ids are unique (DB index) and are
  assigned once at creation; renaming the QR never changes them, so old
  prints keep tracing back forever.

### Bulk field QRs — print a batch, stick them anywhere, claim on scan

The QR tab's **Bulk field QRs** card creates a batch of 1–100 anonymous
QRs, each with its own trace id, name "Unclaimed …", and a
`<prefix>-<hex>` slug.

- **Every sticker carries the design currently in the studio** — frame,
  gradients, module and eye shapes, top/bottom/sub texts, and the studio's
  live logo. Bulk codes are rendered through the exact same pipeline as a
  normal designed QR, so "print a bulk" does not mean plain black-and-white
  squares: design the studio first (pick a preset, tweak colors, drop in
  the logo), then create the batch. Only the encoded content differs —
  each sticker encodes its own `/t/<trace id>` link.
- Field durability is enforced per sticker: error correction is raised to
  at least **M** and the quiet zone to at least **3 modules**, whatever the
  studio sliders say, so a dense design still scans after die-cutting.
- The design snapshot is stored on every QR of the batch (the same design
  JSON as a normal saved QR, minus the per-sticker content), so loading a
  claimed QR later shows exactly the design that was printed on its
  sticker.
- **Print the sticker sheet** (the Print button shows only the stickers,
  cut lines between them, three per row for A4). With "print each sticker's
  trace id" checked (default), each sticker also carries its trace id as a
  small caption under it — a damaged print can still be typed into the
  traceback box.
- Stick them anywhere: walls, shops, events. Every sticker opens the
  normal landing page when scanned, and the scan is tracked under the
  QR's slug right away — the sticker works from the first public scan,
  claimed or not.
- Walk around with your phone later: scan a sticker **while logged into
  `/admin`** and the page shows the claim form — type where you stuck it
  ("Kandy bus stand") and press **Claim this QR**. The QR joins the
  tracked list under that name, `claimed_at` is stamped, and the
  **Unclaimed** badge disappears from the saved list.
- Renaming later (from the claim form or the panel) keeps the first
  claim time; the trace id never changes.

### Sinhala fonts

The font list now has seven Sinhala-capable families: **Noto Sans
Sinhala** (clean sans), **Noto Serif Sinhala** (serif), **Abhaya Libre**
(the classic FM Abhaya newspaper face), **Gemunu Libre** (modern sans),
**Yaldevi** (condensed, for titles), **Maname** (quirky text face) and
**Stick No Bills** (stencil display). Any Sinhala text renders shaped
(conjuncts, vowel signs) in preview, PNG and SVG; picking a Sinhala
family also styles Latin text with the same face. Non-Sinhala fonts
still fall back to Noto Sans Sinhala for සිංහල glyphs automatically.

## Admin panel

Go to `https://YOUR-DOMAIN/admin`, enter `ADMIN_PASSWORD`. You get:

- **Per-QR tracking:** the "Show tracking for" selector at the top lists
  every QR code (saved ones by name, built-in ones by route) with its
  scan count. Pick one and the whole dashboard — totals, trend, every
  breakdown, and recent scans — filters to that QR alone. The **View**
  button on any row in "By QR code" does the same in one click.
  Saved QRs appear even with zero scans; per-QR counts come from
  pre-aggregated subqueries, so scans and clicks no longer multiply
  each other's counts.
- A daily **scan trend chart** (scans + unique scanners, last 7/30/90
  days) for the selected QR or all QRs, with busiest-day summary.
- Totals: scans, unique scanners, today / 7 days / 30 days, button
  clicks — all for the selected QR.
- Breakdowns by QR code (scans, unique, 24h/7d/30d, last scan), button
  (clicks + sessions), country, city, device, operating system,
  browser, language, and hour of day.
- The 200 most recent scans with location, device, what they tapped,
  and whether it was their first scan or a repeat.
- CSV download of the recent scans, named for the selected QR.
- Delete any single scan, or clear all scan data (double confirmation).

Login lasts 7 days (HttpOnly signed cookie). To change the password,
update `ADMIN_PASSWORD` in Vercel and redeploy.

## Troubleshooting

The dashboard error message tells you the exact cause. If you still see
a failure, match it here:

- **"DATABASE_URL is not set in Vercel env vars"** — add the Neon
  **pooled** connection string in Project > Settings > Environment
  Variables (Production, Preview, Development), then **redeploy**. Env
  vars only apply to functions on a new deployment. No migration step:
  tables are created on first request.
- **"The deployment does not have the /api functions" (404)** — the
  deploy uploaded only static files. Deploy from the folder that
  contains `api/` (framework preset **Other**, build command empty).
  If you import from GitHub, make sure `api/`, `admin.html`,
  `qr-studio.js`, `image-qr.js`, and `vendor/` are all committed.
- **"Stats query failed: …"** — a real Postgres error follows the
  colon (e.g. `relation "scans" does not exist`). It is safe to share
  that text with whoever manages the database; the queries create
  their own tables, so this usually means a permission or connection
  issue in Neon, or a `saved_qrs` table created by a much older
  deployment.
- **QR preview is blank / "That content is too long"** — the QR
  generator needs text in the **URL or text** field; presets fill it
  automatically. A very long URL can exceed the QR capacity at
  error-correction H — lower it to M or shorten the link.
- **Login rejected** — `ADMIN_PASSWORD` must be set in env vars and
  you must have redeployed after setting it. Ten wrong attempts lock
  the IP out for 15 minutes.
- **Nothing records** — scans are not tracked from `localhost`,
  `?notrack=1` links, or bot user agents. Visit the page through the
  deployed domain.
- **Stats fine but "By QR code" shows a slug you never made** — that
  is someone scanning a mistyped path; every page load of `/anything`
  lands in the stats under that name. Delete test rows with the
  **Delete** button in Recent scans.

### No mock data

This code never seeds sample/mock rows — the tables start empty and
only real page loads recorded by `/api/track` appear. Bots, crawlers,
headless test browsers, localhost visits, and `?notrack=1` visits are
not recorded. To remove test scans you made yourself, use the
**Delete** button on any row in Recent scans, or **Clear all scan
data** in the stats toolbar (asks twice, then permanently truncates
both tables).

## QR links

| QR code points to | Campaign in admin | Website button goes to |
|---|---|---|
| `https://YOUR-DOMAIN/` | general | Home |
| `https://YOUR-DOMAIN/card` | card | Home |
| `https://YOUR-DOMAIN/flyer` | flyer | Home |
| `https://YOUR-DOMAIN/poster` | poster | Home |
| `https://YOUR-DOMAIN/store` | store | Store |
| `https://YOUR-DOMAIN/portfolio` | portfolio | Portfolio |
| `https://YOUR-DOMAIN/contact` | contact | Contact |

Add new QR routes in `ROUTES` in `app.js` and `CAMPAIGNS` in
`api/track.js`. Contact buttons are in `index.html`.

## Local testing

```sh
npm install
cp .env.example .env.local   # fill in real values
npx vercel dev
```

Without env vars the page still loads; tracking and admin return a
clear "not set" error instead of breaking.
