/* ARJWAN HOME — fabric engine v2.
   Changes the colour and the material of the upholstery in a product photo while keeping its folds, seams and lighting.

   How it works
   1. Mask (made offline by semantic segmentation + refinement): R = main fabric, G = cushions in the same fabric,
      B = other cushions. Soft edges are already matted to the real boundary, so nothing is painted outside it.
   2. The photo's luminance inside the mask is split into three bands (computed once per photo):
        light  = large-scale shading (room light, big folds)          blur σ≈1.2% of the image
        form   = seams, piping, small folds                           blur σ≈1.2px  ÷ light
        weave  = the original fabric texture                          luminance ÷ blur σ≈1.2px
      Shading is measured with a mask-normalised blur, so the wall or floor never leaks into the fabric.
   3. Colour = albedo swap: new_linear_rgb = target_albedo × light × form × weave^keep, in linear light.
      The ratio to the fabric's median brightness keeps every shadow and highlight in proportion, so the colour is
      even across the whole piece and no area is left behind.
   4. Material = the weave band is replaced by a procedural texture for that fabric, and the light band is reshaped by a
      material model (velvet: deep shadows + soft sheen, leather: smooth + specular, bouclé: strong loops, …).
   Everything runs in the browser on a canvas; nothing is sent anywhere. */
(function () {
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const N = 4096, srgb = new Uint8ClampedArray(N + 1);
  for (let i = 0; i <= N; i++) { const c = i / N; srgb[i] = Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }
  const enc = v => srgb[(v <= 0 ? 0 : v >= 1 ? N : (v * N) | 0)];
  const hexLin = h => [1, 3, 5].map(i => lin[parseInt(h.slice(i, i + 2), 16)]);
  const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

  function loadImg(src) {
    return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = "anonymous"; im.decoding = "async"; im.onload = () => res(im); im.onerror = () => rej(new Error("image")); im.src = src; });
  }

  /* separable box blur ×3 ≈ gaussian, on a w×h Float32Array */
  function blur(src, w, h, r) {
    r = Math.max(1, Math.round(r));
    let a = src, b = new Float32Array(src.length);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < h; y++) { // horizontal
        const o = y * w; let s = 0;
        for (let x = -r; x <= r; x++) s += a[o + Math.min(w - 1, Math.max(0, x))];
        for (let x = 0; x < w; x++) { b[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
      }
      const c = new Float32Array(src.length);
      for (let x = 0; x < w; x++) { // vertical
        let s = 0;
        for (let y = -r; y <= r; y++) s += b[Math.min(h - 1, Math.max(0, y)) * w + x];
        for (let y = 0; y < h; y++) { c[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; }
      }
      a = c;
    }
    return a;
  }
  /* blur of v inside mask m only: Σ(v·m)/Σ(m) — keeps the surroundings out of the fabric's shading */
  function mblur(v, m, w, h, r) {
    const vm = new Float32Array(v.length); for (let i = 0; i < v.length; i++) vm[i] = v[i] * m[i];
    const A = blur(vm, w, h, r), B = blur(m, w, h, r), out = new Float32Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = B[i] > 1e-3 ? A[i] / B[i] : v[i];
    return out;
  }

  /* ---------- procedural fabric textures (seamless 256² tiles, mean ≈ 1) ---------- */
  const T = 256;
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function vnoise(freq, seed) { // tileable value noise
    const r = rng(seed), g = new Float32Array(freq * freq); for (let i = 0; i < g.length; i++) g[i] = r();
    const out = new Float32Array(T * T);
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const fx = x / T * freq, fy = y / T * freq, x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = g[(y0 % freq) * freq + x0 % freq], b = g[(y0 % freq) * freq + (x0 + 1) % freq], c = g[((y0 + 1) % freq) * freq + x0 % freq], d = g[((y0 + 1) % freq) * freq + (x0 + 1) % freq];
      out[y * T + x] = (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
    }
    return out;
  }
  const norm1 = t => { let s = 0; for (const v of t) s += v; const m = s / t.length; for (let i = 0; i < t.length; i++) t[i] /= m; return t; };
  const TEX = {};
  function tex(name) {
    if (TEX[name]) return TEX[name];
    const t = new Float32Array(T * T), PI2 = Math.PI * 2;
    if (name === "linen") {          // plain weave: warp and weft alternate at every crossing, uneven slub threads
      const sl = vnoise(8, 3), sl2 = vnoise(12, 7), n = vnoise(64, 11), F = 40;
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const i = y * T + x, fx = x / T * F + sl[i] * 0.6, fy = y / T * F + sl2[i] * 0.6;
        const over = ((fx | 0) + (fy | 0)) & 1, px = fx % 1, py = fy % 1;
        const thread = over ? Math.sin(px * Math.PI) : Math.sin(py * Math.PI); // round thread profile
        const slub = 0.06 * (sl[(y * 5 % T) * T + (x * 3 % T)] - .5) * 2;
        t[i] = 0.9 + 0.17 * thread + slub + 0.05 * (n[i] - .5);
      }
    } else if (name === "cotton") {  // fine, even twill
      const n = vnoise(64, 5);
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const i = y * T + x; t[i] = 1 + 0.10 * Math.sin((x + y) / T * PI2 * 48) + 0.05 * (n[i] - .5); }
    } else if (name === "boucle") {  // dense small loops: sharp bumps from two fine noise layers
      const a = vnoise(64, 13), b = vnoise(128, 17), c = vnoise(16, 19);
      for (let i = 0; i < T * T; i++) { const v = Math.max(0, a[i] * 0.6 + b[i] * 0.4 - 0.35) / 0.65; t[i] = 0.84 + 0.36 * Math.pow(v, 0.8) + 0.04 * (c[i] - .5); }
    } else if (name === "chenille") { // soft raised ribs with fuzzy pile
      const n = vnoise(32, 23), f = vnoise(96, 29);
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const i = y * T + x, rib = 0.5 + 0.5 * Math.sin(y / T * PI2 * 18 + n[i] * 2.2); t[i] = 0.86 + 0.26 * rib * rib + 0.08 * (f[i] - .5); }
    } else if (name === "velvet") {  // almost smooth pile, faint crush marks
      const n = vnoise(6, 31), f = vnoise(128, 37);
      for (let i = 0; i < T * T; i++) t[i] = 1 + 0.05 * (n[i] - .5) + 0.03 * (f[i] - .5);
    } else if (name === "leather") { // pebble grain
      const a = vnoise(48, 41), b = vnoise(96, 43);
      for (let i = 0; i < T * T; i++) { const v = Math.abs(a[i] - .5) * 2; t[i] = 1 + 0.07 * (v - .5) + 0.03 * (b[i] - .5); }
    } else if (name === "suede") {   // soft nap, brushed patches
      const n = vnoise(5, 47), f = vnoise(128, 53);
      for (let i = 0; i < T * T; i++) t[i] = 1 + 0.07 * (n[i] - .5) + 0.05 * (f[i] - .5);
    } else t.fill(1);
    return (TEX[name] = norm1(t));
  }

  /* material models
     keep: how much of the photo's own weave stays   amp: strength of the new texture   rep: texture repeats per sofa height
     g: contrast of the large-scale light   sheen: soft highlight lift   spec: glossy highlight   sat: colour saturation */
  const MAT = {
    original: { keep: 1, amp: 0, px: 0, g: 1, sheen: 0, spec: 0, sat: 1 },
    linen:    { keep: 0.2, amp: 1, px: 92, g: 1, sheen: 0, spec: 0, sat: 0.92 },
    cotton:   { keep: 0.3, amp: 0.9, px: 96, g: 1, sheen: 0, spec: 0, sat: 1 },
    boucle:   { keep: 0.08, amp: 1, px: 84, g: 0.9, sheen: 0, spec: 0, sat: 0.88 },
    chenille: { keep: 0.12, amp: 0.5, px: 120, g: 1.08, sheen: 0.22, spec: 0, sat: 1.02 },
    velvet:   { keep: 0.1, amp: 1, px: 320, g: 1.45, sheen: 0.55, spec: 0, sat: 1.12 },
    leather:  { keep: 0.05, amp: 1.4, px: 170, g: 1.18, sheen: 0, spec: 1.1, sat: 0.95 },
    suede:    { keep: 0.06, amp: 1.6, px: 260, g: 0.82, sheen: 0.1, spec: 0, sat: 0.85 }
  };

  /* ---------- scene: everything that depends only on the photo + mask ---------- */
  async function scene(photoUrl, maskUrl, maxW) {
    const [im, mk] = await Promise.all([loadImg(photoUrl), loadImg(maskUrl)]);
    const s = Math.min(1, (maxW || 1400) / Math.max(im.naturalWidth, im.naturalHeight));
    const w = Math.round(im.naturalWidth * s), h = Math.round(im.naturalHeight * s), n = w * h;
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const cx = cv.getContext("2d", { willReadFrequently: true });
    cx.drawImage(im, 0, 0, w, h); const base = cx.getImageData(0, 0, w, h);
    cx.clearRect(0, 0, w, h); cx.drawImage(mk, 0, 0, w, h); const md = cx.getImageData(0, 0, w, h).data;
    const R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n), Y = new Float32Array(n), any = new Float32Array(n);
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    const px = base.data;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      R[i] = md[o] / 255; G[i] = md[o + 1] / 255; B[i] = md[o + 2] / 255;
      const a = Math.max(R[i], G[i], B[i]); any[i] = a;
      Y[i] = lum(lin[px[o]], lin[px[o + 1]], lin[px[o + 2]]) + 1e-4;
      if (a > 0.02) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < x0) return null;
    const scale = Math.max(w, h) / 1000;
    const S1 = mblur(Y, any, w, h, 1.2 * scale), S2 = mblur(Y, any, w, h, 12 * scale);
    // per zone reference brightness (median of the fabric), so colour is matched per piece
    const med = m => { const v = []; for (let i = 0; i < n; i += 3) if (m[i] > 0.6) v.push(S2[i]); v.sort((a, b) => a - b); return v.length ? v[v.length >> 1] : 0.2; };
    const ref = { R: med(R), G: med(G) || med(R), B: med(B) || med(R) };
    // reference brightness per original fabric colour: pieces that touch in the photo can still be different fabrics
    // (a beige sofa next to a brown armchair). Fabric pixels are grouped by their colour (k-means on chromaticity +
    // a little log-brightness), and each group is matched on its own median brightness.
    const rref = new Float32Array(n).fill(ref.R), cl = new Int8Array(n); {
      const lr = new Float32Array(n), lg = new Float32Array(n), lb = new Float32Array(n);
      for (let i = 0, o = 0; i < n; i++, o += 4) { lr[i] = lin[px[o]]; lg[i] = lin[px[o + 1]]; lb[i] = lin[px[o + 2]]; }
      const Br = mblur(lr, any, w, h, 6 * scale), Bg = mblur(lg, any, w, h, 6 * scale), Bb = mblur(lb, any, w, h, 6 * scale);
      const feat = i => { const s = Br[i] + Bg[i] + Bb[i] + 1e-4; return [Br[i] / s * 3, Bb[i] / s * 3, 0.05 * Math.log(S2[i] + 1e-3)]; };
      const idx = []; for (let i = 0; i < n; i += 5) if (Math.min(1, R[i] + G[i]) > 0.6) idx.push(i);
      if (idx.length > 50) {
        const F = idx.map(feat), d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
        let C = [F[0]];
        for (let k = 1; k < 3; k++) { let best = 0, bd = -1; for (let j = 0; j < F.length; j += 7) { const d = Math.min(...C.map(c => d2(F[j], c))); if (d > bd) { bd = d; best = j; } } if (bd > 0.006) C.push(F[best].slice()); }
        let asg = new Int8Array(F.length);
        for (let it = 0; it < 8; it++) {
          for (let j = 0; j < F.length; j++) { let b = 0, bd = 1e9; C.forEach((c, k) => { const d = d2(F[j], c); if (d < bd) { bd = d; b = k; } }); asg[j] = b; }
          C = C.map((c, k) => { const s = [0, 0, 0]; let m = 0; for (let j = 0; j < F.length; j++) if (asg[j] === k) { s[0] += F[j][0]; s[1] += F[j][1]; s[2] += F[j][2]; m++; } return m ? s.map(v => v / m) : c; });
        }
        const meds = C.map((_, k) => { const v = []; for (let j = 0; j < F.length; j++) if (asg[j] === k) v.push(S2[idx[j]]); v.sort((a, b) => a - b); return v.length > 30 ? v[v.length >> 1] : ref.R; });
        const raw = new Float32Array(n);
        for (let i = 0; i < n; i++) { if (any[i] < 0.004) continue; const ft = feat(i); let b = 0, bd = 1e9; C.forEach((c, k) => { const d = d2(ft, c); if (d < bd) { bd = d; b = k; } }); raw[i] = Math.log(meds[b]); cl[i] = b; }
        const sm = mblur(raw, any, w, h, 3 * scale); // soften group borders
        for (let i = 0; i < n; i++) if (any[i] >= 0.004) rref[i] = Math.exp(sm[i]);
      }
    }
    const lab = pieces(R, G, B, w, h, cl);
    return { w, h, base, R, G, B, Y, S1, S2, ref, box: [x0, y0, x1, y1], scale, canvas: cv, lab: lab.lab, nPieces: lab.n, rref };
  }

  /* label connected pieces of fabric (union-find on the solid part of the mask, then grow into the soft edge) */
  function pieces(R, G, B, w, h, cl) {
    const n = w * h, lab = new Int32Array(n).fill(-1), par = [];
    const find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    const solid = i => Math.min(1, R[i] + G[i]) > 0.5 || B[i] > 0.5;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!solid(i)) continue;
      const l = x > 0 && cl[i - 1] === cl[i] ? lab[i - 1] : -1, u = y > 0 && cl[i - w] === cl[i] ? lab[i - w] : -1;
      if (l < 0 && u < 0) { lab[i] = par.length; par.push(par.length); }
      else if (l >= 0 && u >= 0) { const a = find(l), b = find(u); lab[i] = a; if (a !== b) par[b] = a; }
      else lab[i] = l >= 0 ? l : u;
    }
    const size = new Map();
    for (let i = 0; i < n; i++) if (lab[i] >= 0) { const r = find(lab[i]); lab[i] = r; size.set(r, (size.get(r) || 0) + 1); }
    // keep real pieces, renumber 0..k by size
    const keep = [...size.entries()].filter(([, s]) => s > n * 0.002).sort((a, b) => b[1] - a[1]).map(([r]) => r), map = new Map(keep.map((r, k) => [r, k]));
    for (let i = 0; i < n; i++) lab[i] = lab[i] >= 0 && map.has(lab[i]) ? map.get(lab[i]) : -1;
    for (let pass = 0; pass < 6; pass++) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { // grow into soft edges
      const i = y * w + x; if (lab[i] >= 0 || Math.max(R[i], G[i], B[i]) < 0.004) continue;
      const v = lab[i - 1] >= 0 ? lab[i - 1] : lab[i + 1] >= 0 ? lab[i + 1] : lab[i - w] >= 0 ? lab[i - w] : lab[i + w]; if (v >= 0) lab[i] = v;
    }
    return { lab, n: keep.length };
  }
  function pieceAt(sc, fx, fy) { // fx, fy in 0..1; searches a small radius so taps near an edge still hit
    const x0 = Math.round(fx * (sc.w - 1)), y0 = Math.round(fy * (sc.h - 1)), r = Math.round(12 * sc.scale);
    for (let d = 0; d <= r; d += 2) for (let dy = -d; dy <= d; dy += Math.max(1, d)) for (let dx = -d; dx <= d; dx += Math.max(1, d)) {
      const x = x0 + dx, y = y0 + dy; if (x < 0 || y < 0 || x >= sc.w || y >= sc.h) continue;
      const l = sc.lab[y * sc.w + x]; if (l >= 0) return l;
    }
    return -1;
  }

  /* opts: { hex: "#rrggbb" | null, mat: "linen"|…|null, zone: "all"|"body"|"cushions" } */
  function render(sc, opts) {
    const out = new ImageData(new Uint8ClampedArray(sc.base.data), sc.w, sc.h);
    const zone = opts.zone || "all", M = MAT[opts.mat] || MAT.original;
    if (!opts.hex && (!opts.mat || opts.mat === "original")) return out;
    const d = out.data, src = sc.base.data, w = sc.w;
    const [x0, y0, x1, y1] = sc.box, bh = y1 - y0 + 1;
    const tx = M.amp ? tex(opts.mat) : null, tp = (M.px || 100) * sc.scale / T; // tile size in photo pixels
    const tgt = opts.hex ? hexLin(opts.hex) : null;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      const r0 = sc.R[i], g0 = sc.G[i], b0 = sc.B[i];
      // zones are summed (not max) so the soft edges where two zones meet add up to a full cover — no seam lines
      const m = zone === "body" ? r0 : zone === "cushions" ? Math.min(1, g0 + b0) : Math.min(1, r0 + g0);
      if (m < 0.004) continue;
      if (opts.pieces && !opts.pieces.has(sc.lab[i])) continue;
      const ref = b0 > g0 && b0 > r0 ? sc.ref.B : sc.rref[i];
      const o = i * 4;
      // the photo's own colour (albedo) when no new colour is chosen
      let ar, ag, ab;
      if (tgt) { ar = tgt[0]; ag = tgt[1]; ab = tgt[2]; }
      else { const k = 1 / Math.max(1e-4, sc.S1[i]); ar = lin[src[o]] * k * ref; ag = lin[src[o + 1]] * k * ref; ab = lin[src[o + 2]] * k * ref; }
      // bands
      const light = sc.S2[i] / ref, form = sc.S1[i] / sc.S2[i], weave = sc.Y[i] / sc.S1[i];
      let L = Math.pow(light, M.g) * form * Math.pow(weave, M.keep);
      if (tx) { // bilinear sample of the tile
        const fu = x / tp, fv = y / tp, u0 = Math.floor(fu), v0 = Math.floor(fv), du = fu - u0, dv = fv - v0;
        const a0 = (v0 & 255) * T, a1 = ((v0 + 1) & 255) * T, c0 = u0 & 255, c1 = (u0 + 1) & 255;
        const tv = (tx[a0 + c0] * (1 - du) + tx[a0 + c1] * du) * (1 - dv) + (tx[a1 + c0] * (1 - du) + tx[a1 + c1] * du) * dv;
        L *= Math.pow(tv, M.amp);
      }
      // saturation around the target's luminance
      const ly = lum(ar, ag, ab);
      if (M.sat !== 1) { ar = ly + (ar - ly) * M.sat; ag = ly + (ag - ly) * M.sat; ab = ly + (ab - ly) * M.sat; }
      let rr = ar * L, gg = ag * L, bb = ab * L;
      const hl = Math.max(0, light - 0.92);
      if (M.sheen) { const s = M.sheen * Math.min(1, hl * 1.6) * (0.35 + ly); rr += s * (0.6 * ar + 0.4 * ly); gg += s * (0.6 * ag + 0.4 * ly); bb += s * (0.6 * ab + 0.4 * ly); }
      if (M.spec) { const k = Math.min(1, Math.max(0, (light - 1.08) * 2.2) + Math.max(0, form - 1.03) * 5), s = 0.22 * M.spec * k * k * k * (0.4 + ly); rr += s * 0.55; gg += s * 0.55; bb += s * 0.55; }
      // soft shoulder instead of hard clipping, so light colours keep their highlights
      const sh = v => v < 0.82 ? v : 0.82 + 0.18 * (1 - Math.exp(-(v - 0.82) / 0.18));
      const nr = enc(sh(rr)), ng = enc(sh(gg)), nb = enc(sh(bb));
      d[o] = src[o] + (nr - src[o]) * m; d[o + 1] = src[o + 1] + (ng - src[o + 1]) * m; d[o + 2] = src[o + 2] + (nb - src[o + 2]) * m;
    }
    return out;
  }

  window.Fabric = { scene, render, pieceAt, MAT: Object.keys(MAT), loadImg };
})();
