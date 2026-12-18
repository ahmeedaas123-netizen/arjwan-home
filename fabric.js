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

  /* material models
     keep: how much of the photo's own weave stays   amp: strength of the scanned texture (log units)
     px: texture tile size in photo pixels at a 1000px photo
     g: contrast of the large-scale light   sheen: soft highlight lift   spec: glossy highlight   sat: colour saturation */
  const MAT = {
    original: { keep: 1, amp: 0, px: 0, g: 1, sheen: 0, spec: 0, sat: 1 },
    linen:    { keep: 0.15, amp: 0.13, px: 230, g: 1, sheen: 0, spec: 0, sat: 0.92 },
    cotton:   { keep: 0.2, amp: 0.07, px: 150, g: 1, sheen: 0, spec: 0, sat: 1 },
    boucle:   { keep: 0.05, amp: 0.24, px: 95, g: 0.92, sheen: 0, spec: 0, sat: 0.9 },
    chenille: { keep: 0.1, amp: 0.13, px: 140, g: 1.08, sheen: 0.15, spec: 0, sat: 1.02, rim: 0.35 },
    velvet:   { keep: 0.08, amp: 0.10, px: 300, g: 1.3, sheen: 0.35, spec: 0, sat: 1.12, rim: 0.9, nap: 1 },
    leather:  { keep: 0.05, amp: 0.10, px: 220, g: 1.15, sheen: 0, spec: 0.4, sat: 0.95, phong: 0.38, shin: 32 },
    suede:    { keep: 0.06, amp: 0.09, px: 280, g: 0.82, sheen: 0.05, spec: 0, sat: 0.85, rim: 0.3 }
  };
  /* scanned tiles: 512² grayscale, value = 128 + 40·(log detail / its std) */
  const TS = 512, TILES = {}, base = (document.currentScript && document.currentScript.src || "").replace(/[^/]*$/, "");
  function loadTile(name) {
    if (!MAT[name] || !MAT[name].amp) return Promise.resolve(null);
    if (!TILES[name]) TILES[name] = loadImg(base + "tex/" + name + ".jpg").then(im => {
      const c = document.createElement("canvas"); c.width = TS; c.height = TS; const x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(im, 0, 0, TS, TS); const d = x.getImageData(0, 0, TS, TS).data, t = new Float32Array(TS * TS);
      for (let i = 0; i < TS * TS; i++) t[i] = (d[i * 4] - 128) / 40;
      return t;
    }).catch(() => null);
    return TILES[name];
  }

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
      // chromaticity only: shading and the colour of the room light must not split one fabric into two groups
      const feat = i => { const s = Br[i] + Bg[i] + Bb[i] + 1e-4; return [Br[i] / s * 3, Bb[i] / s * 3, 0]; };
      const idx = []; for (let i = 0; i < n; i += 5) if (Math.min(1, R[i] + G[i]) > 0.6) idx.push(i);
      if (idx.length > 50) {
        const F = idx.map(feat), d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
        let C = [F[0]];
        for (let k = 1; k < 3; k++) { let best = 0, bd = -1; for (let j = 0; j < F.length; j += 7) { const d = Math.min(...C.map(c => d2(F[j], c))); if (d > bd) { bd = d; best = j; } } if (bd > 0.06) C.push(F[best].slice()); }
        let asg = new Int8Array(F.length);
        for (let it = 0; it < 8; it++) {
          for (let j = 0; j < F.length; j++) { let b = 0, bd = 1e9; C.forEach((c, k) => { const d = d2(F[j], c); if (d < bd) { bd = d; b = k; } }); asg[j] = b; }
          C = C.map((c, k) => { const s = [0, 0, 0]; let m = 0; for (let j = 0; j < F.length; j++) if (asg[j] === k) { s[0] += F[j][0]; s[1] += F[j][1]; s[2] += F[j][2]; m++; } return m ? s.map(v => v / m) : c; });
        }
        // merge groups that are really the same fabric (centres closer than a clear colour difference)
        // near-neutral groups (white, cream, grey) differ only by the tint of the light falling on them: one fabric
        // (lit areas warm, shade lit by the sky cooler: the two differ along the warm-cool axis r-up/b-down)
        const neutral = c => Math.hypot(c[0] - 1, c[1] - 1) < 0.3;
        const lightOnly = (p, q) => { const dr = p[0] - q[0], db = p[1] - q[1]; return Math.abs(dr + db) / Math.SQRT2 < 0.07; };
        for (let a = 0; a < C.length; a++) for (let b = C.length - 1; b > a; b--) if (d2(C[a], C[b]) < 0.05 || (lightOnly(C[a], C[b]) && (neutral(C[a]) && neutral(C[b]) || Math.hypot(C[a][0] - C[b][0], C[a][1] - C[b][1]) < 0.45))) { for (let j = 0; j < F.length; j++) if (asg[j] === b) asg[j] = a; else if (asg[j] > b) asg[j]--; C.splice(b, 1); }
        const meds = C.map((_, k) => { const v = []; for (let j = 0; j < F.length; j++) if (asg[j] === k) v.push(S2[idx[j]]); v.sort((a, b) => a - b); return v.length > 30 ? v[v.length >> 1] : ref.R; });
        const raw = new Float32Array(n);
        for (let i = 0; i < n; i++) { if (any[i] < 0.004) continue; const ft = feat(i); let b = 0, bd = 1e9; C.forEach((c, k) => { const d = d2(ft, c); if (d < bd) { bd = d; b = k; } }); raw[i] = Math.log(meds[b]); cl[i] = b; }
        const sm = mblur(raw, any, w, h, 3 * scale); // soften group borders
        for (let i = 0; i < n; i++) if (any[i] >= 0.004) rref[i] = Math.exp(sm[i]);
      }
    }
    const lab = pieces(R, G, B, w, h, cl);
    const shape = surface(any, S2, w, h, scale);
    // how bright the fabric gets in this photo: the knee is where ordinary lighting ends and sheen / reflections
    // begin. It is read from the photo itself (90th percentile of the large-scale shading), not a fixed number.
    // sat0: the fabric's own saturation. Reflections are white, so where a coloured fabric loses saturation as it
    // brightens, that part of the brightness is reflection; on a neutral fabric the two can't be told apart.
    const ls = [], ss = [];
    for (let i = 0, o = 0; i < n; i += 3, o += 12) { const mm = Math.min(1, R[i] + G[i]); if (mm < 0.6 || B[i] > R[i]) continue;
      ls.push(S2[i] / rref[i]); const r = lin[base.data[o]], g = lin[base.data[o + 1]], b = lin[base.data[o + 2]], mx = Math.max(r, g, b); ss.push(mx > 1e-3 ? (mx - Math.min(r, g, b)) / mx : 0); }
    ls.sort((a, b) => a - b); ss.sort((a, b) => a - b);
    const q = (v, p) => v.length ? v[Math.min(v.length - 1, (v.length * p) | 0)] : 1;
    const knee = Math.min(1.6, Math.max(1.12, q(ls, 0.9))), sat0 = q(ss, 0.5);
    // the fabric's average colour direction (chromaticity). Each pixel's deviation from it is the photo's own colour
    // variation: warm light near a lamp, cool light from a window, the tones of the yarn. The new colour keeps it.
    let cr = 0, cg = 0, cb = 0, cn = 0;
    for (let i = 0, o = 0; i < n; i += 3, o += 12) { const mm = Math.min(1, R[i] + G[i]); if (mm < 0.6 || B[i] > R[i]) continue;
      const r = lin[base.data[o]], g = lin[base.data[o + 1]], b = lin[base.data[o + 2]], s3 = r + g + b; if (s3 < 0.02) continue; cr += r / s3; cg += g / s3; cb += b / s3; cn++; }
    const chroma0 = cn ? [cr / cn, cg / cn, cb / cn] : [1 / 3, 1 / 3, 1 / 3];
    // local average colour direction of the fabric around each pixel (wide, mask-normalised blur): the deviation from
    // it is fine variation only — yarn tones, light falling across a cushion — never the colour of another fabric
    const fr = new Float32Array(n), fg = new Float32Array(n), fb = new Float32Array(n), fw = new Float32Array(n);
    for (let i = 0, o = 0; i < n; i++, o += 4) { const mm = Math.min(1, R[i] + G[i]); const r = lin[base.data[o]], g = lin[base.data[o + 1]], b = lin[base.data[o + 2]], s3 = r + g + b;
      if (mm < 0.5 || s3 < 0.02) continue; fw[i] = 1; fr[i] = r / s3; fg[i] = g / s3; fb[i] = b / s3; }
    const chR = mblur(fr, fw, w, h, 18 * scale), chG = mblur(fg, fw, w, h, 18 * scale), chB = mblur(fb, fw, w, h, 18 * scale);
    // colour of the room light: grey-world over the brighter, low-saturation non-fabric pixels (walls, ceiling, floor),
    // applied at half strength (the swatch is the colour under neutral light; the photo's light warms or cools it)
    let wr = 0, wg = 0, wb = 0, wn = 0;
    for (let i = 0, o = 0; i < n; i += 7, o += 28) { if (any[i] > 0.01) continue; const r = lin[px[o]], g = lin[px[o + 1]], b = lin[px[o + 2]], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (mx < 0.15 || mx > 0.97 || (mx - mn) / mx > 0.25) continue; wr += r; wg += g; wb += b; wn++; }
    let cast = null;
    if (wn > 200) { const m = (wr + wg + wb) / 3; cast = [wr / m, wg / m, wb / m].map(v => Math.min(1.12, Math.max(0.88, Math.sqrt(v)))); const l0 = lum(...cast); cast = cast.map(v => v / l0); }
    return { cast, w, h, base, R, G, B, Y, S1, S2, ref, box: [x0, y0, x1, y1], scale, canvas: cv, lab: lab.lab, nPieces: lab.n, rref, knee, sat0, chroma0, chR, chG, chB, ...shape };
  }

  /* surface shape from a single photo:
     height = rounded dome from the distance to the piece outline (soft furniture bulges) + relief from the shading,
     normals from the height gradient, and the main light direction fitted to the photo's shading (S2 ≈ a + l·n). */
  function surface(any, S2, w, h, scale) {
    const n = w * h, INF = 1e9, d = new Float32Array(n);
    for (let i = 0; i < n; i++) d[i] = any[i] > 0.5 ? INF : 0;
    const a = 1, b = 1.4142;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!d[i]) continue; let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + a); if (y > 0) { v = Math.min(v, d[i - w] + a); if (x > 0) v = Math.min(v, d[i - w - 1] + b); if (x < w - 1) v = Math.min(v, d[i - w + 1] + b); } d[i] = v; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (!d[i]) continue; let v = d[i];
      if (x < w - 1) v = Math.min(v, d[i + 1] + a); if (y < h - 1) { v = Math.min(v, d[i + w] + a); if (x < w - 1) v = Math.min(v, d[i + w + 1] + b); if (x > 0) v = Math.min(v, d[i + w - 1] + b); } d[i] = v; }
    const R0 = 40 * scale, H = new Float32Array(n);
    let sL = 0, c = 0; for (let i = 0; i < n; i += 4) if (any[i] > 0.5) { sL += Math.log(S2[i] + 1e-3); c++; } const mL = c ? sL / c : 0;
    const D = new Float32Array(n);
    for (let i = 0; i < n; i++) { if (!d[i]) continue; const t = Math.min(1, d[i] / R0); D[i] = R0 * Math.sqrt(t * (2 - t)); H[i] = D[i] + 6 * scale * (Math.log(S2[i] + 1e-3) - mL); }
    const Hd = blur(D, w, h, 6 * scale); // smooth dome only: used to bend the texture, never the noisy shading
    const Hs = blur(H, w, h, 2 * scale), nx = new Float32Array(n), ny = new Float32Array(n), nz = new Float32Array(n).fill(1);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (any[i] < 0.02) continue;
      const gx = (Hs[i + 1] - Hs[i - 1]) / 2, gy = (Hs[i + w] - Hs[i - w]) / 2, k = 1 / Math.sqrt(gx * gx + gy * gy + 1);
      nx[i] = -gx * k; ny[i] = -gy * k; nz[i] = k; }
    // light direction: least squares fit of large-scale shading to the normals
    let A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], r = [0, 0, 0, 0];
    for (let i = 0; i < n; i += 3) { if (any[i] < 0.9) continue; const v = [1, nx[i], ny[i], nz[i]], s = Math.log(S2[i] + 1e-3);
      for (let p = 0; p < 4; p++) { r[p] += v[p] * s; for (let q = 0; q < 4; q++) A[p][q] += v[p] * v[q]; } }
    const sol = solve4(A, r); let L = [sol[1], sol[2], sol[3]]; const ln = Math.hypot(...L) || 1; L = L.map(v => v / ln);
    if (!isFinite(L[0]) || L[2] < 0.15) L = [-0.3, -0.5, 0.81];
    // smooth slope of the dome for texture bending
    const dx = new Float32Array(n), dy = new Float32Array(n);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; dx[i] = (Hd[i + 1] - Hd[i - 1]) / 2; dy[i] = (Hd[i + w] - Hd[i - w]) / 2; }
    return { nx, ny, nz, light: L, Hd, dx, dy };
  }
  function solve4(A, b) { // gaussian elimination with a small ridge
    const M = A.map((row, i) => [...row.map((v, j) => v + (i === j ? 1e-3 : 0)), b[i]]);
    for (let i = 0; i < 4; i++) { let p = i; for (let k = i + 1; k < 4; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]];
      for (let k = i + 1; k < 4; k++) { const f = M[k][i] / M[i][i]; for (let j = i; j < 5; j++) M[k][j] -= f * M[i][j]; } }
    const x = [0, 0, 0, 0]; for (let i = 3; i >= 0; i--) { let s = M[i][4]; for (let j = i + 1; j < 4; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
    return x;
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
    const tx = M.amp ? TILES_READY[opts.mat] || null : null, tp = (M.px || 100) * sc.scale / TS; // photo pixels per tile pixel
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
      const e = 0.012; // linear-light noise floor
      const light = sc.S2[i] / ref, form = (sc.S1[i] + e) / (sc.S2[i] + e), weave = (sc.Y[i] + e) / (sc.S1[i] + e);
      // highlights on the original are partly reflected light (sheen), which does not scale with the fabric's colour.
      // When the new colour is much lighter than the old one (amplification A > 1), compress what is above the base
      // instead of multiplying it, so a dark velvet turned ivory does not become glossy plastic.
      const A = lum(ar, ag, ab) / Math.max(1e-4, ref);
      // diffuse light and reflections, separated. Up to the knee the brightening is room light and is multiplied
      // with the new colour. Above it, only a quarter carries on as light; the rest is treated as reflection.
      const knee = sc.knee, over = light > knee ? light - knee : 0;
      let ld = light > knee ? knee + over * 0.25 : light;
      // reflection share of the excess: how much the original loses saturation there (white light on coloured cloth)
      let sf = 0.3;
      if (over > 0 && sc.sat0 > 0.1) { const r = lin[src[o]], g = lin[src[o + 1]], b = lin[src[o + 2]], mx = Math.max(r, g, b);
        const sp = mx > 1e-3 ? (mx - Math.min(r, g, b)) / mx : 0; sf = Math.min(1, Math.max(0, 1 - sp / sc.sat0)); }
      // added as light of its own (not tinted by the new colour), and never so strong that the highlight stands out
      // more against the new colour than it did against the old one
      const tl = lum(ar, ag, ab), specAbs = Math.min(over * 0.75 * sf * ref, Math.max(0, (light - ld)) * tl);
      // a lighter cloth fills its own creases with bounced light: local shadows (folds, seams) get shallower as the
      // colour gets lighter than the original. Large-scale room light (ld) is left alone.
      const eF = A > 1 ? Math.min(1, Math.max(0.5, 1 - 0.2 * Math.log2(A))) : 1;
      const fm = form < 1 ? Math.pow(form, eF) : form;
      let sh0 = ld * (fm > 1 ? 1 + (fm - 1) * 0.8 : fm);
      if (A > 1.15 && sh0 > 1) { const k = Math.pow(A, -0.6); sh0 = 1 + (sh0 - 1) * k; }
      const wv = A > 1.15 ? (weave > 1 ? 1 + (weave - 1) * Math.pow(A, -0.35) : 1 - (1 - weave) * Math.pow(A, -0.3)) : weave;
      let L = Math.pow(sh0 / fm, M.g) * fm * (tgt ? 1 : Math.pow(wv, M.keep));
      const nz = sc.nz[i];
      if (tx) { // bilinear sample of the tile; coordinates bend over the rounded surface (foreshortening)
        // gentle foreshortening: the texture compresses where the dome slopes away (offset grows with height × slope)
        const fu = (x + 0.35 * sc.Hd[i] * sc.dx[i]) / tp, fv = (y + 0.35 * sc.Hd[i] * sc.dy[i]) / tp, u0 = Math.floor(fu), v0 = Math.floor(fv), du = fu - u0, dv = fv - v0;
        const a0 = (v0 & 511) * TS, a1 = ((v0 + 1) & 511) * TS, c0 = u0 & 511, c1 = (u0 + 1) & 511;
        const tv = (tx[a0 + c0] * (1 - du) + tx[a0 + c1] * du) * (1 - dv) + (tx[a1 + c0] * (1 - du) + tx[a1 + c1] * du) * dv;
        L *= Math.exp(M.amp * tv * (0.45 + 0.55 * nz)); // texture contrast drops where the surface turns away
      }
      if (tgt && sc.cast) { // the colour of the room light: the fabric sits in the same light as the rest of the photo
        ar *= sc.cast[0]; ag *= sc.cast[1]; ab *= sc.cast[2]; }
      // saturation around the target's luminance
      const ly = lum(ar, ag, ab);
      if (M.sat !== 1) { ar = ly + (ar - ly) * M.sat; ag = ly + (ag - ly) * M.sat; ab = ly + (ab - ly) * M.sat; }
      if (M.rim) { const g = 1 - nz; L *= (1 - 0.18 * M.rim) + M.rim * 0.75 * g * g * (M.nap ? 1 + 0.35 * sc.ny[i] : 1); }
      // dark colours: keep the folds readable instead of letting shadows sink into flat black
      if (tl < 0.05 && L < 1) L = Math.pow(L, 0.82);
      // sheen on cloth is partly carried by the dyed fibres: tint the reflection a little with the new colour
      const sr = tgt ? specAbs * (0.6 + 0.4 * ar / Math.max(1e-4, tl)) : specAbs, sg = tgt ? specAbs * (0.6 + 0.4 * ag / Math.max(1e-4, tl)) : specAbs, sb = tgt ? specAbs * (0.6 + 0.4 * ab / Math.max(1e-4, tl)) : specAbs;
      let rr = ar * L + sr, gg = ag * L + sg, bb = ab * L + sb;
      if (tgt) { // fine texture (weave, pile, slubs): keep its visible strength, measured in perceived lightness, so a dark
        // colour does not flatten the cloth and a light one does not turn every fibre shadow into a grey speck
        const yb = lum(rr, gg, bb), pb = Math.cbrt(Math.max(1e-6, yb));
        const dW = Math.cbrt(sc.Y[i]) - Math.cbrt(sc.S1[i]), dF = Math.cbrt(sc.S1[i]) - Math.cbrt(sc.S2[i]);
        // the multiplicative model already carries the folds (form); add back the part of their perceived depth it loses on dark colours
        const fF = Math.max(0, 1 - Math.cbrt(Math.max(1e-6, tl / Math.max(1e-4, ref)))) * 0.6;
        const pn = Math.max(0.02, pb + dW * 0.9 * (0.55 + 0.45 * eF) + dF * fF), k = (pn * pn * pn) / yb;
        rr *= k; gg *= k; bb *= k; }

      if (M.phong) { const l = sc.light, hx = l[0], hy = l[1], hz = l[2] + 1, hn = Math.hypot(hx, hy, hz);
        const nh = Math.max(0, (sc.nx[i] * hx + sc.ny[i] * hy + nz * hz) / hn), s = M.phong * Math.pow(nh, M.shin) * Math.min(1.5, light);
        rr += s * 0.9; gg += s * 0.9; bb += s * 0.9; }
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

  const TILES_READY = {};
  /* call before render when a material is chosen; resolves once its scanned texture is decoded */
  async function ready(name) { const t = await loadTile(name); if (t) TILES_READY[name] = t; return !!t || !MAT[name] || !MAT[name].amp; }
  window.Fabric = { scene, render, pieceAt, ready, MAT: Object.keys(MAT), loadImg };
})();
