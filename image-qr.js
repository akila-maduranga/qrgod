// Image QR Maker tab in /admin: turns a picture into a scannable QR code.
//
// Algorithm (halftone with error diffusion, matching the reference
// implementation the user supplied):
//   - the QR matrix is rendered at 3x sub-cell resolution (G = n*3)
//   - the image is sampled into that grid as grayscale
//   - every sub-cell is thresholded to black/white with Floyd–Steinberg
//     error diffusion, so the picture appears as a halftone through the code
//   - the CENTRE sub-cell of every module is FORCED to the module's real
//     value, and finder patterns / timing / alignment blocks stay pure —
//     that is what keeps the halftoned code scannable
//   - a built-in scan check (vendor jsQR) re-decodes the canvas and reports
//     whether the code actually scans to the entered link
//
// Fully client-side; nothing is uploaded anywhere.

(function () {
  const canvas = document.getElementById("imageqr-canvas");
  if (!canvas || typeof qrcode === "undefined") return;
  const warningEl = document.getElementById("imageqr-warning");
  const statusEl = document.getElementById("imageqr-status") || warningEl;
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
  const gradientEl = el("imageqr-ink-gradient");
  const exportSizeEl = el("imageqr-export-size");

  let image = null; // HTMLImageElement of the uploaded picture
  let last = null; // { out, G, pure, text } of the last generate()
  let raf = 0;

  function updateRangeLabels() {
    document.querySelectorAll("[data-value-for]").forEach((label) => {
      const id = label.getAttribute("data-value-for");
      const input = el(id);
      if (input) label.textContent = input.value;
    });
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
      gradient: gradientEl.checked,
    };
  }

  // ---- QR matrix ----------------------------------------------------------

  // Alignment pattern centres for version v (spec table), same as the
  // reference implementation.
  function alignCenters(v, n) {
    if (v < 2) return [];
    const k = Math.floor(v / 7) + 2;
    const last = 4 * v + 10;
    const step = v === 32 ? 26 : Math.ceil((last - 6) / (k - 1) / 2) * 2;
    const p = [6];
    for (let i = k - 2; i >= 0; i--) p.push(last - step * i);
    const out = [];
    p.forEach((a) => p.forEach((b) => {
      // skip the three finder corners
      if ((a === 6 && b === 6) || (a === 6 && b === last) || (a === last && b === 6)) return;
      out.push([a, b]);
    }));
    return out;
  }

  function buildMatrix(state) {
    // Auto version first to learn the minimum, then force the user's detail
    // level (higher version = more modules = finer halftone detail).
    let q;
    try {
      q = qrcode(0, state.ecc);
      q.addData(state.content || " ", "Byte");
      q.make();
      const min = (q.getModuleCount() - 17) / 4;
      if (state.version > min) {
        q = qrcode(state.version, state.ecc);
        q.addData(state.content || " ", "Byte");
        q.make();
      }
    } catch (err) {
      throw err;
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
    if (!image) { setStatus("Choose an image — bold shapes on a plain background work best.", 0); return; }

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
    last = { out, G, pure, text: state.content, state };
    draw();
    verify(state);
  }

  // ---- Ink (solid / linear gradient) ---------------------------------------

  function inkStops(state) {
    return state.gradient ? [state.ink1, state.ink2] : [state.ink1];
  }

  function inkCanvas(state, sz) {
    const stops = inkStops(state);
    if (stops.length === 1) return stops[0];
    const gr = ctx.createLinearGradient(0, sz, sz, 0); // diagonal like QR studio
    stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
    return gr;
  }

  // ---- Draw ------------------------------------------------------------------

  function draw() {
    if (!last) return;
    const { out, G, pure, state } = last;
    const Q = 12; // quiet-zone sub-cells
    const T = G + Q * 2;
    const k = Math.max(2, Math.floor(1200 / T));
    canvas.width = canvas.height = T * k;
    ctx.fillStyle = state.bg;
    ctx.fillRect(0, 0, T * k, T * k);
    ctx.fillStyle = inkCanvas(state, T * k);
    const round = state.dotStyle === "dots";
    for (let y = 0; y < G; y++) {
      for (let x = 0; x < G; x++) {
        if (!out[y * G + x]) continue;
        const X = (x + Q) * k;
        const Y = (y + Q) * k;
        if (round && !pure[(y / 3) | 0][(x / 3) | 0]) {
          ctx.beginPath();
          ctx.arc(X + k / 2, Y + k / 2, k * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(X, Y, k, k);
        }
      }
    }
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
        setStatus("Scan check passed: this code decodes to your link. Still test on a real phone.", 1);
      else if (r)
        setStatus("The code decodes, but to different text — regenerate.", -1);
      else
        setStatus("Scan check failed: raise error correction, change Detail, or adjust contrast/brightness.", -1);
    } catch (e) {
      setStatus("Generated. Test it with your phone.", 0);
    }
  }

  function setStatus(msg, code) {
    const s = statusEl;
    s.textContent = msg;
    s.classList.remove("ok", "bad");
    if (code === 1) s.classList.add("ok");
    if (code === -1) s.classList.add("bad");
  }

  // ---- Image ingest ------------------------------------------------------------

  function loadFile(file) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setStatus(`That file is not an image (got ${file.type || "unknown"}) — use PNG, JPG, WebP or SVG.`, -1);
      return;
    }
    const u = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => { image = im; schedule(); };
    im.onerror = () => setStatus("That image could not be decoded — is it a valid file?", -1);
    im.src = u;
  }

  fileEl.addEventListener("change", (event) => {
    loadFile(event.target.files && event.target.files[0]);
    event.target.value = "";
  });

  // Drag a file onto the preview canvas + paste from clipboard.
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
    fileEl.value = "";
    last = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setStatus("Image removed. Choose a picture to generate the halftone code.", 0);
  });

  [
    contentEl, eccEl, versionEl, contrastEl, brightnessEl, dotStyleEl,
    invertEl, ink1El, ink2El, bgEl, gradientEl,
  ].forEach((input) => {
    input.addEventListener("input", () => { updateRangeLabels(); schedule(); });
    input.addEventListener("change", () => { updateRangeLabels(); schedule(); });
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
    // Re-render at the export size: same sub-cell grid, sharper modules.
    const { out, G, pure, state } = last;
    const Q = 12;
    const T = G + Q * 2;
    const k = Math.max(1, Math.round(size / T));
    const out2 = document.createElement("canvas");
    out2.width = out2.height = T * k;
    const c2 = out2.getContext("2d");
    c2.fillStyle = state.bg;
    c2.fillRect(0, 0, T * k, T * k);
    const stops = inkStops(state);
    if (stops.length > 1) {
      const gr = c2.createLinearGradient(0, T * k, T * k, 0);
      stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
      c2.fillStyle = gr;
    } else c2.fillStyle = stops[0];
    const round = state.dotStyle === "dots";
    for (let y = 0; y < G; y++) {
      for (let x = 0; x < G; x++) {
        if (!out[y * G + x]) continue;
        const X = (x + Q) * k;
        const Y = (y + Q) * k;
        if (round && !pure[(y / 3) | 0][(x / 3) | 0]) {
          c2.beginPath();
          c2.arc(X + k / 2, Y + k / 2, k * 0.5, 0, Math.PI * 2);
          c2.fill();
        } else c2.fillRect(X, Y, k, k);
      }
    }
    out2.toBlob((blob) => blob && download(blob, "godzilla-image-qr.png"), "image/png");
  });

  el("imageqr-download-svg").addEventListener("click", () => {
    if (!last) return;
    const { out, G, pure, state } = last;
    const Q = 12;
    const T = G + Q * 2;
    const round = state.dotStyle === "dots";
    const stops = inkStops(state);
    let defs = "";
    let fill = stops[0];
    if (stops.length > 1) {
      defs = `<defs><linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="${T}" x2="${T}" y2="0">` +
        stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join("") +
        `</linearGradient></defs>`;
      fill = "url(#ink)";
    }
    // Merge horizontal runs of sub-cells into one path segment per row:
    // compact SVG that prints identically to the canvas.
    let sq = "";
    let ci = "";
    for (let y = 0; y < G; y++) {
      let x = 0;
      while (x < G) {
        if (!out[y * G + x]) { x++; continue; }
        if (round && !pure[(y / 3) | 0][(x / 3) | 0]) {
          ci += `<circle cx="${x + Q + 0.5}" cy="${y + Q + 0.5}" r="0.5"/>`;
          x++;
          continue;
        }
        let x2 = x + 1;
        while (x2 < G && out[y * G + x2] && !(round && !pure[(y / 3) | 0][(x2 / 3) | 0])) x2++;
        sq += `M${x + Q} ${y + Q}h${x2 - x}v1h-${x2 - x}z`;
        x = x2;
      }
    }
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${T} ${T}" width="1024" height="1024">` +
      `${defs}<rect width="${T}" height="${T}" fill="${state.bg}"/>` +
      `<g fill="${fill}"><path d="${sq}" shape-rendering="crispEdges"/>${ci}</g></svg>`;
    download(new Blob([svg], { type: "image/svg+xml" }), "godzilla-image-qr.svg");
  });

  updateRangeLabels();
  generate();
})();
