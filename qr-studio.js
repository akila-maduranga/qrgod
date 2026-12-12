// QR generator studio inside /admin.
// Fully client-side: QR matrix from vendor/qrcode.js (MIT, Kazuhiko Arase),
// rendered to canvas for PNG export and generated as vector for SVG export.
// Design auto-saves to this browser's localStorage.

(function () {
  const canvas = document.getElementById("qr-canvas");
  if (!canvas || typeof qrcode === "undefined") return;
  const warningEl = document.getElementById("qr-warning");
  const inputs = {};
  document.querySelectorAll("[data-qr]").forEach((el) => {
    inputs[el.getAttribute("data-qr")] = el;
  });

  const BASE = 1000; // design units; export scales from this

  const DEFAULTS = {
    preset: "card",
    content: "",
    ecc: "M",
    margin: 2,
    fg: "#000000",
    bg: "#ffffff",
    eyeOuter: "#000000",
    eyeInner: "#000000",
    gradient: false,
    fg2: "#8b7bff",
    gradientAngle: 45,
    transparentBg: false,
    moduleStyle: "square",
    eyeStyle: "square",
    moduleScale: 100,
    moduleRotation: 0,
    logoSize: 22,
    logoPadding: 12,
    logoBg: "#ffffff",
    logoShape: "rounded",
    logoClear: true,
    logoPosX: 0,
    logoPosY: 0,
    logoFit: "contain",
    logoRotation: 0,
    logoSnap: true,
    topText: "GODZILLA CINEGRAPH",
    bottomText: "SCAN ME",
    subText: "We Can Complete Your Idea",
    // Keep this identical to the matching <option> in admin.html — applyState
    // writes it back into the select, and an unmatched value blanks the select.
    // The Sinhala fallback is injected in readState() instead.
    font: "'Space Grotesk', sans-serif",
    textColor: "#000000",
    topSize: 44,
    bottomSize: 64,
    subSize: 30,
    letterSpacing: 2,
    boldText: true,
    textCase: "none",
    textEffect: "none",
    topAlign: "center",
    bottomAlign: "center",
    topPos: "top",
    bottomPos: "bottom",
    frame: "card",
    frameBg: "#ffffff",
    accent: "#8b7bff",
    framePadding: 48,
    frameRadius: 48,
  };

  const PRESETS = {
    classic: {
      fg: "#000000", bg: "#ffffff", eyeOuter: "#000000", eyeInner: "#000000",
      gradient: false, transparentBg: false, moduleStyle: "square",
      eyeStyle: "square", moduleScale: 100, frame: "card",
      frameBg: "#ffffff", accent: "#000000", textColor: "#000000",
      logoBg: "#ffffff",
      topText: "GODZILLA CINEGRAPH", bottomText: "SCAN ME",
      subText: "We Can Complete Your Idea",
    },
    "godzilla-dark": {
      fg: "#0b0b1e", bg: "#ffffff", eyeOuter: "#265cbb", eyeInner: "#3b2273",
      gradient: false, transparentBg: false, moduleStyle: "rounded",
      eyeStyle: "rounded", moduleScale: 96, frame: "card",
      frameBg: "#050510", accent: "#70a0e3", textColor: "#f5f5f7",
      logoBg: "#ffffff",
      topText: "GODZILLA CINEGRAPH", bottomText: "SCAN ME",
      subText: "We Can Complete Your Idea",
    },
    "godzilla-iris": {
      // Dark gradient modules on white: keeps the iris look while staying
      // reliably scannable (light-on-dark inverted codes often fail).
      fg: "#265cbb", fg2: "#e0218a", bg: "#ffffff",
      eyeOuter: "#3b2273", eyeInner: "#e0218a",
      gradient: true, gradientAngle: 45, transparentBg: false,
      moduleStyle: "dots", eyeStyle: "circle", moduleScale: 96,
      frame: "card", frameBg: "#000000", accent: "#8b7bff",
      textColor: "#f5f5f7", logoBg: "#ffffff",
      topText: "GODZILLA CINEGRAPH", bottomText: "SCAN ME",
      subText: "We Can Complete Your Idea",
    },
    "minimal-light": {
      fg: "#111111", bg: "#ffffff", eyeOuter: "#111111", eyeInner: "#111111",
      gradient: false, transparentBg: false, moduleStyle: "dots",
      eyeStyle: "circle", moduleScale: 90, frame: "none",
      frameBg: "#ffffff", accent: "#111111", textColor: "#111111",
      topText: "", bottomText: "SCAN ME", subText: "",
      logoBg: "#ffffff",
    },
    "neon-night": {
      fg: "#5ee7ff", fg2: "#ff6ac1", bg: "#050510",
      eyeOuter: "#5ee7ff", eyeInner: "#ff6ac1",
      gradient: true, gradientAngle: 135, transparentBg: false,
      moduleStyle: "rounded", eyeStyle: "squircle", moduleScale: 92,
      frame: "rounded", frameBg: "#050510", accent: "#5ee7ff",
      textColor: "#f5f5f7", logoBg: "#050510",
      topText: "GODZILLA CINEGRAPH", bottomText: "SCAN ME",
      subText: "We Can Complete Your Idea",
    },
    "sunset-fade": {
      fg: "#ff9a3c", fg2: "#e0218a", bg: "#fffdf6",
      eyeOuter: "#e0218a", eyeInner: "#ff9a3c",
      gradient: true, gradientAngle: 90, transparentBg: false,
      moduleStyle: "dots", eyeStyle: "circle", moduleScale: 94,
      frame: "card", frameBg: "#fffdf6", accent: "#ff9a3c",
      textColor: "#7a2d6c", logoBg: "#fffdf6",
      topText: "GODZILLA CINEGRAPH", bottomText: "SCAN ME",
      subText: "We Can Complete Your Idea",
    },
    "gold-lux": {
      fg: "#b8860b", fg2: "#7a5c00", bg: "#ffffff",
      eyeOuter: "#b8860b", eyeInner: "#7a5c00",
      gradient: true, gradientAngle: 45, transparentBg: false,
      moduleStyle: "diamond", eyeStyle: "squircle", moduleScale: 94,
      frame: "ticket", frameBg: "#ffffff", accent: "#b8860b",
      textColor: "#7a5c00", logoBg: "#ffffff",
      topText: "GODZILLA CINEGRAPH", bottomText: "SCAN ME",
      subText: "We Can Complete Your Idea",
    },
    // ---- Poster layouts: full print-ready designs, one click each ----
    "poster-event": {
      // Elegant event poster: Playfair headline, big QR, date strip.
      fg: "#1a1a2e", bg: "#ffffff", eyeOuter: "#1a1a2e", eyeInner: "#b8860b",
      gradient: false, transparentBg: false, moduleStyle: "square",
      eyeStyle: "square", moduleScale: 100,
      frame: "border", frameBg: "#fffdf6", accent: "#b8860b",
      textColor: "#1a1a2e", logoBg: "#fffdf6",
      font: "'Playfair Display', Georgia, serif",
      textCase: "upper", textEffect: "none", boldText: true, letterSpacing: 4,
      topText: "GODZILLA FILM FESTIVAL", topSize: 80,
      bottomText: "SCAN FOR TICKETS", bottomSize: 90,
      subText: "21–23 MARCH 2026 · COLOMBO", subSize: 40,
      framePadding: 64, frameRadius: 0,
    },
    "poster-promo": {
      // Bold retail promo: Anton headline, inverted dark card, shadowed text.
      fg: "#ff5a3c", fg2: "#3b2273", bg: "#ffffff",
      eyeOuter: "#111111", eyeInner: "#ff5a3c",
      gradient: true, gradientAngle: 135, transparentBg: false,
      moduleStyle: "rounded", eyeStyle: "rounded", moduleScale: 96,
      frame: "card", frameBg: "#111117", accent: "#ff5a3c",
      textColor: "#ffffff", logoBg: "#ffffff",
      font: "Anton, 'Space Grotesk', sans-serif",
      textCase: "upper", textEffect: "shadow", boldText: true, letterSpacing: 2,
      topText: "MEGA OPENING WEEK", topSize: 100,
      bottomText: "SCAN FOR 20% OFF", bottomSize: 110,
      subText: "godzillacinegraph.com", subSize: 36,
      framePadding: 56, frameRadius: 24,
    },
    "poster-bold": {
      // Bebas poster: huge type, dark card, gold accents.
      fg: "#f5d017", fg2: "#f5d017", bg: "#111117", eyeOuter: "#f5d017",
      eyeInner: "#ffffff", gradient: false, transparentBg: false,
      moduleStyle: "dots", eyeStyle: "squircle", moduleScale: 96,
      frame: "rounded", frameBg: "#0b0b16", accent: "#f5d017",
      textColor: "#f5d017", logoBg: "#111117",
      font: "'Bebas Neue', 'Space Grotesk', sans-serif",
      textCase: "upper", textEffect: "none", boldText: true, letterSpacing: 6,
      topText: "SCAN TO ENTER", topSize: 100,
      bottomText: "GODZILLA CINEGRAPH", bottomSize: 110,
      subText: "in cinemas december 2026", subSize: 42,
      framePadding: 64, frameRadius: 32,
    },
  };

  let logoDataUrl = null;
  let logoImage = null;

  // Any selected font + this fallback lets Sinhala glyphs render in the
  // preview, PNG and SVG even when a Latin-only font is chosen.
  const SINHALA_FALLBACK = "'Noto Sans Sinhala'";

  function readState() {
    const state = { ...DEFAULTS };
    for (const [key, el] of Object.entries(inputs)) {
      if (el.type === "checkbox") state[key] = el.checked;
      else if (el.type === "range") state[key] = Number(el.value);
      else state[key] = el.value;
    }
    // Inject the Sinhala fallback into the font stack right after the
    // first family (before the generic fallback), unless the stack already
    // carries a Sinhala-capable family (Noto Sans/Serif Sinhala, Abhaya,
    // Gemunu, Yaldevi, Maname, Stick No Bills all cover the script).
    const SINHALA_FONT = /sinhala|abhaya|gemunu|yaldevi|maname|stick no bills/i;
    if (typeof state.font === "string" && !SINHALA_FONT.test(state.font)) {
      state.font = state.font.replace(
        /,\s*(?=[^,]*$)/,
        `, ${SINHALA_FALLBACK}, `
      );
    }
    return state;
  }

  function applyState(state) {
    for (const [key, el] of Object.entries(inputs)) {
      if (!(key in state)) continue;
      if (el.type === "checkbox") el.checked = !!state[key];
      else el.value = state[key];
    }
    updateRangeLabels();
  }

  function updateRangeLabels() {
    document.querySelectorAll("[data-value-for]").forEach((el) => {
      const input = inputs[el.getAttribute("data-value-for")];
      if (input) el.textContent = input.value;
    });
  }

  function presetUrl(preset) {
    const origin = location.origin.startsWith("http")
      ? location.origin
      : "https://qr.godzillacinegraph.com";
    return preset === "general" ? origin + "/" : `${origin}/${preset}`;
  }

  function save(state) {
    try {
      localStorage.setItem("gz_qr_design", JSON.stringify(state));
      if (logoDataUrl) localStorage.setItem("gz_qr_logo", logoDataUrl);
      else localStorage.removeItem("gz_qr_logo");
    } catch (_) {}
  }

  function load() {
    let state = { ...DEFAULTS };
    try {
      const saved = JSON.parse(localStorage.getItem("gz_qr_design") || "null");
      if (saved) state = { ...state, ...saved };
      logoDataUrl = localStorage.getItem("gz_qr_logo") || null;
    } catch (_) {}
    if (!state.content) state.content = presetUrl(state.preset || "card");
    applyState(state);
    if (logoDataUrl) setLogo(logoDataUrl, false);
  }

  function setLogo(dataUrl, rerender = true) {
    logoDataUrl = dataUrl;
    logoImage = null;
    if (!dataUrl) {
      if (rerender) render();
      return;
    }
    const img = new Image();
    img.onload = () => {
      logoImage = img;
      render();
    };
    img.onerror = () => {
      logoDataUrl = null;
      logoImage = null;
      warningEl.textContent = "That logo image could not be loaded.";
    };
    img.src = dataUrl;
  }

  // ---- QR matrix ----------------------------------------------------------

  function buildMatrix(state) {
    const qr = qrcode(0, state.ecc);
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

  // ---- Layout -------------------------------------------------------------

  // Text anchor X for the alignment modes (align is also the canvas
  // textAlign value and the SVG text-anchor value).
  // Offscreen measurement context: the single source of truth for how wide a
  // text run will be. Canvas measures the SHAPED text (Sinhala conjuncts and
  // vowel signs included), so the fit math matches what gets drawn.
  const measureCtx = document.createElement("canvas").getContext("2d");

  // Letter spacing is applied between shaped clusters only; for complex
  // scripts it would tear the shaping apart, so it is skipped there.
  const COMPLEX_SCRIPT_RE =
    /[\u0D80-\u0DFF\u0900-\u097F\u0B80-\u0BFF\u0C00-\u0C7F\u0E00-\u0E7F]/;

  function isComplexScript(s) {
    return COMPLEX_SCRIPT_RE.test(s || "");
  }

  // Fit a text run to maxWidth by lowering the font size (never by
  // condensing glyphs, which fillText(maxWidth) would do). Returns the
  // final size; also returns the weight the run must be drawn with.
  //
  // The floor is a FRACTION of the requested size, not an absolute 12px:
  // with a fixed floor every over-wide text ends up at the same rendered
  // size no matter what the slider says, which makes the size slider look
  // completely dead (only the card grows around it). Scaling the floor with
  // the requested size keeps the slider meaningful even for long runs.
  function fitTextSize(text, size, weight, spacing, font, maxWidth) {
    const complex = isComplexScript(text);
    const w = complex ? "400" : weight; // synth bold smears complex scripts
    const ls = complex ? 0 : spacing;
    measureCtx.font = `${w} ${size}px ${font}`;
    try { measureCtx.letterSpacing = `${ls}px`; } catch (_) {}
    const width = measureCtx.measureText(text).width;
    if (width <= maxWidth || width === 0) return { size, width, requested: size, weight: w, complex, letterSpacing: ls };
    // Scale the font size proportionally to the measured width (rounded
    // down so it always fits) — one pass, no feedback loop.
    const floor = Math.max(10, Math.round(size * 0.32));
    const fit = Math.max(floor, Math.floor((size * maxWidth) / width));
    measureCtx.font = `${w} ${fit}px ${font}`;
    try { measureCtx.letterSpacing = `${ls}px`; } catch (_) {}
    return { size: fit, width: measureCtx.measureText(text).width, requested: size, weight: w, complex, letterSpacing: ls };
  }

  // Wrap a text run into lines that each fit maxWidth. Long runs WRAP onto
  // more lines instead of being shrunk to a constant size — a proportional
  // shrink would make the size slider dead for wide text (fit = size ×
  // maxWidth / width is constant), while wrapping makes the slider do
  // exactly what users expect: bigger size → bigger glyphs on more lines.
  function wrapLines(text, size, weight, spacing, font, maxWidth) {
    const complex = isComplexScript(text);
    const w = complex ? "400" : weight;
    const ls = complex ? 0 : spacing;
    const setFont = (px) => {
      measureCtx.font = `${w} ${px}px ${font}`;
      try { measureCtx.letterSpacing = `${ls}px`; } catch (_) {}
    };
    setFont(size);
    const width = measureCtx.measureText(text).width;
    if (width <= maxWidth || !text.trim())
      return { lines: [text], size, width, requested: size, weight: w, complex, letterSpacing: ls };
    // Whitespace-separated wrap; complex scripts (Sinhala) also wrap on
    // spaces — that is safe, unlike glyph-level letter spacing.
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (measureCtx.measureText(candidate).width <= maxWidth || !line) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    if (lines.length <= 1) {
      // single unwrappable word longer than the card: shrink just that
      const floor = Math.max(10, Math.round(size * 0.32));
      const fit = Math.max(floor, Math.floor((size * maxWidth) / width));
      setFont(fit);
      return { lines: [text], size: fit, width: measureCtx.measureText(text).width, requested: size, weight: w, complex, letterSpacing: ls };
    }
    return { lines, size, width: maxWidth, requested: size, weight: w, complex, letterSpacing: ls };
  }

  function layout(state) {
    const p = state.framePadding;
    const vpad = Math.round(p * 0.85);
    const qrSize = BASE - p * 2;
    const maxW = BASE - p * 2;
    const weight = state.boldText ? "700" : "400";
    let y = vpad;

    // ---- Above-QR text -----------------------------------------------------
    // Each item is fitted to the card width HERE, once, so the canvas
    // preview, the PNG and the SVG all use the exact same sizes.
    // Apply the case transform BEFORE measuring/wrapping so the fitted
    // widths match the drawn text.
    const caseOf = (t) =>
      state.textCase === "upper" ? t.toUpperCase()
      : state.textCase === "lower" ? t.toLowerCase()
      : t;
    const aboveItems = [];
    const pushAbove = (text, rawSize, align) => {
      const wr = wrapLines(caseOf(text), rawSize, weight, state.letterSpacing, state.font, maxW);
      const items = wr.lines.map((lineText, i) => {
        const it = {
          text: lineText, size: wr.size, requested: wr.requested, weight: wr.weight,
          complex: wr.complex, letterSpacing: wr.letterSpacing, align,
          wrapped: i > 0 || wr.lines.length > 1,
        };
        it.y = y + it.size / 2;
        y += it.size + 8;
        return it;
      });
      aboveItems.push(...items);
      y += 20; // breathing room after the block
    };
    if (state.topText.trim() && state.topPos !== "bottom")
      pushAbove(state.topText, state.topSize, state.topAlign || "center");
    if (state.bottomText.trim() && state.bottomPos === "top")
      pushAbove(state.bottomText, state.bottomSize, state.bottomAlign || "center");

    const qrY = y;
    y += qrSize;

    // ---- Below-QR text -----------------------------------------------------
    const belowItems = [];
    let banner = null;
    const pushBelow = (text, rawSize, align, opts) => {
      const wr = wrapLines(caseOf(text), rawSize, weight, state.letterSpacing, state.font, maxW);
      const out = [];
      if (opts && opts.banner) {
        // banner keeps every line inside one pill of the total height
        const h = wr.size * wr.lines.length + 16 * wr.lines.length + 24;
        banner = { x: p, y: y + 28, w: qrSize, h };
        wr.lines.forEach((lineText, i) => {
          const it = {
            text: lineText, size: wr.size, requested: wr.requested, weight: wr.weight,
            complex: wr.complex, letterSpacing: wr.letterSpacing,
            align: "center", banner: true,
            y: banner.y + (h / wr.lines.length) * (i + 0.5),
          };
          out.push(it);
        });
        y = banner.y + h;
      } else {
        wr.lines.forEach((lineText, i) => {
          const it = {
            text: lineText, size: wr.size, requested: wr.requested, weight: wr.weight,
            complex: wr.complex, letterSpacing: wr.letterSpacing, align,
          };
          it.y = y + (i === 0 ? 30 : 8) + it.size / 2;
          y += (i === 0 ? 30 : 8) + it.size;
          out.push(it);
        });
      }
      belowItems.push(...out);
    };
    if (state.bottomText.trim() && state.bottomPos !== "top") {
      pushBelow(state.bottomText, state.bottomSize, state.bottomAlign || "center", { banner: state.frame === "banner" });
    }
    if (state.topText.trim() && state.topPos === "bottom") {
      pushBelow(state.topText, state.topSize, state.topAlign || "center");
    }
    const sub = state.subText.trim()
      ? (() => {
        const wr = wrapLines(caseOf(state.subText), state.subSize, weight, state.letterSpacing, state.font, maxW);
        const items = wr.lines.map((lineText, i) => {
          const it = {
            text: lineText, size: wr.size, requested: wr.requested, weight: wr.weight,
            complex: wr.complex, letterSpacing: wr.letterSpacing, align: "center",
          };
          it.y = y + (i === 0 ? 22 : 6) + it.size / 2;
          y += (i === 0 ? 22 : 6) + it.size;
          return it;
        });
        return items.length === 1 ? items[0] : items;
      })()
      : null;
    const height = y + vpad;

    // "top"/"bottom" single fields kept for the warnings/logo code paths.
    const top = aboveItems[0] || null;
    const bottom = belowItems[0] || null;
    return {
      width: BASE, height, p, qrX: p, qrY, qrSize,
      top, aboveItems, belowItems, bottom, sub, banner,
    };
  }

  function logoBox(state, lay) {
    if (!logoDataUrl) return null;
    const maxSize = (lay.qrSize * state.logoSize) / 100;
    // In "contain" fit the box hugs the logo's own aspect ratio, so wide
    // or tall logos are never cropped or stretched. "cover" uses a square.
    let w = maxSize;
    let h = maxSize;
    if (state.logoFit === "contain" && logoImage && logoImage.width && logoImage.height) {
      const ratio = logoImage.width / logoImage.height;
      if (ratio >= 1) h = maxSize / ratio;
      else w = maxSize * ratio;
    }
    const pad = state.logoPadding;
    // Centre position plus user offset (percent of QR size), then clamp so
    // the logo and its padding can never leave the QR area.
    let cx = lay.qrX + lay.qrSize / 2 + (state.logoPosX / 100) * lay.qrSize;
    let cy = lay.qrY + lay.qrSize / 2 + (state.logoPosY / 100) * lay.qrSize;
    cx = Math.min(Math.max(cx, lay.qrX + pad + w / 2), lay.qrX + lay.qrSize - pad - w / 2);
    cy = Math.min(Math.max(cy, lay.qrY + pad + h / 2), lay.qrY + lay.qrSize - pad - h / 2);
    return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy, pad };
  }

  // Axis-aligned bounds of the (possibly rotated) logo, for clearing
  // modules behind it and for overlap warnings.
  function logoBounds(state, box) {
    const angle = ((state.logoRotation || 0) * Math.PI) / 180;
    const cos = Math.abs(Math.cos(angle));
    const sin = Math.abs(Math.sin(angle));
    const bw = (box.w + box.pad * 2) * cos + (box.h + box.pad * 2) * sin;
    const bh = (box.w + box.pad * 2) * sin + (box.h + box.pad * 2) * cos;
    return {
      left: box.cx - bw / 2,
      right: box.cx + bw / 2,
      top: box.cy - bh / 2,
      bottom: box.cy + bh / 2,
    };
  }

  // ---- Canvas rendering ---------------------------------------------------

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function shapePath(ctx, style, x, y, size, rotation) {
    const angle = ((rotation || 0) * Math.PI) / 180;
    if (angle) {
      // Rotate around the module's own centre, then draw unrotated.
      ctx.save();
      ctx.translate(x + size / 2, y + size / 2);
      ctx.rotate(angle);
      shapePath(ctx, style, -size / 2, -size / 2, size, 0);
      ctx.restore();
      return;
    }
    if (style === "dots") {
      ctx.beginPath();
      ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    } else if (style === "diamond") {
      ctx.beginPath();
      ctx.moveTo(x + size / 2, y);
      ctx.lineTo(x + size, y + size / 2);
      ctx.lineTo(x + size / 2, y + size);
      ctx.lineTo(x, y + size / 2);
      ctx.closePath();
    } else if (style === "bars") {
      roundRect(ctx, x + size * 0.19, y, size * 0.62, size, size * 0.31);
    } else if (style === "rounded") {
      roundRect(ctx, x, y, size, size, size * 0.38);
    } else if (style === "hex") {
      const cx = x + size / 2;
      const cy = y + size / 2;
      const r = size / 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 6) + (i * Math.PI) / 3;
        const px = cx + r * Math.cos(a);
        const py = cy + r * Math.sin(a);
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
    } else if (style === "star") {
      // Four-point star inside the module cell, sharp enough to decode.
      const cx = x + size / 2;
      const cy = y + size / 2;
      const r = size / 2;
      const k = r * 0.42;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx + k, cy - k);
      ctx.lineTo(x + size, cy);
      ctx.lineTo(cx + k, cy + k);
      ctx.lineTo(cx, y + size);
      ctx.lineTo(cx - k, cy + k);
      ctx.lineTo(x, cy);
      ctx.lineTo(cx - k, cy - k);
      ctx.closePath();
    } else if (style === "leaf") {
      // Two arcs bulging opposite ways — reads as a leaf.
      ctx.beginPath();
      ctx.moveTo(x, y + size);
      ctx.quadraticCurveTo(x, y, x + size / 2, y);
      ctx.quadraticCurveTo(x + size, y + size / 2, x + size, y + size);
      ctx.closePath();
    } else if (style === "heart") {
      // Simplified heart fitted to the cell (top notch, round lobes).
      const cx = x + size / 2;
      ctx.beginPath();
      ctx.moveTo(cx, y + size * 0.95);
      ctx.bezierCurveTo(x - size * 0.1, y + size * 0.5, x, y + size * 0.05, cx, y + size * 0.32);
      ctx.bezierCurveTo(x + size, y + size * 0.05, x + size * 1.1, y + size * 0.5, cx, y + size * 0.95);
      ctx.closePath();
    } else if (style === "cross") {
      // Plus sign: thick arms keep the dark area high.
      const t = size * 0.3;
      ctx.beginPath();
      ctx.moveTo(x + size / 2 - t, y);
      ctx.lineTo(x + size / 2 + t, y);
      ctx.lineTo(x + size / 2 + t, y + size / 2 - t);
      ctx.lineTo(x + size, y + size / 2 - t);
      ctx.lineTo(x + size, y + size / 2 + t);
      ctx.lineTo(x + size / 2 + t, y + size / 2 + t);
      ctx.lineTo(x + size / 2 + t, y + size);
      ctx.lineTo(x + size / 2 - t, y + size);
      ctx.lineTo(x + size / 2 - t, y + size / 2 + t);
      ctx.lineTo(x, y + size / 2 + t);
      ctx.lineTo(x, y + size / 2 - t);
      ctx.lineTo(x + size / 2 - t, y + size / 2 - t);
      ctx.closePath();
    } else {
      ctx.beginPath();
      ctx.rect(x, y, size, size);
    }
  }

  function eyePath(ctx, style, x, y, size, inset) {
    const s = size - inset * 2;
    const px = x + inset;
    const py = y + inset;
    if (style === "circle") {
      ctx.beginPath();
      ctx.arc(px + s / 2, py + s / 2, s / 2, 0, Math.PI * 2);
    } else if (style === "leaf") {
      // Lens/leaf outline: two mirrored arcs meeting at the corners.
      ctx.beginPath();
      ctx.moveTo(px, py + s);
      ctx.quadraticCurveTo(px, py, px + s / 2, py);
      ctx.quadraticCurveTo(px + s, py + s / 2, px + s, py + s);
      ctx.closePath();
    } else if (style === "rounded") {
      roundRect(ctx, px, py, s, s, s * 0.3);
    } else if (style === "squircle") {
      roundRect(ctx, px, py, s, s, s * 0.42);
    } else {
      ctx.beginPath();
      ctx.rect(px, py, s, s);
    }
  }

  function luminance(hex) {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function draw(ctx, state, matrix, exportWidth) {
    const lay = layout(state);
    const scale = exportWidth / BASE;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.clearRect(0, 0, lay.width, lay.height);

    // Frame / page background
    if (state.frame !== "none") {
      ctx.fillStyle = state.frameBg;
      ctx.fillRect(0, 0, lay.width, lay.height);
    } else if (!state.transparentBg) {
      ctx.fillStyle = state.bg;
      ctx.fillRect(0, 0, lay.width, lay.height);
    }
    if (state.frame === "border") {
      ctx.strokeStyle = state.accent;
      ctx.lineWidth = 6;
      roundRect(ctx, 14, 14, lay.width - 28, lay.height - 28, state.frameRadius);
      ctx.stroke();
    } else if (state.frame === "rounded") {
      // Full-bleed rounded card: background clipped to a big radius.
      ctx.save();
      ctx.clearRect(0, 0, lay.width, lay.height);
      roundRect(ctx, 0, 0, lay.width, lay.height, state.frameRadius);
      ctx.clip();
      ctx.fillStyle = state.frameBg;
      ctx.fillRect(0, 0, lay.width, lay.height);
      ctx.strokeStyle = state.accent;
      ctx.lineWidth = 4;
      roundRect(ctx, 4, 4, lay.width - 8, lay.height - 8, Math.max(0, state.frameRadius - 4));
      ctx.stroke();
      ctx.restore();
    } else if (state.frame === "ticket") {
      // Ticket look: dashed accent border with side notches.
      ctx.strokeStyle = state.accent;
      ctx.lineWidth = 5;
      ctx.setLineDash([16, 10]);
      roundRect(ctx, 14, 14, lay.width - 28, lay.height - 28, state.frameRadius * 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // QR background
    const qrRadius = ["card", "banner", "rounded", "ticket"].includes(state.frame)
      ? state.frameRadius * 0.6
      : 0;
    if (!state.transparentBg) {
      ctx.fillStyle = state.bg;
      roundRect(ctx, lay.qrX, lay.qrY, lay.qrSize, lay.qrSize, qrRadius);
      ctx.fill();
    }

    const { count, dark } = matrix;
    const cell = lay.qrSize / (count + state.margin * 2);
    const originX = lay.qrX + cell * state.margin;
    const originY = lay.qrY + cell * state.margin;
    const box = logoBox(state, lay);

    // Logo module-clear snapped to whole cells: a half-cleared module row
    // reads as noise to scanners. Rounding the logo bounds outward to the
    // module grid clears every cell the logo touches, fully — the cleared
    // patch then exactly matches a module-aligned hole.
    let clearCells = null;
    if (box && state.logoClear) {
      const b = logoBounds(state, box);
      const c0 = Math.max(0, Math.floor((b.left - originX) / cell));
      const c1 = Math.min(count - 1, Math.ceil((b.right - originX) / cell) - 1);
      const r0 = Math.max(0, Math.floor((b.top - originY) / cell));
      const r1 = Math.min(count - 1, Math.ceil((b.bottom - originY) / cell) - 1);
      clearCells = { c0, c1, r0, r1, originX, originY, cell };
    }

    // Module fill (solid or gradient)
    let fill = state.fg;
    if (state.gradient) {
      const angle = ((state.gradientAngle - 90) * Math.PI) / 180;
      const cx = lay.qrX + lay.qrSize / 2;
      const cy = lay.qrY + lay.qrSize / 2;
      const dx = Math.cos(angle) * lay.qrSize * 0.6;
      const dy = Math.sin(angle) * lay.qrSize * 0.6;
      const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
      grad.addColorStop(0, state.fg);
      grad.addColorStop(1, state.fg2);
      fill = grad;
    }

    ctx.save();
    if (qrRadius) {
      roundRect(ctx, lay.qrX, lay.qrY, lay.qrSize, lay.qrSize, qrRadius);
      ctx.clip();
    }
    ctx.fillStyle = fill;
    const mScale = state.moduleScale / 100;
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!dark[r][c] || inFinder(r, c, count)) continue;
        const cx = originX + c * cell + cell / 2;
        const cy = originY + r * cell + cell / 2;
        if (clearCells) {
          const { c0, c1, r0, r1 } = clearCells;
          if (c >= c0 && c <= c1 && r >= r0 && r <= r1) continue;
        }
        const size = cell * mScale;
        shapePath(ctx, state.moduleStyle, cx - size / 2, cy - size / 2, size, state.moduleRotation);
        ctx.fill();
      }
    }

    // Eyes (finder patterns)
    const eyePositions = [
      [0, 0],
      [0, count - 7],
      [count - 7, 0],
    ];
    for (const [r, c] of eyePositions) {
      const x = originX + c * cell;
      const y = originY + r * cell;
      const size = cell * 7;
      ctx.fillStyle = state.eyeOuter;
      eyePath(ctx, state.eyeStyle, x, y, size, 0);
      ctx.fill();
      if (state.transparentBg) {
        ctx.save();
        ctx.globalCompositeOperation = "destination-out";
        eyePath(ctx, state.eyeStyle, x, y, size, cell);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = state.bg;
        eyePath(ctx, state.eyeStyle, x, y, size, cell);
        ctx.fill();
      }
      ctx.fillStyle = state.eyeInner;
      eyePath(ctx, state.eyeStyle, x, y, size, cell * 2);
      ctx.fill();
    }
    ctx.restore();

    // Logo (positioned, optionally rotated, contain or cover fit)
    if (box && logoImage) {
      ctx.save();
      ctx.translate(box.cx, box.cy);
      ctx.rotate(((state.logoRotation || 0) * Math.PI) / 180);
      const bw = box.w + box.pad * 2;
      const bh = box.h + box.pad * 2;
      ctx.fillStyle = state.logoBg;
      if (state.logoShape === "circle") {
        ctx.beginPath();
        ctx.ellipse(0, 0, bw / 2, bh / 2, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        roundRect(ctx, -bw / 2, -bh / 2, bw, bh,
          state.logoShape === "rounded" ? Math.min(bw, bh) * 0.18 : 0);
        ctx.fill();
      }
      ctx.save();
      if (state.logoShape === "circle") {
        ctx.beginPath();
        ctx.ellipse(0, 0, box.w / 2, box.h / 2, 0, 0, Math.PI * 2);
        ctx.clip();
      } else if (state.logoShape === "rounded") {
        roundRect(ctx, -box.w / 2, -box.h / 2, box.w, box.h,
          Math.min(box.w, box.h) * 0.14);
        ctx.clip();
      }
      const ratio = state.logoFit === "cover"
        ? Math.max(box.w / logoImage.width, box.h / logoImage.height)
        : Math.min(box.w / logoImage.width, box.h / logoImage.height);
      const w = logoImage.width * ratio;
      const h = logoImage.height * ratio;
      ctx.drawImage(logoImage, -w / 2, -h / 2, w, h);
      ctx.restore();
      ctx.restore();
    }

    // Banner
    if (lay.banner) {
      ctx.fillStyle = state.accent;
      roundRect(ctx, lay.banner.x, lay.banner.y, lay.banner.w, lay.banner.h, lay.banner.h / 2);
      ctx.fill();
    }

    // Text — sizes were fitted once in layout(); draw exactly those values.
    // No fillText maxWidth argument: it would condense the glyphs and undo
    // the size fit above.
    ctx.textBaseline = "middle";
    const subItems = Array.isArray(lay.sub) ? lay.sub : lay.sub ? [lay.sub] : [];
    for (const item of [...lay.aboveItems, ...lay.belowItems, ...subItems]) {
      ctx.font = `${item.weight} ${item.size}px ${state.font}`;
      try { ctx.letterSpacing = `${item.letterSpacing || 0}px`; } catch (_) {}
      const fill = item.banner
        ? luminance(state.accent) > 0.35 ? "#000000" : "#ffffff"
        : state.textColor;
      const align = item.align || "center";
      ctx.textAlign = align;
      const x = align === "left" ? lay.p : align === "right" ? lay.width - lay.p : lay.width / 2;
      if (state.textEffect === "shadow") {
        ctx.shadowColor = "rgba(0,0,0,0.35)";
        ctx.shadowBlur = Math.max(4, item.size * 0.08);
        ctx.shadowOffsetY = Math.max(2, item.size * 0.04);
      } else {
        ctx.shadowColor = "transparent";
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      }
      if (state.textEffect === "outline") {
        ctx.lineWidth = Math.max(1, item.size * 0.04);
        ctx.strokeStyle = fill;
        ctx.strokeText(item.text, x, item.y);
      } else {
        ctx.fillStyle = fill;
        ctx.fillText(item.text, x, item.y);
      }
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.textAlign = "center";
    }
    ctx.restore();
    return lay;
  }

  // ---- SVG rendering ------------------------------------------------------

  function escXml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function moduleSvg(style, x, y, size, fill, rotation) {
    const f = `fill="${fill}"`;
    const cx = x + size / 2;
    const cy = y + size / 2;
    const rot = rotation
      ? ` transform="rotate(${rotation} ${cx} ${cy})"`
      : "";
    if (style === "dots")
      return `<circle cx="${cx}" cy="${cy}" r="${size / 2}" ${f}/>`;
    if (style === "diamond")
      return `<polygon points="${cx},${y} ${x + size},${cy} ${cx},${y + size} ${x},${cy}" ${f}/>`;
    if (style === "bars")
      return `<rect x="${x + size * 0.19}" y="${y}" width="${size * 0.62}" height="${size}" rx="${size * 0.31}" ${f}/>`;
    if (style === "rounded")
      return `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${size * 0.38}" ${f}/>`;
    if (style === "hex") {
      const r = size / 2;
      const pts = [0, 1, 2, 3, 4, 5]
        .map((i) => {
          const a = Math.PI / 6 + (i * Math.PI) / 3;
          return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
        })
        .join(" ");
      return `<polygon points="${pts}" ${f}/>`;
    }
    if (style === "star") {
      const r = size / 2;
      const k = r * 0.42;
      return `<polygon points="${cx},${y} ${cx + k},${cy - k} ${x + size},${cy} ${cx + k},${cy + k} ${cx},${y + size} ${cx - k},${cy + k} ${x},${cy} ${cx - k},${cy - k}" ${f}/>`;
    }
    if (style === "leaf")
      return `<path d="M ${x},${y + size} Q ${x},${y} ${cx},${y} Q ${x + size},${cy} ${x + size},${y + size} Z" ${f}${rot}/>`;
    if (style === "heart")
      return `<path d="M ${cx},${y + size * 0.95} C ${x - size * 0.1},${y + size * 0.5} ${x},${y + size * 0.05} ${cx},${y + size * 0.32} C ${x + size},${y + size * 0.05} ${x + size * 1.1},${y + size * 0.5} ${cx},${y + size * 0.95} Z" ${f}${rot}/>`;
    if (style === "cross") {
      const t = size * 0.3;
      const p = (a, b) => `${a},${b}`;
      return `<polygon points="${p(cx - t, y)} ${p(cx + t, y)} ${p(cx + t, cy - t)} ${p(x + size, cy - t)} ${p(x + size, cy + t)} ${p(cx + t, cy + t)} ${p(cx + t, y + size)} ${p(cx - t, y + size)} ${p(cx - t, cy + t)} ${p(x, cy + t)} ${p(x, cy - t)} ${p(cx - t, cy - t)}" ${f}/>`;
    }
    return `<rect x="${x}" y="${y}" width="${size}" height="${size}"${rot} ${f}/>`;
  }

  function eyeSvg(style, x, y, size, inset, fill) {
    const s = size - inset * 2;
    const px = x + inset;
    const py = y + inset;
    if (style === "circle")
      return `<circle cx="${px + s / 2}" cy="${py + s / 2}" r="${s / 2}" fill="${fill}"/>`;
    if (style === "leaf")
      return `<path d="M ${px},${py + s} Q ${px},${py} ${px + s / 2},${py} Q ${px + s},${py + s / 2} ${px + s},${py + s} Z" fill="${fill}"/>`;
    const rx = style === "rounded" ? s * 0.3 : style === "squircle" ? s * 0.42 : 0;
    return `<rect x="${px}" y="${py}" width="${s}" height="${s}" rx="${rx}" fill="${fill}"/>`;
  }

  function buildSvg(state, matrix) {
    const lay = layout(state);
    const { count, dark } = matrix;
    const cell = lay.qrSize / (count + state.margin * 2);
    const originX = lay.qrX + cell * state.margin;
    const originY = lay.qrY + cell * state.margin;
    const box = logoBox(state, lay);
    const parts = [];
    parts.push(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lay.width} ${lay.height}" width="${lay.width}" height="${lay.height}">`
    );
    if (state.gradient) {
      const angle = ((state.gradientAngle - 90) * Math.PI) / 180;
      const cx = lay.qrX + lay.qrSize / 2;
      const cy = lay.qrY + lay.qrSize / 2;
      const dx = Math.cos(angle) * lay.qrSize * 0.6;
      const dy = Math.sin(angle) * lay.qrSize * 0.6;
      parts.push(
        `<defs><linearGradient id="qrg" gradientUnits="userSpaceOnUse" x1="${cx - dx}" y1="${cy - dy}" x2="${cx + dx}" y2="${cy + dy}">` +
          `<stop offset="0" stop-color="${state.fg}"/><stop offset="1" stop-color="${state.fg2}"/>` +
          `</linearGradient></defs>`
      );
    }
    if (state.frame !== "none" && state.frame !== "rounded") {
      parts.push(`<rect width="${lay.width}" height="${lay.height}" fill="${state.frameBg}"/>`);
    } else if (state.frame === "rounded") {
      parts.push(
        `<clipPath id="frameClip"><rect width="${lay.width}" height="${lay.height}" rx="${state.frameRadius}"/></clipPath>` +
        `<g clip-path="url(#frameClip)"><rect width="${lay.width}" height="${lay.height}" fill="${state.frameBg}"/></g>` +
        `<rect x="4" y="4" width="${lay.width - 8}" height="${lay.height - 8}" rx="${Math.max(0, state.frameRadius - 4)}" fill="none" stroke="${state.accent}" stroke-width="4"/>`
      );
    } else if (!state.transparentBg) {
      parts.push(`<rect width="${lay.width}" height="${lay.height}" fill="${state.bg}"/>`);
    }
    if (state.frame === "border") {
      parts.push(
        `<rect x="14" y="14" width="${lay.width - 28}" height="${lay.height - 28}" rx="${state.frameRadius}" fill="none" stroke="${state.accent}" stroke-width="6"/>`
      );
    } else if (state.frame === "ticket") {
      parts.push(
        `<rect x="14" y="14" width="${lay.width - 28}" height="${lay.height - 28}" rx="${state.frameRadius * 0.5}" fill="none" stroke="${state.accent}" stroke-width="5" stroke-dasharray="16 10"/>`
      );
    }
    const qrRadius = ["card", "banner", "rounded", "ticket"].includes(state.frame)
      ? state.frameRadius * 0.6
      : 0;
    if (!state.transparentBg) {
      parts.push(
        `<rect x="${lay.qrX}" y="${lay.qrY}" width="${lay.qrSize}" height="${lay.qrSize}" rx="${qrRadius}" fill="${state.bg}"/>`
      );
    }
    const fill = state.gradient ? "url(#qrg)" : state.fg;
    const mScale = state.moduleScale / 100;
    // Same whole-cell snap as the canvas path, so SVG and PNG clear the
    // identical module set behind the logo.
    let clearCells = null;
    if (box && state.logoClear) {
      const b = logoBounds(state, box);
      const c0 = Math.max(0, Math.floor((b.left - originX) / cell));
      const c1 = Math.min(count - 1, Math.ceil((b.right - originX) / cell) - 1);
      const r0 = Math.max(0, Math.floor((b.top - originY) / cell));
      const r1 = Math.min(count - 1, Math.ceil((b.bottom - originY) / cell) - 1);
      clearCells = { c0, c1, r0, r1 };
    }
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!dark[r][c] || inFinder(r, c, count)) continue;
        const cx = originX + c * cell + cell / 2;
        const cy = originY + r * cell + cell / 2;
        if (clearCells) {
          const { c0, c1, r0, r1 } = clearCells;
          if (c >= c0 && c <= c1 && r >= r0 && r <= r1) continue;
        }
        const size = cell * mScale;
        parts.push(moduleSvg(state.moduleStyle, cx - size / 2, cy - size / 2, size, fill, state.moduleRotation));
      }
    }
    for (const [r, c] of [[0, 0], [0, count - 7], [count - 7, 0]]) {
      const x = originX + c * cell;
      const y = originY + r * cell;
      const size = cell * 7;
      parts.push(eyeSvg(state.eyeStyle, x, y, size, 0, state.eyeOuter));
      if (!state.transparentBg)
        parts.push(eyeSvg(state.eyeStyle, x, y, size, cell, state.bg));
      parts.push(eyeSvg(state.eyeStyle, x, y, size, cell * 2, state.eyeInner));
    }
    if (box && logoDataUrl) {
      const bw = box.w + box.pad * 2;
      const bh = box.h + box.pad * 2;
      const rotate = state.logoRotation
        ? ` transform="rotate(${state.logoRotation} ${box.cx} ${box.cy})"`
        : "";
      parts.push(`<g${rotate}>`);
      if (state.logoShape === "circle") {
        parts.push(`<ellipse cx="${box.cx}" cy="${box.cy}" rx="${bw / 2}" ry="${bh / 2}" fill="${state.logoBg}"/>`);
      } else {
        const rx = state.logoShape === "rounded" ? Math.min(bw, bh) * 0.18 : 0;
        parts.push(`<rect x="${box.cx - bw / 2}" y="${box.cy - bh / 2}" width="${bw}" height="${bh}" rx="${rx}" fill="${state.logoBg}"/>`);
      }
      const par = state.logoFit === "cover" ? "xMidYMid slice" : "xMidYMid meet";
      parts.push(
        `<image href="${logoDataUrl}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="${par}"/>`
      );
      parts.push("</g>");
    }
    if (lay.banner) {
      parts.push(
        `<rect x="${lay.banner.x}" y="${lay.banner.y}" width="${lay.banner.w}" height="${lay.banner.h}" rx="${lay.banner.h / 2}" fill="${state.accent}"/>`
      );
    }
    // Text — same fitted sizes layout() produced for the canvas, so the SVG
    // export matches the PNG exactly. textLength would re-squish glyphs, so
    // it is only used as a safety net for complex scripts in odd viewers.
    const subItems = Array.isArray(lay.sub) ? lay.sub : lay.sub ? [lay.sub] : [];
    const items = [...lay.aboveItems, ...lay.belowItems, ...subItems];
    for (const item of items) {
      const color = item.banner
        ? luminance(state.accent) > 0.35 ? "#000000" : "#ffffff"
        : state.textColor;
      // SVG text-anchor: start=left, end=right, middle=centre.
      const anchor = item.align === "left" ? "start" : item.align === "right" ? "end" : "middle";
      const x = item.align === "left" ? lay.p
        : item.align === "right" ? lay.width - lay.p
        : lay.width / 2;
      // Match the canvas text effects: outline-only gets a stroked, unfilled
      // text; shadow gets a soft drop shadow.
      const effect =
        state.textEffect === "outline"
          ? `fill="none" stroke="${color}" stroke-width="${Math.max(1, item.size * 0.04)}"`
          : state.textEffect === "shadow"
          ? `fill="${color}" style="filter:drop-shadow(0 ${Math.max(2, item.size * 0.04)}px rgba(0,0,0,0.35))"`
          : `fill="${color}"`;
      parts.push(
        `<text x="${x}" y="${item.y}" text-anchor="${anchor}" dominant-baseline="central" ` +
          `font-family="${escXml(state.font)}" font-size="${item.size}" font-weight="${item.weight}" ` +
          `letter-spacing="${item.letterSpacing || 0}" ${effect}>${escXml(item.text)}</text>`
      );
    }
    parts.push("</svg>");
    return parts.join("\n");
  }

  // ---- Render + warnings --------------------------------------------------

  let currentMatrix = null;
  let currentState = null;

  function warnings(state, matrix) {
    const list = [];
    const ratio = (a, b) => {
      const [hi, lo] = [Math.max(a, b), Math.min(a, b)];
      return (hi + 0.05) / (lo + 0.05);
    };
    if (!state.transparentBg) {
      const bgL = luminance(state.bg);
      const fgRatio = Math.min(
        ratio(luminance(state.fg), bgL),
        state.gradient ? ratio(luminance(state.fg2), bgL) : Infinity
      );
      if (fgRatio < 3)
        list.push("Low contrast between modules and background — some phones may not scan this.");
      if (luminance(state.fg) > bgL)
        list.push("Light modules on a dark background (inverted) — most phones scan it, older ones may not.");
    }
    if (state.margin < 2)
      list.push("Quiet zone under 2 modules — scanners need white space around the code.");
    if (logoDataUrl && state.logoSize > 28)
      list.push("Logo over 28% of the code — use error correction H and test-scan carefully.");
    if (logoDataUrl && state.ecc !== "H")
      list.push("Tip: set error correction to H when using a logo.");
    if (logoDataUrl && matrix) {
      const lay = layout(state);
      const box = logoBox(state, lay);
      if (box) {
        const b = logoBounds(state, box);
        const cell = lay.qrSize / (matrix.count + state.margin * 2);
        const ox = lay.qrX + cell * state.margin;
        const oy = lay.qrY + cell * state.margin;
        const eye = cell * 7;
        const eyes = [
          [ox, oy], [ox + cell * (matrix.count - 7), oy],
          [ox, oy + cell * (matrix.count - 7)],
        ];
        const hitsEye = eyes.some(([ex, ey]) =>
          b.left < ex + eye && b.right > ex && b.top < ey + eye && b.bottom > ey);
        if (hitsEye)
          list.push("Logo overlaps a corner eye pattern — scanners need those clear. Move it toward the centre.");
        if (Math.abs(state.logoPosX) > 12 || Math.abs(state.logoPosY) > 12)
          list.push("Logo is well off-centre — centre placement scans most reliably.");
      }
    }
    return list;
  }

  function render() {
    const state = readState();
    currentState = state;
    updateRangeLabels();
    save(state);
    let matrix;
    try {
      matrix = buildMatrix(state);
    } catch (err) {
      warningEl.textContent =
        "That content is too long for a QR code at this error-correction level. Shorten it or lower the level.";
      return;
    }
    currentMatrix = matrix;
    const lay = layout(state);
    canvas.width = 1000;
    canvas.height = Math.round((1000 * lay.height) / lay.width);
    draw(canvas.getContext("2d"), state, matrix, 1000);
    canvas.style.cursor = logoDataUrl ? "grab" : "";
    canvas.style.touchAction = logoDataUrl ? "none" : "";
    updateFitNotes(lay);
    warningEl.textContent = warnings(state, matrix).join(" ");
    updatePrintNote();
  }

  // Show "set 90 → fits 34" (or "→ 3 lines at 34") next to each size slider
  // when the text had to be wrapped or scaled down. Without this the slider
  // looks dead: raising it changes only the card, not the glyphs.
  function updateFitNotes(lay) {
    const first = (v) => (Array.isArray(v) ? v[0] : v);
    const map = { top: first(lay.aboveItems), bottom: first(lay.belowItems), sub: first(lay.sub) };
    const counts = { top: lay.aboveItems.length, bottom: lay.belowItems.length, sub: Array.isArray(lay.sub) ? lay.sub.length : lay.sub ? 1 : 0 };
    for (const [key, it] of Object.entries(map)) {
      const note = document.querySelector(`[data-fit-note="${key}"]`);
      if (!note) continue;
      const shrunk = it && it.size < it.requested;
      const wrapped = counts[key] > 1;
      if (shrunk || wrapped) {
        const parts = [`set ${it.requested} → draws at ${it.size}`];
        if (wrapped) parts.push(`${counts[key]} lines`);
        note.textContent = parts.join(", ");
        note.classList.add("active");
      } else {
        note.textContent = "";
        note.classList.remove("active");
      }
    }
  }

  // ---- Events -------------------------------------------------------------
  // (input bindings with undo snapshots live further below, after the
  //  undo stack is declared.)

  // ---- Logo ingest: one path for file picker, drag-drop and paste --------
  // Every source funnels through ingestLogoFile(): validates the type,
  // decodes, downscales rasters with high-quality filtering, and shows a
  // clear warning instead of failing silently.

  const LOGO_MAX_PX = 512; // keeps the saved design small enough for the DB

  function setLogoWarning(msg) {
    warningEl.textContent = msg;
  }

  function ingestLogoFile(fileOrBlob) {
    const type = (fileOrBlob && fileOrBlob.type) || "";
    const name = fileOrBlob && fileOrBlob.name ? ` "${fileOrBlob.name}"` : "";
    if (!/^image\//.test(type)) {
      setLogoWarning(`That file${name} is not an image (got ${type || "unknown type"}) — use PNG, JPG, WebP or SVG.`);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () =>
      setLogoWarning(`Could not read that image${name} — the file may be corrupt.`);
    reader.onload = () => {
      const dataUrl = String(reader.result);
      // Error correction H whenever a logo is present: the logo covers
      // modules, so spare capacity must be maximal.
      if (inputs.ecc.value !== "H") inputs.ecc.value = "H";
      if (type === "image/svg+xml") {
        setLogo(dataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        if (!img.width || !img.height) {
          setLogoWarning("That image has zero size — nothing to draw.");
          return;
        }
        if (img.width <= LOGO_MAX_PX && img.height <= LOGO_MAX_PX) {
          setLogo(dataUrl);
          return;
        }
        // High-quality downscale: browsers default to low-quality
        // filtering on large reductions, which makes logos fuzzy in the
        // export. imageSmoothingQuality high gives crisp results.
        const scale = LOGO_MAX_PX / Math.max(img.width, img.height);
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        const ctx = c.getContext("2d");
        try {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
        } catch (_) {}
        ctx.drawImage(img, 0, 0, c.width, c.height);
        setLogo(c.toDataURL("image/png"));
      };
      img.onerror = () => setLogoWarning(`That image${name} could not be decoded — is it a valid ${type.replace("image/", "").toUpperCase()} file?`);
      img.src = dataUrl;
    };
    reader.readAsDataURL(fileOrBlob);
  }

  document.getElementById("qr-logo-file").addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (file) ingestLogoFile(file);
    event.target.value = "";
  });

  // Drag a file from the desktop straight onto the live preview.
  canvas.addEventListener("dragover", (event) => {
    event.preventDefault();
    canvas.classList.add("drop-target");
  });
  canvas.addEventListener("dragleave", () => canvas.classList.remove("drop-target"));
  canvas.addEventListener("drop", (event) => {
    event.preventDefault();
    canvas.classList.remove("drop-target");
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) ingestLogoFile(file);
  });

  // Ctrl/Cmd+V anywhere on the QR tab pastes the clipboard image as logo.
  document.addEventListener("paste", (event) => {
    const items = event.clipboardData && event.clipboardData.items;
    if (!items) return;
    for (const it of items) {
      if (it.kind === "file" && /^image\//.test(it.type || "")) {
        const file = it.getAsFile();
        if (file) {
          event.preventDefault();
          ingestLogoFile(file);
          return;
        }
      }
    }
  });

  document.getElementById("qr-logo-remove").addEventListener("click", () => {
    document.getElementById("qr-logo-file").value = "";
    setLogo(null);
    save(readState());
  });

  function filename(ext) {
    const slugEl = document.getElementById("qr-slug");
    const slug = slugEl && slugEl.value.trim();
    const name = slug || (currentState && currentState.preset) || "custom";
    return `godzilla-qr-${name}.${ext}`;
  }

  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  document.getElementById("qr-download-png").addEventListener("click", () => {
    if (!currentMatrix) return;
    const size = Number(document.getElementById("qr-export-size").value);
    const lay = layout(currentState);
    const out = document.createElement("canvas");
    out.width = size;
    out.height = Math.round((size * lay.height) / lay.width);
    draw(out.getContext("2d"), currentState, currentMatrix, size);
    out.toBlob((blob) => blob && download(blob, filename("png")), "image/png");
  });

  document.getElementById("qr-download-svg").addEventListener("click", () => {
    if (!currentMatrix) return;
    const svg = buildSvg(currentState, currentMatrix);
    download(new Blob([svg], { type: "image/svg+xml" }), filename("svg"));
  });

  // ---- Print / poster PNG export ---------------------------------------------
  // Paper sizes in mm; the poster keeps the preview's proportions (texts and
  // frame included) and the QR scales to full print resolution — vector-crisp
  // modules, no upscaling blur. The QR is always at least 2 cm wide on paper
  // (the practical scan floor) and the sheet gets a 10 mm bleed-free margin.
  const PAPER_MM = {
    a4: [210, 297], a3: [297, 420], a2: [420, 594], a1: [594, 841],
    letter: [215.9, 279.4], tabloid: [279.4, 431.8],
    photo4x6: [101.6, 152.4], flyer5x7: [127, 177.8],
  };

  function printLayout() {
    const paper = PAPER_MM[document.getElementById("print-paper").value] || PAPER_MM.a4;
    const dpi = Number(document.getElementById("print-dpi").value);
    const lay = layout(currentState);
    // Fit the poster proportions into the paper, centered, 10 mm margin.
    const MARGIN_MM = 10;
    const availW = paper[0] - MARGIN_MM * 2;
    const availH = paper[1] - MARGIN_MM * 2;
    const ratio = lay.width / lay.height;
    let posterW = availW;
    let posterH = posterW / ratio;
    if (posterH > availH) { posterH = availH; posterW = posterH * ratio; }
    // Minimum print scale for the QR: at least 2 cm wide on the sheet.
    const qrOnPaperMM = (posterW * lay.qrSize) / lay.width;
    const scaleUp = qrOnPaperMM < 20 ? 20 / qrOnPosterMM : 1;
    if (scaleUp > 1) {
      posterW = Math.min(availW, posterW * scaleUp);
      posterH = posterW / ratio;
    }
    return {
      paper, dpi, lay,
      pxW: Math.round(paper[0] / 25.4 * dpi),
      pxH: Math.round(paper[1] / 25.4 * dpi),
      posterWmm: posterW, posterHmm: posterH,
      // Offset of the poster area inside the full-paper canvas (mm → px),
      // centered both ways.
      offX: Math.round((paper[0] - posterW) / 2 / 25.4 * dpi),
      offY: Math.round((paper[1] - posterH) / 2 / 25.4 * dpi),
    };
  }

  function updatePrintNote() {
    const note = document.getElementById("print-size-note");
    if (!note || !currentState) return;
    const p = printLayout();
    const qrMm = (p.posterWmm * p.lay.qrSize) / p.lay.width;
    note.textContent =
      `${p.paper[0]} × ${p.paper[1]} mm at ${p.dpi} DPI → ${p.pxW} × ${p.pxH} px. ` +
      `QR prints ≈ ${qrMm.toFixed(0)} mm wide — scans from about ${(qrMm * 10).toFixed(0)} cm away.`;
  }

  ["print-paper", "print-dpi"].forEach((id) => {
    document.getElementById(id).addEventListener("change", updatePrintNote);
  });

  document.getElementById("print-download-png").addEventListener("click", () => {
    if (!currentMatrix) return;
    const p = printLayout();
    const out = document.createElement("canvas");
    out.width = p.pxW;
    out.height = p.pxH;
    const c2 = out.getContext("2d");
    // White paper (paper is printed edge-to-edge; the poster itself carries
    // its own background), then the poster drawn at print scale, centered.
    c2.fillStyle = "#ffffff";
    c2.fillRect(0, 0, p.pxW, p.pxH);
    const posterWpx = Math.round(p.posterWmm / 25.4 * p.dpi);
    c2.save();
    c2.translate(p.offX, p.offY);
    draw(c2, currentState, currentMatrix, posterWpx);
    c2.restore();
    out.toBlob(
      (blob) => blob && download(blob, `${filename("print")}-${p.paper[0]}x${p.paper[1]}mm-${p.dpi}dpi.png`),
      "image/png"
    );
  });

  // ---- Design file: export / import / undo / randomize --------------------

  const DESIGN_VERSION = 2;

  function designJson() {
    return JSON.stringify(
      {
        app: "godzilla-qr",
        version: DESIGN_VERSION,
        design: readState(),
        logo: logoDataUrl || null,
      },
      null,
      2
    );
  }

  document.getElementById("qr-export-json").addEventListener("click", () => {
    const blob = new Blob([designJson()], { type: "application/json" });
    download(blob, `${filename("design")}.json`);
  });

  document.getElementById("qr-import-json").addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || typeof parsed !== "object" || !parsed.design) {
          warningEl.textContent = "That file is not a Godzilla QR design file.";
          return;
        }
        const state = { ...DEFAULTS, ...parsed.design };
        applyState(state);
        setLogo(parsed.logo || null);
        render();
        warningEl.textContent = "";
      } catch (_) {
        warningEl.textContent = "Could not read that design file — is it valid JSON?";
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  });

  // Undo: snapshot the state before each user edit, newest-first.
  const undoStack = [];
  const UNDO_MAX = 40;
  let lastSnapshot = null;
  function pushUndo() {
    const snap = JSON.stringify(readState());
    if (snap === lastSnapshot) return;
    if (lastSnapshot !== null) undoStack.push(lastSnapshot);
    if (undoStack.length > UNDO_MAX) undoStack.shift();
    lastSnapshot = snap;
  }
  document.getElementById("qr-undo").addEventListener("click", () => {
    if (!undoStack.length) {
      warningEl.textContent = "Nothing to undo yet.";
      return;
    }
    const snap = undoStack.pop();
    applyState(JSON.parse(snap));
    lastSnapshot = snap;
    render();
  });

  // Randomize: a sane, always-scannable look (dark modules, light bg).
  const PALETTE = [
    ["#000000", "#000000"], ["#0b0b1e", "#265cbb"], ["#265cbb", "#e0218a"],
    ["#0f4c5c", "#5ee7ff"], ["#3b2273", "#8b7bff"], ["#7a2d6c", "#ff6ac1"],
    ["#1a3c00", "#b8860b"], ["#8b2500", "#ff9a3c"],
  ];
  const STYLES = ["square", "rounded", "dots", "diamond", "bars", "hex", "leaf"];
  const EYES = ["square", "rounded", "circle", "squircle", "leaf"];
  document.getElementById("qr-randomize").addEventListener("click", () => {
    pushUndo();
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const [fg, fg2] = pick(PALETTE);
    const state = {
      ...readState(),
      fg,
      fg2,
      bg: "#ffffff",
      eyeOuter: fg,
      eyeInner: Math.random() < 0.5 ? fg : fg2,
      gradient: Math.random() < 0.5,
      gradientAngle: Math.floor(Math.random() * 72) * 5,
      moduleStyle: pick(STYLES),
      eyeStyle: pick(EYES),
      moduleScale: 85 + Math.floor(Math.random() * 15),
      moduleRotation: 0,
      textColor: "#000000",
      frameBg: "#ffffff",
      accent: fg2,
    };
    applyState(state);
    render();
  });

  // Wrap every user input so undo can snapshot before edits.
  for (const [key, el] of Object.entries(inputs)) {
    el.addEventListener("input", () => {
      pushUndo();
      if (key === "preset") {
        if (el.value !== "custom") inputs.content.value = presetUrl(el.value);
      } else if (key === "content") {
        inputs.preset.value = "custom";
      }
      render();
    });
    el.addEventListener("change", pushUndo);
  }
  document.querySelectorAll("#qr-presets [data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      pushUndo();
      const state = { ...readState(), ...PRESETS[btn.getAttribute("data-preset")] };
      applyState(state);
      render();
    });
  });
  document.getElementById("qr-reset").addEventListener("click", () => {
    pushUndo();
    const state = { ...DEFAULTS, content: presetUrl(DEFAULTS.preset) };
    applyState(state);
    setLogo(null, false);
    render();
  });

  // Drag the logo directly on the preview to position it.
  let dragging = null;
  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const state = currentState || readState();
    const lay = layout(state);
    return {
      x: ((event.clientX - rect.left) / rect.width) * lay.width,
      y: ((event.clientY - rect.top) / rect.height) * lay.height,
      lay,
      state,
    };
  }
  canvas.addEventListener("pointerdown", (event) => {
    if (!logoDataUrl || !currentState) return;
    const { x, y, lay, state } = canvasPoint(event);
    const box = logoBox(state, lay);
    if (!box) return;
    const b = logoBounds(state, box);
    if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) {
      dragging = { dx: x - box.cx, dy: y - box.cy };
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = "grabbing";
      event.preventDefault();
    }
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const { x, y, lay, state } = canvasPoint(event);
    let posX = (((x - dragging.dx) - (lay.qrX + lay.qrSize / 2)) / lay.qrSize) * 100;
    let posY = (((y - dragging.dy) - (lay.qrY + lay.qrSize / 2)) / lay.qrSize) * 100;
    if (state.logoSnap) {
      if (Math.abs(posX) < 1.5) posX = 0;
      if (Math.abs(posY) < 1.5) posY = 0;
    }
    inputs.logoPosX.value = Math.round(Math.max(-40, Math.min(40, posX)));
    inputs.logoPosY.value = Math.round(Math.max(-40, Math.min(40, posY)));
    render();
  });
  const endDrag = () => {
    dragging = null;
    canvas.style.cursor = logoDataUrl ? "grab" : "";
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("dblclick", () => {
    inputs.logoPosX.value = 0;
    inputs.logoPosY.value = 0;
    render();
  });

  // Position preset buttons (centre / edges), clamped inside the QR area.
  document.querySelectorAll("[data-logo-pos]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const state = readState();
      const max = Math.max(0, 48 - state.logoSize / 2);
      const pos = btn.getAttribute("data-logo-pos");
      const map = {
        center: [0, 0],
        top: [0, -max],
        bottom: [0, max],
        left: [-max, 0],
        right: [max, 0],
      };
      const [px, py] = map[pos] || [0, 0];
      inputs.logoPosX.value = Math.round(px);
      inputs.logoPosY.value = Math.round(py);
      render();
    });
  });


  // ---- Named, saved QR codes (tracked separately by slug) ----------------

  const nameEl = document.getElementById("qr-name");
  const slugEl = document.getElementById("qr-slug");
  const destinationEl = document.getElementById("qr-destination");
  const saveStatusEl = document.getElementById("qr-save-status");
  const savedTable = document.getElementById("saved-qr-table");
  let currentQrId = null;
  let slugTouched = false;
  let savedQrs = [];

  function slugify(text) {
    return String(text || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64);
  }

  function trackingUrl(slug) {
    const origin = location.origin.startsWith("http")
      ? location.origin
      : "https://qr.godzillacinegraph.com";
    return `${origin}/q/${slug}`;
  }

  function escHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function fmtDate(iso) {
    if (!iso) return "—";
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Colombo",
      day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true,
    }).format(new Date(iso));
  }

  function renderSavedList() {
    const query = (document.getElementById("qr-search").value || "").toLowerCase();
    const rows = savedQrs.filter(
      (q) =>
        !query ||
        q.name.toLowerCase().includes(query) ||
        q.slug.toLowerCase().includes(query) ||
        (q.trace_id || "").toLowerCase().includes(query)
    );
    savedTable.innerHTML =
      "<thead><tr><th>Name</th><th>Tracking link</th><th>Trace</th><th>Scans</th><th>Unique</th>" +
      "<th>Clicks</th><th>Last scan</th><th></th></tr></thead><tbody>" +
      (rows.length
        ? rows
            .map(
              (q) => `<tr>
                <td class="wrap"><b>${escHtml(q.name)}</b>${q.id === currentQrId ? ' <span class="muted">(editing)</span>' : ""}${!q.claimed_at ? ' <span class="badge-unclaimed">Unclaimed</span>' : ""}</td>
                <td>/q/${escHtml(q.slug)}</td>
                <td title="Print /t/${escHtml(q.trace_id || "")} on the poster to trace it back">${escHtml(q.trace_id || "—")}</td>
                <td>${escHtml(q.scans ?? 0)}</td>
                <td>${escHtml(q.unique_visitors ?? 0)}</td>
                <td>${escHtml(q.clicks ?? 0)}</td>
                <td>${escHtml(fmtDate(q.last_scan_at))}</td>
                <td>
                  <button class="btn ghost small" type="button" data-qr-load="${q.id}">Load</button>
                  <button class="btn ghost small" type="button" data-qr-duplicate="${q.id}">Duplicate</button>
                  <button class="btn ghost small" type="button" data-qr-copy="${escHtml(q.slug)}">Copy link</button>
                  <button class="btn ghost small" type="button" data-qr-copy-trace="${escHtml(q.trace_id || "")}">Copy trace link</button>
                  <button class="btn ghost small danger" type="button" data-qr-delete="${q.id}">Delete</button>
                </td>
              </tr>`
            )
            .join("")
        : `<tr><td colspan="8" class="muted">No saved QR codes yet. Design one below, name it, and save it.</td></tr>`) +
      "</tbody>";
  }

  async function loadSavedQrs() {
    try {
      const res = await fetch("/api/admin/qrs");
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        saveStatusEl.textContent =
          data.error || "Saved QR codes unavailable until the database is connected.";
        savedQrs = [];
        renderSavedList();
        return;
      }
      savedQrs = data.qrs || [];
      renderSavedList();
    } catch (_) {
      saveStatusEl.textContent = "Saved QR codes unavailable until the database is connected.";
    }
  }

  function loadSavedQr(qr, asDuplicate) {
    const design = { ...DEFAULTS, ...(qr.design || {}) };
    currentQrId = asDuplicate ? null : qr.id;
    nameEl.value = asDuplicate ? `${qr.name} copy` : qr.name;
    slugEl.value = asDuplicate ? `${qr.slug}-copy`.slice(0, 64) : qr.slug;
    slugTouched = true;
    destinationEl.value = qr.destination || "";
    design.preset = "custom";
    design.content = trackingUrl(slugEl.value);
    applyState(design);
    setLogo(qr.logo_data_url || null, false);
    saveStatusEl.textContent = asDuplicate
      ? "Duplicated — rename it, then Save QR to track it separately."
      : `Loaded "${qr.name}". Its scans are tracked as /q/${qr.slug}.`;
    render();
    renderSavedList();
  }

  nameEl.addEventListener("input", () => {
    if (!slugTouched) slugEl.value = slugify(nameEl.value);
  });
  slugEl.addEventListener("input", () => {
    slugTouched = true;
    slugEl.value = slugify(slugEl.value);
  });
  document.getElementById("qr-search").addEventListener("input", renderSavedList);

  document.getElementById("qr-new").addEventListener("click", () => {
    currentQrId = null;
    nameEl.value = "";
    slugEl.value = "";
    destinationEl.value = "";
    slugTouched = false;
    saveStatusEl.textContent = "New QR — name it, design it, then Save QR.";
    renderSavedList();
    nameEl.focus();
  });

  document.getElementById("qr-save").addEventListener("click", async () => {
    const name = nameEl.value.trim();
    const slug = slugify(slugEl.value || name);
    slugEl.value = slug;
    if (!name) {
      saveStatusEl.textContent = "Give this QR a name first, e.g. Kandy shop counter.";
      nameEl.focus();
      return;
    }
    if (!slug) {
      saveStatusEl.textContent = "Slug cannot be empty.";
      return;
    }
    // The printed QR encodes the tracking link, so scans land under this name.
    inputs.preset.value = "custom";
    inputs.content.value = trackingUrl(slug);
    render();
    saveStatusEl.textContent = "Saving…";
    try {
      const res = await fetch("/api/admin/qrs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: currentQrId,
          name,
          slug,
          destination: destinationEl.value.trim(),
          design: readState(),
          logoDataUrl,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        saveStatusEl.textContent = data.error || "Could not save this QR.";
        return;
      }
      currentQrId = data.qr.id;
      saveStatusEl.textContent =
        `Saved "${data.qr.name}". Download the PNG/SVG below — scans of /q/${data.qr.slug} ` +
        "will show under this name in the stats. " +
        (data.qr.trace_id
          ? `Trace id ${data.qr.trace_id} — print /t/${data.qr.trace_id} on the poster to identify it later.`
          : "");
      loadSavedQrs();
    } catch (_) {
      saveStatusEl.textContent = "Could not save — check the database connection.";
    }
  });

  savedTable.addEventListener("click", async (event) => {
    const loadBtn = event.target.closest("[data-qr-load]");
    const dupBtn = event.target.closest("[data-qr-duplicate]");
    const copyBtn = event.target.closest("[data-qr-copy]");
    const copyTraceBtn = event.target.closest("[data-qr-copy-trace]");
    const deleteBtn = event.target.closest("[data-qr-delete]");
    if (loadBtn || dupBtn) {
      const id = Number((loadBtn || dupBtn).getAttribute(loadBtn ? "data-qr-load" : "data-qr-duplicate"));
      const qr = savedQrs.find((q) => q.id === id);
      if (qr) loadSavedQr(qr, !!dupBtn);
      return;
    }
    if (copyBtn) {
      const link = trackingUrl(copyBtn.getAttribute("data-qr-copy"));
      try {
        await navigator.clipboard.writeText(link);
        saveStatusEl.textContent = `Copied ${link}`;
      } catch (_) {
        saveStatusEl.textContent = link;
      }
      return;
    }
    if (copyTraceBtn) {
      const trace = copyTraceBtn.getAttribute("data-qr-copy-trace");
      if (!trace) return;
      const link = `${trackingUrl(trace).replace(/\/q\/.*$/, "")}/t/${trace}`;
      try {
        await navigator.clipboard.writeText(link);
        saveStatusEl.textContent = `Copied trace link ${link}`;
      } catch (_) {
        saveStatusEl.textContent = link;
      }
      return;
    }
    if (deleteBtn) {
      const id = Number(deleteBtn.getAttribute("data-qr-delete"));
      const qr = savedQrs.find((q) => q.id === id);
      if (!confirm(`Delete saved QR "${qr ? qr.name : id}"? Its past scans stay in the stats, but the printed code will no longer resolve to its destination.`)) return;
      const res = await fetch("/api/admin/qrs", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        saveStatusEl.textContent = data.error || "Could not delete that QR.";
        return;
      }
      if (currentQrId === id) currentQrId = null;
      saveStatusEl.textContent = "Deleted.";
      loadSavedQrs();
    }
  });

  // ---- Traceback: look a printed code up by its trace id -------------------
  // Accepts a bare trace id (TR-…) or a pasted /t/… link; on a hit, loads the
  // QR record into the editor so its name can be fixed right away. The GET
  // /api/trace endpoint is admin-only — the panel's session cookie is what
  // authorizes it.
  const traceLookupEl = document.getElementById("trace-lookup");
  const traceStatusEl = document.getElementById("trace-lookup-status");
  async function lookupTrace() {
    if (!traceLookupEl || !traceStatusEl) return;
    const raw = traceLookupEl.value.trim().toLowerCase();
    const traceId = (raw.match(/tr-[a-z0-9-]{2,32}/) || [])[0];
    if (!traceId) {
      traceStatusEl.textContent = "Paste a trace id like TR-a1b2c3d4 or a /t/ link.";
      return;
    }
    traceStatusEl.textContent = "Looking up…";
    try {
      const res = await fetch(`/api/trace?trace_id=${encodeURIComponent(traceId)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok || !data.qr) {
        traceStatusEl.textContent =
          res.status === 404
            ? "No saved QR matches this trace id — it may have been deleted, or the session expired (log in again)."
            : data.error || "No saved QR matches this trace id.";
        return;
      }
      const qr = savedQrs.find((q) => q.id === data.qr.id);
      if (qr) {
        loadSavedQr(qr, false);
        traceStatusEl.textContent =
          `Found: "${data.qr.name}" (/q/${data.qr.slug}) — loaded into the editor above. ` +
          "Rename it and press Save QR to update the record.";
      } else {
        traceStatusEl.textContent =
          `Found: "${data.qr.name}" (/q/${data.qr.slug}). Reload this page to load it into the editor.`;
      }
    } catch (_) {
      traceStatusEl.textContent = "Lookup failed — check the database connection.";
    }
  }
  document.getElementById("trace-lookup-btn").addEventListener("click", lookupTrace);
  traceLookupEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") lookupTrace();
  });

  // ---- Bulk field QRs: create a batch, preview, print a sticker sheet ------
  // Each sticker is rendered through the SAME draw() pipeline as the studio
  // preview: frame, gradients, module/eye shapes, top/bottom/sub texts and
  // the studio's live logo all carry over — bulk codes look exactly like the
  // normal designed ones. Only the encoded content differs: each sticker
  // encodes /t/<its own trace id>, and each can carry its trace id as its
  // sub text so the sheet stays identifiable after cutting. Print CSS
  // (style.css) shows ONLY the sheet when printing.
  const bulkStatusEl = document.getElementById("bulk-status");
  const bulkPreviewEl = document.getElementById("bulk-preview");
  const bulkPrintBtn = document.getElementById("bulk-print");
  const bulkClearBtn = document.getElementById("bulk-clear");
  const bulkSheetEl = document.getElementById("bulk-print-sheet");
  const bulkCaptionEl = document.getElementById("bulk-caption");
  let bulkQrs = [];

  function bulkTraceUrl(traceId) {
    const origin = location.origin.startsWith("http")
      ? location.origin
      : "https://qr.godzillacinegraph.com";
    return `${origin}/t/${traceId}`;
  }

  // The design each sticker gets: the editor's current state (what you see
  // in the preview canvas right now — preset, colors, frame, texts, logo),
  // with the content swapped for this sticker's /t/ link. ECC is raised to
  // at least M for print durability, and the quiet zone to at least 3
  // modules so a dense sticker still scans after die-cutting.
  function bulkDesignFor(traceId) {
    const state = { ...currentState, ...readState() };
    state.content = bulkTraceUrl(traceId);
    if (state.preset) state.preset = "custom";
    // Field durability: never print a bulk sticker below ECC M / 3 modules.
    const eccRank = { L: 0, M: 1, Q: 2, H: 3 };
    if ((eccRank[state.ecc] ?? 1) < eccRank.M) state.ecc = "M";
    if ((Number(state.margin) || 0) < 3) state.margin = 3;
    return state;
  }

  // Render one sticker at full design width. Returns the PNG data URL;
  // throws only if the /t/ payload somehow cannot be encoded (it is short,
  // so it never does at these ECC levels).
  function renderBulkSticker(traceId) {
    const state = bulkDesignFor(traceId);
    const matrix = buildMatrix(state);
    const lay = layout(state);
    const c = document.createElement("canvas");
    c.width = 620;
    c.height = Math.round((620 * lay.height) / lay.width);
    draw(c.getContext("2d"), state, matrix, 620);
    return { dataUrl: c.toDataURL("image/png"), height: c.height, width: c.width };
  }

  // Optional per-sticker caption: the trace id printed under each sticker,
  // so a cut-apart sheet stays identifiable and one can be typed into the
  // traceback box if its print is damaged.
  function bulkCaption(q) {
    if (!bulkCaptionEl || !bulkCaptionEl.checked) return "";
    return `<code>${escHtml(q.trace_id)}</code>`;
  }

  function renderBulkPreview() {
    bulkPreviewEl.hidden = !bulkQrs.length;
    bulkPrintBtn.hidden = !bulkQrs.length;
    bulkClearBtn.hidden = !bulkQrs.length;
    const cards = bulkQrs
      .map(
        (q) => `<div class="bulk-sticker">
          <img alt="Field QR ${escHtml(q.trace_id)}" src="${renderBulkSticker(q.trace_id).dataUrl}">
          ${bulkCaption(q)}
        </div>`
      )
      .join("");
    bulkPreviewEl.innerHTML = cards;
    // The hidden print sheet: same designed stickers, 3 per row for A4,
    // dashed cut lines, page-break-inside kept so a sticker never splits
    // across pages.
    bulkSheetEl.innerHTML =
      `<style>
        #bulk-print-sheet { font-family: Arial, sans-serif; color: #000; }
        #bulk-print-sheet .sticker {
          display: inline-block; width: 32%; box-sizing: border-box;
          padding: 6px; text-align: center; vertical-align: top;
          border: 1px dashed #bbb; page-break-inside: avoid;
        }
        #bulk-print-sheet img { width: 100%; max-width: 170px; height: auto; }
        #bulk-print-sheet code { font-size: 9px; color: #333; }
      </style>
      <div class="sheet">
        <p style="font-size:11px;margin:0 0 6px">Godzilla CineGraph field QRs — stick anywhere, then scan &amp; claim with a location name from the admin panel.</p>` +
      bulkQrs
        .map(
          (q) => `<div class="sticker">
            <img alt="Field QR ${escHtml(q.trace_id)}" src="${renderBulkSticker(q.trace_id).dataUrl}">
            ${bulkCaption(q)}
          </div>`
        )
        .join("") +
      `</div>`;
  }

  async function createBulk() {
    const count = Math.max(1, Math.min(100, Number(document.getElementById("bulk-count").value) || 0));
    const prefixRaw = (document.getElementById("bulk-prefix").value || "field")
      .toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
    const prefix = prefixRaw || "field";
    document.getElementById("bulk-prefix").value = prefix;
    bulkStatusEl.textContent = `Creating ${count} QR${count > 1 ? "s" : ""}…`;
    // Snapshot the batch's design (the editor state minus per-sticker
    // content) so it travels with the QRs into the DB: a later "Load" of a
    // claimed QR shows exactly the design that was printed on the sticker.
    const design = { ...readState(), preset: "custom" };
    delete design.content;
    try {
      const res = await fetch("/api/admin/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count, prefix, design }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        bulkStatusEl.textContent = data.error || "Could not create the batch.";
        return;
      }
      bulkQrs = data.qrs || [];
      bulkStatusEl.textContent =
        `Created ${data.created} field QR${data.created > 1 ? "s" : ""} with the current design (frame, texts${logoDataUrl ? ", logo" : ""}). ` +
        "Print the sticker sheet, stick them anywhere, then scan one while logged in here to claim it with a location name.";
      renderBulkPreview();
      loadSavedQrs();
    } catch (_) {
      bulkStatusEl.textContent = "Could not create the batch — check the database connection.";
    }
  }
  document.getElementById("bulk-create").addEventListener("click", createBulk);

  // Re-render the batch when the caption toggle flips (design changes are
  // picked up live because bulkDesignFor() re-reads the editor state).
  if (bulkCaptionEl) {
    bulkCaptionEl.addEventListener("change", () => {
      if (bulkQrs.length) renderBulkPreview();
    });
  }

  bulkPrintBtn.addEventListener("click", () => window.print());
  bulkClearBtn.addEventListener("click", () => {
    // Only clears the local preview; the QRs stay saved and claimable.
    bulkQrs = [];
    bulkSheetEl.innerHTML = "";
    bulkStatusEl.textContent = "Cleared this preview (the QRs remain in the saved list above).";
    renderBulkPreview();
  });

  load();
  render();
  loadSavedQrs();
  // Re-render once webfonts arrive so preview text uses the right font.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(render);
})();
