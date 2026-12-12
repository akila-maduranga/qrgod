// Image QR Maker tab in /admin: turns a picture into a QR code.
//
// The QR matrix comes from vendor/qrcode.js at a chosen version (1–14).
// Each dark module is drawn as a dot whose SIZE follows the image's local
// brightness (halftone): image-dark areas get bigger dots, image-light areas
// get smaller dots, so the picture shows through the code and it still
// decodes, because every dark module keeps ink inside its own cell and every
// light cell stays clean.
//
// Improvements over the simple version:
//   - corner finder eyes drawn solid and scannable (optional)
//   - dot size floor + "image strength" so users can trade picture vs. safety
//   - contrast / brightness correction of the source image
//   - gradient ink colors, three dot styles, size, invert, quiet zone
//   - PNG and vector SVG export at 512–4096 px
//
// Fully client-side; nothing is uploaded anywhere.

(function () {
  const canvas = document.getElementById("imageqr-canvas");
  if (!canvas || typeof qrcode === "undefined") return;
  const warningEl = document.getElementById("imageqr-warning");

  const el = (id) => document.getElementById(id);
  const contentEl = el("imageqr-content");
  const fileEl = el("imageqr-file");
  const eccEl = el("imageqr-ecc");
  const versionEl = el("imageqr-version");
  const contrastEl = el("imageqr-contrast");
  const brightnessEl = el("imageqr-brightness");
  const dotStyleEl = el("imageqr-dot-style");
  const dotSizeEl = el("imageqr-dot-size");
  const invertEl = el("imageqr-invert");
  const ink1El = el("imageqr-ink1");
  const ink2El = el("imageqr-ink2");
  const bgEl = el("imageqr-bg");
  const eyeEl = el("imageqr-eye");
  const inkGradientEl = el("imageqr-ink-gradient");
  const keepEyesEl = el("imageqr-keep-eyes");
  const marginEl = el("imageqr-margin");
  const strengthEl = el("imageqr-strength");
  const exportSizeEl = el("imageqr-export-size");

  const BASE = 1000;
  let image = null; // HTMLImageElement of the uploaded picture

  function updateRangeLabels() {
    document.querySelectorAll("[data-value-for]").forEach((label) => {
      const id = label.getAttribute("data-value-for");
      const input = el(id);
      if (input) label.textContent = input.value;
    });
  }

  function readState() {
    return {
      content: contentEl.value.trim(),
      ecc: eccEl.value,
      version: Number(versionEl.value),
      contrast: Number(contrastEl.value),
      brightness: Number(brightnessEl.value),
      dotStyle: dotStyleEl.value,
      dotSize: Number(dotSizeEl.value) / 100,
      invert: invertEl.checked,
      ink1: ink1El.value,
      ink2: ink2El.value,
      bg: bgEl.value,
      eye: eyeEl.value,
      inkGradient: inkGradientEl.checked,
      keepEyes: keepEyesEl.checked,
      margin: Number(marginEl.value),
      strength: Number(strengthEl.value) / 100,
    };
  }

  // ---- QR matrix ----------------------------------------------------------

  function buildMatrix(state) {
    // Force the QR version so the module grid matches the wanted detail
    // level; vendor/qrcode.js typeNumber 0 = auto, 1..40 = fixed.
    const qr = qrcode(Math.min(40, Math.max(1, state.version)), state.ecc);
    qr.addData(state.content || " ");
    qr.make();
    const count = qr.getModuleCount();
    const dark = [];
    for (let r = 0; r < count; r++) {
      dark.push([]);
      for (let c = 0; c < count; c++) dark[r].push(qr.isDark(r, c));
    }
    return { count, dark };
  }

  function inFinder(r, c, count) {
    return (
      (r < 7 && c < 7) ||
      (r < 7 && c >= count - 7) ||
      (r >= count - 7 && c < 7)
    );
  }

  // ---- Image sampling -------------------------------------------------------

  // Grayscale brightness 0..1 of the image at the grid cell (r, c).
  // Sample a cell-sized block (average), which smooths texture better
  // than single pixels and keeps the halftone readable.
  function sampleBrightness(state, matrix, offCtx) {
    const count = matrix.count;
    const cell = state._cell; // canvas units per module
    const grid = [];
    const sw = Math.max(1, Math.floor(offCtx.width / count));
    const sh = Math.max(1, Math.floor(offCtx.height / count));
    for (let r = 0; r < count; r++) {
      grid.push([]);
      for (let c = 0; c < count; c++) {
        // Map the module cell to a block of the source image.
        const sx = Math.floor((c / count) * offCtx.width);
        const sy = Math.floor((r / count) * offCtx.height);
        const data = offCtx.getContext("2d").getImageData(
          Math.min(sx, offCtx.width - sw),
          Math.min(sy, offCtx.height - sh),
          sw,
          sh
        ).data;
        let sum = 0;
        let n = 0;
        for (let i = 0; i < data.length; i += 4) {
          sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
          n++;
        }
        grid[r].push(n ? sum / n / 255 : 0.5);
      }
    }
    return grid;
  }

  function corrected(b, state) {
    // Contrast expansion around mid grey, then brightness shift.
    let v = (b - 0.5) * state.contrast + 0.5 + state.brightness;
    return Math.min(1, Math.max(0, v));
  }

  // ---- Rendering --------------------------------------------------------------

  function drawImage(ctx, state, matrix, exportWidth) {
    const count = matrix.count;
    const total = count + state.margin * 2;
    const cell = BASE / total;
    const scale = exportWidth / BASE;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.clearRect(0, 0, BASE, BASE);
    ctx.fillStyle = state.bg;
    ctx.fillRect(0, 0, BASE, BASE);

    state._cell = cell;

    // Sample the picture through a hidden canvas at grid resolution.
    let grid = null;
    if (image) {
      const off = document.createElement("canvas");
      off.width = Math.min(600, image.width);
      off.height = Math.min(600, image.height);
      off.getContext("2d").drawImage(image, 0, 0, off.width, off.height);
      grid = sampleBrightness(state, matrix, off);
    }

    // Ink gradient across the whole code, matching the QR studio angles.
    let fill = state.ink1;
    if (state.inkGradient) {
      const grad = ctx.createLinearGradient(0, BASE, BASE, 0);
      grad.addColorStop(0, state.ink1);
      grad.addColorStop(1, state.ink2);
      fill = grad;
    }

    const dotMax = cell * state.dotSize;
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        const cx = (state.margin + c) * cell + cell / 2;
        const cy = (state.margin + r) * cell + cell / 2;
        if (state.keepEyes && inFinder(r, c, count)) continue; // drawn later, solid
        if (!matrix.dark[r][c]) continue;
        // Halftone: dark modules carry a dot sized by the picture's
        // brightness here — dark picture = big dot, light picture = small
        // dot, with a floor so every module keeps ink and decodes.
        let size = dotMax;
        if (grid) {
          let b = corrected(grid[r][c], state);
          if (state.invert) b = 1 - b;
          // strength 100% -> full halftone range; lower flattens toward full size.
          const t = 1 - b * state.strength;
          size = dotMax * (0.45 + 0.55 * t);
        }
        ctx.fillStyle = fill;
        if (state.dotStyle === "dots") {
          ctx.beginPath();
          ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (state.dotStyle === "rounded") {
          const rr = size * 0.3;
          ctx.beginPath();
          ctx.moveTo(cx - size / 2 + rr, cy - size / 2);
          ctx.arcTo(cx + size / 2, cy - size / 2, cx + size / 2, cy + size / 2, rr);
          ctx.arcTo(cx + size / 2, cy + size / 2, cx - size / 2, cy + size / 2, rr);
          ctx.arcTo(cx - size / 2, cy + size / 2, cx - size / 2, cy - size / 2, rr);
          ctx.arcTo(cx - size / 2, cy - size / 2, cx + size / 2, cy - size / 2, rr);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
        }
      }
    }

    // Finder eyes: solid rings so corner detection never fails.
    if (state.keepEyes) {
      const eyes = [[0, 0], [0, count - 7], [count - 7, 0]];
      for (const [r, c] of eyes) {
        const x = (state.margin + c) * cell;
        const y = (state.margin + r) * cell;
        const s = cell * 7;
        ctx.fillStyle = state.eye;
        ctx.fillRect(x, y, s, s);
        ctx.fillStyle = state.bg;
        ctx.fillRect(x + cell, y + cell, s - cell * 2, s - cell * 2);
        ctx.fillStyle = state.eye;
        ctx.fillRect(x + cell * 2, y + cell * 2, s - cell * 4, s - cell * 4);
      }
    }
    ctx.restore();
  }

  // ---- SVG export -------------------------------------------------------------

  function buildSvg(state, matrix) {
    const count = matrix.count;
    const total = count + state.margin * 2;
    const cell = BASE / total;
    state._cell = cell;
    let grid = null;
    if (image) {
      const off = document.createElement("canvas");
      off.width = Math.min(600, image.width);
      off.height = Math.min(600, image.height);
      off.getContext("2d").drawImage(image, 0, 0, off.width, off.height);
      grid = sampleBrightness(state, matrix, off);
    }
    const parts = [];
    parts.push(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BASE} ${BASE}" width="${BASE}" height="${BASE}">`
    );
    if (state.inkGradient) {
      parts.push(
        `<defs><linearGradient id="iq" x1="0" y1="1" x2="1" y2="0">` +
        `<stop offset="0" stop-color="${state.ink1}"/><stop offset="1" stop-color="${state.ink2}"/>` +
        `</linearGradient></defs>`
      );
    }
    const fill = state.inkGradient ? "url(#iq)" : state.ink1;
    parts.push(`<rect width="${BASE}" height="${BASE}" fill="${state.bg}"/>`);
    const dotMax = cell * state.dotSize;
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (state.keepEyes && inFinder(r, c, count)) continue;
        if (!matrix.dark[r][c]) continue;
        let size = dotMax;
        if (grid) {
          let b = corrected(grid[r][c], state);
          if (state.invert) b = 1 - b;
          const t = 1 - b * state.strength;
          size = dotMax * (0.45 + 0.55 * t);
        }
        const cx = (state.margin + c) * cell + cell / 2;
        const cy = (state.margin + r) * cell + cell / 2;
        if (state.dotStyle === "dots") {
          parts.push(`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(size / 2).toFixed(1)}" fill="${fill}"/>`);
        } else if (state.dotStyle === "rounded") {
          const rr = (size * 0.3).toFixed(1);
          parts.push(`<rect x="${(cx - size / 2).toFixed(1)}" y="${(cy - size / 2).toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" rx="${rr}" fill="${fill}"/>`);
        } else {
          parts.push(`<rect x="${(cx - size / 2).toFixed(1)}" y="${(cy - size / 2).toFixed(1)}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" fill="${fill}"/>`);
        }
      }
    }
    if (state.keepEyes) {
      for (const [r, c] of [[0, 0], [0, count - 7], [count - 7, 0]]) {
        const x = ((state.margin + c) * cell).toFixed(1);
        const y = ((state.margin + r) * cell).toFixed(1);
        const s = (cell * 7).toFixed(1);
        const inner = (cell * 5).toFixed(1);
        const core = (cell * 3).toFixed(1);
        parts.push(`<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${state.eye}"/>`);
        parts.push(`<rect x="${(Number(x) + cell).toFixed(1)}" y="${(Number(y) + cell).toFixed(1)}" width="${inner}" height="${inner}" fill="${state.bg}"/>`);
        parts.push(`<rect x="${(Number(x) + cell * 2).toFixed(1)}" y="${(Number(y) + cell * 2).toFixed(1)}" width="${core}" height="${core}" fill="${state.eye}"/>`);
      }
    }
    parts.push("</svg>");
    return parts.join("\n");
  }

  // ---- Render + warnings --------------------------------------------------------

  let currentMatrix = null;
  let currentState = null;

  function warnings(state) {
    const list = [];
    if (!image) list.push("No image loaded yet — the code is plain black modules. Add a picture to see the halftone effect.");
    if (state.margin < 2) list.push("Quiet zone under 2 modules — scanners need white space around the code.");
    if (state.dotSize < 0.85 && image)
      list.push("Small dots plus halftone sizing can hurt scanning — keep dot size 90–100% for print.");
    if (state.strength > 0.85 && state.dotStyle === "dots")
      list.push("Very high image strength with round dots shrinks some dots a lot — test-scan carefully.");
    if (!state.content) list.push("Enter the link or text to encode first.");
    if (!state.keepEyes)
      list.push("Solid corner eyes are strongly recommended — without them some scanners fail.");
    return list;
  }

  function render() {
    updateRangeLabels();
    const state = readState();
    currentState = state;
    try {
      currentMatrix = buildMatrix(state);
    } catch (err) {
      currentMatrix = null;
      warningEl.textContent =
        "That content is too long for this QR version and error-correction level. Raise the detail (version) or shorten the text.";
      return;
    }
    canvas.width = BASE;
    canvas.height = BASE;
    drawImage(canvas.getContext("2d"), state, currentMatrix, BASE);
    warningEl.textContent = warnings(state).join(" ");
  }

  // ---- Events --------------------------------------------------------------------

  fileEl.addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        image = img;
        render();
      };
      img.onerror = () => {
        warningEl.textContent = "That image could not be loaded.";
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  });

  el("imageqr-remove-image").addEventListener("click", () => {
    image = null;
    fileEl.value = "";
    render();
  });

  [
    contentEl, eccEl, versionEl, contrastEl, brightnessEl, dotStyleEl,
    dotSizeEl, invertEl, ink1El, ink2El, bgEl, eyeEl, inkGradientEl,
    keepEyesEl, marginEl, strengthEl,
  ].forEach((input) => {
    input.addEventListener("input", render);
    input.addEventListener("change", render);
  });

  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  el("imageqr-download-png").addEventListener("click", () => {
    if (!currentMatrix) return;
    const size = Number(exportSizeEl.value);
    const out = document.createElement("canvas");
    out.width = size;
    out.height = size;
    drawImage(out.getContext("2d"), currentState, currentMatrix, size);
    out.toBlob((blob) => blob && download(blob, "godzilla-image-qr.png"), "image/png");
  });

  el("imageqr-download-svg").addEventListener("click", () => {
    if (!currentMatrix) return;
    const svg = buildSvg(currentState, currentMatrix);
    download(new Blob([svg], { type: "image/svg+xml" }), "godzilla-image-qr.svg");
  });

  updateRangeLabels();
  render();
})();
