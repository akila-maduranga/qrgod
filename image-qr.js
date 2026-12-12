// Image QR Maker tab in /admin: turns a picture into a scannable QR code.
//
// Algorithm (halftone with error diffusion, from the reference
// implementation the user supplied):
//   - the QR matrix is rendered at 3x sub-cell resolution (G = n*3)
//   - the image is sampled into that grid as grayscale
//   - every sub-cell is thresholded to black/white with Floyd–Steinberg
//     error diffusion, so the picture appears as a halftone through the code
//   - the CENTRE sub-cell of every module is FORCED to the module's real
//     value (the "1/3 dot floor" from QR-art research), and timing /
//     alignment blocks stay pure — that keeps the halftoned code scannable
// Presentation layer on top (the "beautiful" part):
//   - the three finder patterns are overdrawn as crisp, rounded, colored
//     rings (exact 7-module geometry, 1:1:3:1:1 ratio preserved) so the
//     code reads as a designed object, not a dithered blob
//   - ink can be solid, a linear gradient at any angle, or a radial
//     gradient; one-click color themes set everything at once
//   - a built-in scan check (vendor jsQR) re-decodes the canvas after
//     every change and reports a verdict chip: "Scans ✓" / "Retry"
//
// Fully client-side; nothing is uploaded anywhere.

(function () {
  const canvas = document.getElementById("imageqr-canvas");
  if (!canvas || typeof qrcode === "undefined") return;
  const statusEl = document.getElementById("imageqr-status");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const el = (id) => document.getElementById(id);
  const contentEl = el("imageqr-content");
  const fileEl = el("imageqr-file");
  const eccEl = el("imageqr-ecc");
  const versionEl = el("imageqr-version");
  const contrastEl = el("imageqr-contrast");
  const brightnessEl = el("imageqr-brightness");
  const dotStyleEl = el("imageqr-dot-style");
  const invertEl = el("imageqr-invert");
  const ink1El = el("imageqr-ink1");
  const ink2El = el("imageqr-ink2");
  const bgEl = el("imageqr-bg");
  const colorModeEl = el("imageqr-color-mode");
  const angleEl = el("imageqr-angle");
  const eyeOuterEl = el("imageqr-eye-outer");
  const eyeInnerEl = el("imageqr-eye-inner");
  const exportSizeEl = el("imageqr-export-size");
  const thumbEl = el("imageqr-thumb");

  let image = null; // HTMLImageElement of the uploaded picture
  let last = null; // { out, G, pure, text, state } of the last generate()
  let raf = 0;

  // One-click color themes (brand-matched set; ink1/ink2 + eyes + bg).
  const THEMES = {
    iris:     { ink1: "#265cbb", ink2: "#e0218a", eyeOuter: "#3b2273", eyeInner: "#e0218a", bg: "#ffffff" },
    ocean:    { ink1: "#0b3b8c", ink2: "#0a8f8a", eyeOuter: "#0b3b8c", eyeInner: "#0a8f8a", bg: "#ffffff" },
    sunset:   { ink1: "#b3261e", ink2: "#6a1b9a", eyeOuter: "#b3261e", eyeInner: "#6a1b9a", bg: "#ffffff" },
    forest:   { ink1: "#0f5132", ink2: "#2e7d32", eyeOuter: "#0f5132", eyeInner: "#2e7d32", bg: "#ffffff" },
    godzilla: { ink1: "#0b0b1e", ink2: "#3b2273", eyeOuter: "#265cbb", eyeInner: "#3b2273", bg: "#ffffff" },
    graphite: { ink1: "#111111", ink2: "#444444", eyeOuter: "#111111", eyeInner: "#333333", bg: "#ffffff" },
  };

  function updateRangeLabels() {
    document.querySelectorAll("[data-value-for]").forEach((label) => {
      const input = el(label.getAttribute("data-value-for"));
      if (input) label.textContent = input.value;
    });
    // angle slider only applies to the linear gradient
    const wrap = el("imageqr-angle-wrap");
    if (wrap) wrap.hidden = colorModeEl.value !== "lin";
  }

  function readState() {
    return {
      content: contentEl.value,
      ecc: eccEl.value,
      version: Number(versionEl.value),
      contrast: Number(contrastEl.value) / 100,
      brightness: Number(brightnessEl.value) * 128,
      dotStyle: dotStyleEl.value,
      invert: invertEl.checked,
      ink1: ink1El.value,
      ink2: ink2El.value,
      bg: bgEl.value,
      colorMode: colorModeEl.value, // solid | lin | rad
      angle: Number(angleEl.value),
      eyeOuter: eyeOuterEl.value,
      eyeInner: eyeInnerEl.value,
    };
  }

  // ---- QR matrix ----------------------------------------------------------

  // Alignment pattern centres for version v (spec table), as in the reference.
  function alignCenters(v) {
    if (v < 2) return [];
    const k = Math.floor(v / 7) + 2;
    const last = 4 * v + 10;
    const step = v === 32 ? 26 : Math.ceil((last - 6) / (k - 1) / 2) * 2;
    const p = [6];
    for (let i = k - 2; i >= 0; i--) p.push(last - step * i);
    const out = [];
    p.forEach((a) => p.forEach((b) => {
      if ((a === 6 && b === 6) || (a === 6 && b === last) || (a === last && b === 6)) return;
      out.push([a, b]);
    }));
    return out;
  }

  function buildMatrix(state) {
    // Auto version first to learn the minimum, then force the user's detail
    // level (higher version = more modules = finer halftone detail).
    let q = qrcode(0, state.ecc);
    q.addData(state.content || " ", "Byte");
    q.make();
    const min = (q.getModuleCount() - 17) / 4;
    if (state.version > min) {
      q = qrcode(state.version, state.ecc);
      q.addData(state.content || " ", "Byte");
      q.make();
    }
    return q;
  }

  // ---- Generate: halftone with error diffusion ------------------------------

  function schedule() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(generate);
  }

  function generate() {
    updateRangeLabels();
    const state = readState();
    if (!state.content.trim()) { setStatus("Enter the link or text to encode first.", 0); return; }
    if (!image) { setStatus("Add a picture — bold shapes on a plain background work best.", 0); return; }

    let q;
    try {
      q = buildMatrix(state);
    } catch (err) {
      last = null;
      setStatus("That text is too long for this error-correction level. Shorten it or lower the level.", 0);
      return;
    }
    const n = q.getModuleCount();
    const v = (n - 17) / 4;
    const G = n * 3; // sub-cell grid: 3x3 sub-cells per module

    // Modules that must stay pure so scanners can lock on: finders,
    // timing strip, alignment patterns, and (v>=7) version info blocks.
    const pure = Array.from({ length: n }, () => new Uint8Array(n));
    const mark = (r0, r1, c0, c1) => {
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++)
          if (r >= 0 && c >= 0 && r < n && c < n) pure[r][c] = 1;
    };
    mark(0, 8, 0, 8); mark(0, 8, n - 9, n - 1); mark(n - 9, n - 1, 0, 8);
    for (let i = 0; i < n; i++) { pure[6][i] = 1; pure[i][6] = 1; }
    alignCenters(v, n).forEach(([a, b]) => mark(a - 2, a + 2, b - 2, b + 2));
    if (v >= 7) { mark(0, 5, n - 11, n - 9); mark(n - 11, n - 9, 0, 5); }

    // Sample the image into a G×G grayscale grid (letterboxed on white,
    // high-quality smoothing, exactly like the reference).
    const s = document.createElement("canvas");
    s.width = s.height = G;
    const sg = s.getContext("2d", { willReadFrequently: true });
    sg.fillStyle = "#fff";
    sg.fillRect(0, 0, G, G);
    sg.imageSmoothingQuality = "high";
    const iw = image.naturalWidth || image.width;
    const ih = image.naturalHeight || image.height;
    const sc = Math.min(G / iw, G / ih);
    sg.drawImage(image, (G - iw * sc) / 2, (G - ih * sc) / 2, iw * sc, ih * sc);
    const px = sg.getImageData(0, 0, G, G).data;
    const gr = new Float32Array(G * G);
    for (let i = 0; i < G * G; i++) {
      let l = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
      if (state.invert) l = 255 - l;
      gr[i] = Math.max(0, Math.min(255, (l - 128) * state.contrast + 128 + state.brightness));
    }

    // Halftone with Floyd–Steinberg error diffusion. The centre sub-cell
    // of every module is forced to the module's real value; pure areas
    // (finders/timing/alignment) are fully forced.
    const out = new Uint8Array(G * G);
    for (let y = 0; y < G; y++) {
      for (let x = 0; x < G; x++) {
        const i = y * G + x;
        const mx = (x / 3) | 0;
        const my = (y / 3) | 0;
        const dark = q.isDark(my, mx);
        const forced = pure[my][mx] || (x % 3 === 1 && y % 3 === 1);
        const old = gr[i];
        const nv = forced ? (dark ? 0 : 255) : old < 128 ? 0 : 255;
        out[i] = nv === 0 ? 1 : 0;
        const e = pure[my][mx] ? 0 : Math.max(-128, Math.min(128, old - nv));
        if (x + 1 < G) gr[i + 1] += e * 7 / 16;
        if (y + 1 < G) {
          if (x > 0) gr[i + G - 1] += e * 3 / 16;
          gr[i + G] += e * 5 / 16;
          if (x + 1 < G) gr[i + G + 1] += e / 16;
        }
      }
    }
    last = { out, G, n, text: state.content, state };
    draw();
    verify(state);
  }

  // ---- Ink: solid / linear gradient / radial gradient -----------------------

  function inkStops(state) {
    return state.colorMode === "solid" ? [state.ink1] : [state.ink1, state.ink2];
  }

  // Gradient geometry over the full code square (size = T*k canvas units),
  // matching the reference's angle math.
  function inkGeom(state, st, sz) {
    const a = (state.angle * Math.PI) / 180;
    const c = st + sz / 2;
    const L = (sz / 2) * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)));
    return { x1: c - Math.cos(a) * L, y1: c - Math.sin(a) * L, x2: c + Math.cos(a) * L, y2: c + Math.sin(a) * L, c, r: sz * 0.71 };
  }

  function makeInk(state, c2d, st, sz) {
    const stops = inkStops(state);
    if (stops.length === 1) return stops[0];
    const g = inkGeom(state, st, sz);
    const gr = state.colorMode === "rad"
      ? c2d.createRadialGradient(g.c, g.c, 0, g.c, g.c, g.r)
      : c2d.createLinearGradient(g.x1, g.y1, g.x2, g.y2);
    stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
    return gr;
  }

  // ---- Finder eyes: crisp styled rings over the pure corners ------------------
  // Exact 7-module geometry (dark ring / light gap / dark core = 1:1:3:1:1),
  // drawn with rounded corners so the code reads as designed, not dithered.
  // sub() converts module coordinates to canvas units; Q = quiet zone in
  // sub-cells, k = pixels per sub-cell.
  function roundRectPath(c2d, x, y, w, h, r) {
    c2d.beginPath();
    if (c2d.roundRect) c2d.roundRect(x, y, w, h, r);
    else {
      c2d.moveTo(x + r, y);
      c2d.arcTo(x + w, y, x + w, y + h, r);
      c2d.arcTo(x + w, y + h, x, y + h, r);
      c2d.arcTo(x, y + h, x, y, r);
      c2d.arcTo(x, y, x + w, y, r);
      c2d.closePath();
    }
  }

  function drawEyes(c2d, state, n, Q, k) {
    const cell = 3 * k; // one module in canvas units
    const corners = [[0, 0], [n - 7, 0], [0, n - 7]];
    for (const [mr, mc] of corners) {
      const x = (Q + mc * 3) * k;
      const y = (Q + mr * 3) * k;
      const S = 7 * cell;
      const rr = cell * 0.9; // rounded but unmistakably a finder
      // ring
      c2d.fillStyle = state.eyeOuter;
      roundRectPath(c2d, x, y, S, S, rr);
      c2d.fill();
      // gap
      c2d.fillStyle = state.bg;
      roundRectPath(c2d, x + cell, y + cell, S - 2 * cell, S - 2 * cell, rr * 0.6);
      c2d.fill();
      // core
      c2d.fillStyle = state.eyeInner;
      roundRectPath(c2d, x + 2 * cell, y + 2 * cell, S - 4 * cell, S - 4 * cell, rr * 0.7);
      c2d.fill();
    }
  }

  // ---- Draw ------------------------------------------------------------------

  function draw() {
    if (!last) return;
    const { out, G, n, state } = last;
    const Q = 12; // quiet-zone sub-cells
    const T = G + Q * 2;
    const k = Math.max(2, Math.floor(1200 / T));
    canvas.width = canvas.height = T * k;
    ctx.fillStyle = state.bg;
    ctx.fillRect(0, 0, T * k, T * k);
    ctx.fillStyle = makeInk(state, ctx, Q * k, G * k);
    const round = state.dotStyle === "dots";
    for (let y = 0; y < G; y++) {
      for (let x = 0; x < G; x++) {
        if (!out[y * G + x]) continue;
        const X = (x + Q) * k;
        const Y = (y + Q) * k;
        if (round && !last.pure[(y / 3) | 0][(x / 3) | 0]) {
          ctx.beginPath();
          ctx.arc(X + k / 2, Y + k / 2, k * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(X, Y, k, k);
        }
      }
    }
    drawEyes(ctx, state, n, Q, k);
  }

  // ---- Scan check: re-decode the drawn canvas with jsQR ----------------------

  function verify(state) {
    try {
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height);
      if (typeof jsQR !== "function") {
        setStatus("Generated. Scan-check library not loaded — test with your phone.", 0);
        return;
      }
      const r = jsQR(d.data, canvas.width, canvas.height);
      if (r && r.data === state.content)
        setStatus("Scans ✓ decodes to your link — still test on a real phone", 1);
      else if (r)
        setStatus("Decodes to different text — regenerate", -1);
      else
        setStatus("Retry: raise error correction, change Detail, or adjust contrast/brightness", -1);
    } catch (e) {
      setStatus("Generated. Test it with your phone.", 0);
    }
  }

  function setStatus(msg, code) {
    statusEl.textContent = msg;
    statusEl.classList.remove("ok", "bad");
    if (code === 1) statusEl.classList.add("ok");
    if (code === -1) statusEl.classList.add("bad");
  }

  // ---- Image ingest ------------------------------------------------------------

  function loadFile(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setStatus(`Not an image (got ${file.type || "unknown"}) — use PNG, JPG, WebP or SVG.`, -1);
      return;
    }
    const u = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      image = im;
      if (thumbEl) { thumbEl.src = u; thumbEl.hidden = false; }
      schedule();
    };
    im.onerror = () => setStatus("That image could not be decoded — is it a valid file?", -1);
    im.src = u;
  }

  fileEl.addEventListener("change", (event) => {
    loadFile(event.target.files && event.target.files[0]);
    event.target.value = "";
  });

  // Drop-zone card: click / Enter opens the file picker; hover state.
  const dropEl = el("imageqr-drop");
  if (dropEl) {
    dropEl.addEventListener("click", () => fileEl.click());
    dropEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileEl.click(); }
    });
    ["dragenter", "dragover"].forEach((t) =>
      dropEl.addEventListener(t, (e) => { e.preventDefault(); dropEl.classList.add("over"); }));
    ["dragleave", "drop"].forEach((t) =>
      dropEl.addEventListener(t, (e) => { e.preventDefault(); dropEl.classList.remove("over"); }));
    dropEl.addEventListener("drop", (e) => {
      loadFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
    });
  }
  canvas.addEventListener("dragover", (event) => { event.preventDefault(); canvas.classList.add("drop-target"); });
  canvas.addEventListener("dragleave", () => canvas.classList.remove("drop-target"));
  canvas.addEventListener("drop", (event) => {
    event.preventDefault();
    canvas.classList.remove("drop-target");
    loadFile(event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]);
  });
  document.addEventListener("paste", (event) => {
    const items = event.clipboardData && event.clipboardData.items;
    if (!items) return;
    for (const it of items) {
      if (it.kind === "file" && (it.type || "").startsWith("image/")) {
        const file = it.getAsFile();
        if (file) { event.preventDefault(); loadFile(file); return; }
      }
    }
  });

  el("imageqr-remove-image").addEventListener("click", () => {
    image = null;
    if (thumbEl) thumbEl.removeAttribute("src");
    fileEl.value = "";
    last = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setStatus("Image removed. Add a picture to generate the halftone code.", 0);
  });

  // ---- Color themes ------------------------------------------------------------

  function applyTheme(name) {
    const t = THEMES[name];
    if (!t) return;
    ink1El.value = t.ink1;
    ink2El.value = t.ink2;
    eyeOuterEl.value = t.eyeOuter;
    eyeInnerEl.value = t.eyeInner;
    bgEl.value = t.bg;
    if (colorModeEl.value === "solid" && name !== "graphite") colorModeEl.value = "lin";
    schedule();
  }
  document.querySelectorAll("#imageqr-themes [data-theme]").forEach((btn) => {
    btn.addEventListener("click", () => applyTheme(btn.getAttribute("data-theme")));
  });

  // ---- Inputs --------------------------------------------------------------------

  [
    contentEl, eccEl, versionEl, contrastEl, brightnessEl, dotStyleEl,
    invertEl, ink1El, ink2El, bgEl, colorModeEl, angleEl, eyeOuterEl, eyeInnerEl,
  ].forEach((input) => {
    input.addEventListener("input", schedule);
    input.addEventListener("change", schedule);
  });

  // ---- Export --------------------------------------------------------------------

  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  el("imageqr-download-png").addEventListener("click", () => {
    if (!last) return;
    const size = Number(exportSizeEl.value);
    const { out, G, n, state } = last;
    const Q = 12;
    const T = G + Q * 2;
    const k = Math.max(1, Math.round(size / T));
    const o = document.createElement("canvas");
    o.width = o.height = T * k;
    const c2 = o.getContext("2d");
    c2.fillStyle = state.bg;
    c2.fillRect(0, 0, T * k, T * k);
    c2.fillStyle = makeInk(state, c2, Q * k, G * k);
    const round = state.dotStyle === "dots";
    for (let y = 0; y < G; y++) {
      for (let x = 0; x < G; x++) {
        if (!out[y * G + x]) continue;
        const X = (x + Q) * k;
        const Y = (y + Q) * k;
        if (round && !last.pure[(y / 3) | 0][(x / 3) | 0]) {
          c2.beginPath();
          c2.arc(X + k / 2, Y + k / 2, k * 0.5, 0, Math.PI * 2);
          c2.fill();
        } else c2.fillRect(X, Y, k, k);
      }
    }
    drawEyes(c2, state, n, Q, k);
    o.toBlob((blob) => blob && download(blob, "godzilla-image-qr.png"), "image/png");
  });

  el("imageqr-download-svg").addEventListener("click", () => {
    if (!last) return;
    const { out, G, n, state } = last;
    const Q = 12;
    const T = G + Q * 2;
    const round = state.dotStyle === "dots";
    const stops = inkStops(state);
    // gradient defs in viewBox units (st = Q, size = G)
    let defs = "";
    let fill = stops[0];
    if (stops.length > 1) {
      const g = inkGeom(state, Q, G);
      const stopsXml = stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join("");
      defs = state.colorMode === "rad"
        ? `<defs><radialGradient id="ink" gradientUnits="userSpaceOnUse" cx="${g.c}" cy="${g.c}" r="${g.r}">${stopsXml}</radialGradient></defs>`
        : `<defs><linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}">${stopsXml}</linearGradient></defs>`;
      fill = "url(#ink)";
    }
    // halftone body: merge horizontal runs into one compact path
    let sq = "";
    let ci = "";
    for (let y = 0; y < G; y++) {
      let x = 0;
      while (x < G) {
        if (!out[y * G + x]) { x++; continue; }
        if (round && !last.pure[(y / 3) | 0][(x / 3) | 0]) {
          ci += `<circle cx="${x + Q + 0.5}" cy="${y + Q + 0.5}" r="0.5"/>`;
          x++;
          continue;
        }
        let x2 = x + 1;
        while (x2 < G && out[y * G + x2] && !(round && !last.pure[(y / 3) | 0][(x2 / 3) | 0])) x2++;
        sq += `M${x + Q} ${y + Q}h${x2 - x}v1h-${x2 - x}z`;
        x = x2;
      }
    }
    // styled finder eyes, same geometry as the canvas
    const cell = 3;
    const S = 7 * cell;
    let eyes = "";
    for (const [mr, mc] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      const x = Q + mc * 3;
      const y = Q + mr * 3;
      const rr = cell * 0.9;
      eyes +=
        `<rect x="${x}" y="${y}" width="${S}" height="${S}" rx="${rr}" fill="${state.eyeOuter}"/>` +
        `<rect x="${x + cell}" y="${y + cell}" width="${S - 2 * cell}" height="${S - 2 * cell}" rx="${rr * 0.6}" fill="${state.bg}"/>` +
        `<rect x="${x + 2 * cell}" y="${y + 2 * cell}" width="${S - 4 * cell}" height="${S - 4 * cell}" rx="${rr * 0.7}" fill="${state.eyeInner}"/>`;
    }
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${T} ${T}" width="1024" height="1024">` +
      `${defs}<rect width="${T}" height="${T}" fill="${state.bg}"/>` +
      `<g fill="${fill}"><path d="${sq}" shape-rendering="crispEdges"/>${ci}</g>` +
      eyes + `</svg>`;
    download(new Blob([svg], { type: "image/svg+xml" }), "godzilla-image-qr.svg");
  });

  updateRangeLabels();
  generate();
})();
