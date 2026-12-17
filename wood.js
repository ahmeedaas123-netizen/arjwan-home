/* ARJWAN HOME — wood engine.
   Changes the wood colour / species and the finish of a wardrobe in a product photo, keeping its gaps, handles,
   shadows, lighting and reflections.

   Mask (made offline, see seg/wood.py): R = wood weight with a matted edge, G = grain direction of the panel
   (0 vertical, 255 horizontal), B = material group (two-finish wardrobes: 0 = main, 255 = second).
   Handles, glass, mirrors, LED strips, clothes and walls are outside the mask, so they never change.

   Per pixel, in linear light:
     light  = large-scale shading (S2 / median of the material)   → room light and soft shadows
     form   = medium detail (S5 / S2)                              → panel bevels, shadows of handles
     detail = fine detail  (Y / S5)                                → door gaps (kept fully) + the old grain (mostly removed)
     spec   = brightness above the diffuse level                   → reflections, added on top (they don't take the wood colour)
   new = woodAlbedo(u,v) × light × form × detail' + spec × finish
   woodAlbedo = chosen colour × exp(amp × scanned grain), the grain runs along each panel (vertical doors, horizontal drawers). */
(function () {
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const N = 4096, srgb = new Uint8ClampedArray(N + 1);
  for (let i = 0; i <= N; i++) { const c = i / N; srgb[i] = Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }
  const enc = v => srgb[(v <= 0 ? 0 : v >= 1 ? N : (v * N) | 0)];
  const hexLin = h => [1, 3, 5].map(i => lin[parseInt(h.slice(i, i + 2), 16)]);
  const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const base = (document.currentScript && document.currentScript.src || "").replace(/[^/]*$/, "");

  const WOODS = {
    natural_oak:   { ar: "بلوط طبيعي",    en: "Natural Oak",     hex: "#B08A5E", tex: "g048", amp: 0.16 },
    light_oak:     { ar: "بلوط فاتح",      en: "Light Oak",       hex: "#CDAE86", tex: "g014", amp: 0.13 },
    dark_oak:      { ar: "بلوط داكن",      en: "Dark Oak",        hex: "#6F5034", tex: "g049", amp: 0.15 },
    walnut:        { ar: "جوز",            en: "Walnut",          hex: "#7A5338", tex: "g026", amp: 0.15 },
    dark_walnut:   { ar: "جوز داكن",       en: "Dark Walnut",     hex: "#4A3324", tex: "g066", amp: 0.15 },
    teak:          { ar: "تيك",            en: "Teak",            hex: "#9A6634", tex: "g025", amp: 0.12 },
    mocha:         { ar: "بني موكا",       en: "Mocha",           hex: "#6A4F42", tex: "g058", amp: 0.12 },
    chocolate:     { ar: "بني شوكولاتة",   en: "Chocolate Brown", hex: "#3E2B21", tex: "g027", amp: 0.13 },
    grey_wood:     { ar: "رمادي خشبي",     en: "Grey Wood",       hex: "#8E8880", tex: "g049", amp: 0.13 },
    white_oak:     { ar: "أبيض خشبي",      en: "White Oak",       hex: "#E2D8C6", tex: "g032", amp: 0.09 },
    natural_beige: { ar: "بيج خشبي",       en: "Natural Beige",   hex: "#C8B391", tex: "g022", amp: 0.11 },
    black_wood:    { ar: "أسود خشبي",      en: "Black Wood",      hex: "#2B2725", tex: "g049", amp: 0.10 }
  };
  /* finish: how much of the photo's reflections stay (refl), extra clear-coat reflection (coat),
     and how hard the diffuse highlights are (hi: < 1 flattens, matte surfaces scatter light) */
  const FIN = { matte: { refl: 0.12, coat: 0, hi: 0.78 }, satin: { refl: 0.65, coat: 0.06, hi: 1 }, gloss: { refl: 1.2, coat: 0.2, hi: 1.1 } };

  const TS = 1024, TM = TS - 1, TILES = {}, READY = {};
  function loadImg(src) {
    return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = "anonymous"; im.decoding = "async"; im.onload = () => res(im); im.onerror = () => rej(new Error("image")); im.src = src; });
  }
  function loadTile(name) {
    if (!TILES[name]) TILES[name] = loadImg(base + "wood/" + name + ".jpg").then(im => {
      const c = document.createElement("canvas"); c.width = TS; c.height = TS; const x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(im, 0, 0, TS, TS); const d = x.getImageData(0, 0, TS, TS).data, t = new Float32Array(TS * TS);
      for (let i = 0; i < TS * TS; i++) t[i] = (d[i * 4] - 128) / 40;
      return t;
    }).catch(() => null);
    return TILES[name];
  }
  async function ready(key) { const w = WOODS[key]; if (!w) return true; const t = await loadTile(w.tex); if (t) READY[w.tex] = t; return !!t; }

  function blur(src, w, h, r) {
    r = Math.max(1, Math.round(r));
    let a = src, b = new Float32Array(src.length);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < h; y++) { const o = y * w; let s = 0;
        for (let x = -r; x <= r; x++) s += a[o + Math.min(w - 1, Math.max(0, x))];
        for (let x = 0; x < w; x++) { b[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
      const c = new Float32Array(src.length);
      for (let x = 0; x < w; x++) { let s = 0;
        for (let y = -r; y <= r; y++) s += b[Math.min(h - 1, Math.max(0, y)) * w + x];
        for (let y = 0; y < h; y++) { c[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
      a = c;
    }
    return a;
  }
  /* blur inside one material only, so a dark frame never darkens a light door next to it */
  function mblur(v, m, w, h, r) {
    const vm = new Float32Array(v.length); for (let i = 0; i < v.length; i++) vm[i] = v[i] * m[i];
    const A = blur(vm, w, h, r), B = blur(m, w, h, r), out = new Float32Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = B[i] > 1e-3 ? A[i] / B[i] : v[i];
    return out;
  }

  async function scene(photoUrl, maskUrl, maxW) {
    const [im, mk] = await Promise.all([loadImg(photoUrl), loadImg(maskUrl)]);
    const s = Math.min(1, (maxW || 1400) / Math.max(im.naturalWidth, im.naturalHeight));
    const w = Math.round(im.naturalWidth * s), h = Math.round(im.naturalHeight * s), n = w * h;
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const cx = cv.getContext("2d", { willReadFrequently: true });
    cx.drawImage(im, 0, 0, w, h); const baseImg = cx.getImageData(0, 0, w, h);
    cx.clearRect(0, 0, w, h); cx.drawImage(mk, 0, 0, w, h); const md = cx.getImageData(0, 0, w, h).data;
    const M = new Float32Array(n), hz = new Uint8Array(n), grp = new Uint8Array(n), Y = new Float32Array(n);
    const m0 = new Float32Array(n), m1 = new Float32Array(n);
    let x0 = w, y0 = h, x1 = 0, y1 = 0; const px = baseImg.data;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      M[i] = md[o] / 255; hz[i] = md[o + 1] > 127 ? 1 : 0; grp[i] = md[o + 2] > 127 ? 1 : 0;
      (grp[i] ? m1 : m0)[i] = M[i];
      Y[i] = lum(lin[px[o]], lin[px[o + 1]], lin[px[o + 2]]) + 1e-4;
      if (M[i] > 0.02) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < x0) return null;
    const scale = Math.max(w, h) / 1000;
    const bands = mm => ({ S5: mblur(Y, mm, w, h, 3.5 * scale), S2: mblur(Y, mm, w, h, 14 * scale) });
    const b0 = bands(m0), b1 = grp.some(v => v) ? bands(m1) : b0;
    const S5 = new Float32Array(n), S2 = new Float32Array(n);
    for (let i = 0; i < n; i++) { const b = grp[i] ? b1 : b0; S5[i] = b.S5[i]; S2[i] = b.S2[i]; }
    // diffuse level of each material: median of its large-scale brightness (reflections sit above it)
    const med = g => { const v = []; for (let i = 0; i < n; i += 3) if (M[i] > 0.6 && grp[i] === g) v.push(S2[i]); v.sort((a, b) => a - b); return v.length ? v[v.length >> 1] : 0; };
    const ref = [med(0) || 0.2, med(1) || med(0) || 0.2];
    // colour of the room light: bright surfaces outside the wardrobe (walls, ceiling) are close to neutral, so their
    // average tint is mostly the light's. The new wood is lit by the same light, so it gets a share of that tint.
    let tint = [1, 1, 1]; {
      const ys = []; for (let i = 0; i < n; i += 7) if (M[i] < 0.02) ys.push(Y[i]); ys.sort((a, b) => a - b);
      if (ys.length > 200) { const lo = ys[(ys.length * 0.5) | 0], hi = ys[(ys.length * 0.98) | 0]; let r = 0, g = 0, b = 0;
        for (let i = 0, o = 0; i < n; i += 7, o += 28) if (M[i] < 0.02 && Y[i] >= lo && Y[i] <= hi) { r += lin[px[o]]; g += lin[px[o + 1]]; b += lin[px[o + 2]]; }
        const l = lum(r, g, b); if (l > 0) tint = [r / l, g / l, b / l].map(v => Math.pow(Math.min(1.6, Math.max(0.6, v)), 0.55)); }
    }
    return { w, h, base: baseImg, M, hz, grp, Y, S5, S2, ref, tint, box: [x0, y0, x1, y1], scale, two: grp.some(v => v), canvas: cv };
  }

  function pieceAt(sc, fx, fy) { // returns the material group (0 / 1) under a tap, -1 if not wood
    const x0 = Math.round(fx * (sc.w - 1)), y0 = Math.round(fy * (sc.h - 1)), r = Math.round(10 * sc.scale);
    for (let d = 0; d <= r; d += 2) for (let dy = -d; dy <= d; dy += Math.max(1, d)) for (let dx = -d; dx <= d; dx += Math.max(1, d)) {
      const x = x0 + dx, y = y0 + dy; if (x < 0 || y < 0 || x >= sc.w || y >= sc.h) continue;
      const i = y * sc.w + x; if (sc.M[i] > 0.5) return sc.grp[i];
    }
    return -1;
  }

  /* opts: { wood: key | null, finish: "matte"|"satin"|"gloss"|null, groups: Set<0|1> | null } */
  function render(sc, opts) {
    const out = new ImageData(new Uint8ClampedArray(sc.base.data), sc.w, sc.h);
    const W = WOODS[opts.wood]; if (!W && !opts.finish) return out;
    const F = FIN[opts.finish || "satin"], d = out.data, src = sc.base.data, w = sc.w;
    const tex = W ? READY[W.tex] : null, tgt = W ? hexLin(W.hex) : null;
    const [x0, y0, x1, y1] = sc.box, bh = y1 - y0 + 1;
    const tp = Math.max(0.6, 0.5 * bh / TS);   // one tile ≈ half the wardrobe's height
    const e = 0.004;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x, m = sc.M[i]; if (m < 0.004) continue;
      const g = sc.grp[i]; if (opts.groups && !opts.groups.has(g)) continue;
      const o = i * 4, ref = sc.ref[g];
      // reflections: small bright spots standing above the large-scale shading (spotlights mirrored in the finish),
      // in absolute light, so they keep their brightness on any wood. Broad brightening is lighting and stays multiplied.
      const s5 = sc.S5[i], s2 = sc.S2[i], cap = 1.12 * s2, refl = s5 > cap ? s5 - cap : 0;
      let light = Math.pow(s2 / ref, F.hi); const form = (Math.min(s5, cap) + e) / (s2 + e), det = (sc.Y[i] + e) / (s5 + e);
      // fine detail: deep darks are gaps between doors and shadows of handles → keep; the old grain → mostly removed
      const dt = det >= 0.6 ? Math.pow(det, 0.3) : 0.858 * Math.pow(det / 0.6, 1.5);
      let ar, ag, ab;
      if (tgt) {
        let gv = 0;
        if (tex) { // grain along the panel: vertical doors sample the tile as is, horizontal panels swap axes
          const u = (sc.hz[i] ? y : x) / tp, v = (sc.hz[i] ? x + 977 : y + 311) / (tp * 1.6);
          const u0 = Math.floor(u), v0 = Math.floor(v), du = u - u0, dv = v - v0;
          const a0 = (v0 & TM) * TS, a1 = ((v0 + 1) & TM) * TS, c0 = u0 & TM, c1 = (u0 + 1) & TM;
          gv = (tex[a0 + c0] * (1 - du) + tex[a0 + c1] * du) * (1 - dv) + (tex[a1 + c0] * (1 - du) + tex[a1 + c1] * du) * dv;
        }
        const k = Math.exp(W.amp * gv);
        ar = tgt[0] * k * sc.tint[0]; ag = tgt[1] * k * sc.tint[1]; ab = tgt[2] * k * sc.tint[2];
      } else { // finish only: keep the photo's own wood
        const k = ref / Math.max(1e-4, sc.S5[i]); ar = lin[src[o]] * k; ag = lin[src[o + 1]] * k; ab = lin[src[o + 2]] * k;
      }
      const A = lum(ar, ag, ab) / Math.max(1e-4, ref);
      // turning a dark wood into a light one would also magnify the photo's noise: compress what is above the base
      let L = light * form, D = tgt ? dt : det;
      if (A > 1.2) { const c = Math.pow(A, -0.5); if (L > 1) L = 1 + (L - 1) * c; if (D > 1) D = 1 + (D - 1) * c; }
      L *= D;
      const s = refl * F.refl + F.coat * Math.max(0, light - 0.85) * ref * 0.6;
      const sh = v => v < 0.84 ? v : 0.84 + 0.16 * (1 - Math.exp(-(v - 0.84) / 0.16));
      const nr = enc(sh(ar * L + s)), ng = enc(sh(ag * L + s)), nb = enc(sh(ab * L + s));
      d[o] = src[o] + (nr - src[o]) * m; d[o + 1] = src[o + 1] + (ng - src[o + 1]) * m; d[o + 2] = src[o + 2] + (nb - src[o + 2]) * m;
    }
    return out;
  }

  window.Wood = { scene, render, pieceAt, ready, WOODS, FIN, loadImg, swatch: k => base + "wood/sw_" + k + ".jpg" };
})();
