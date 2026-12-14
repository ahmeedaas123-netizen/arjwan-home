/* Fabric recolor engine — keeps the photo's shading, stitching and texture,
   replaces only hue/saturation (and shifts lightness) inside the fabric mask. */
(function () {
  const MAXW = 1600;
  const toLin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; toLin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  const LUTN = 4096, toSrgb = new Uint8ClampedArray(LUTN + 1);
  for (let i = 0; i <= LUTN; i++) { const c = i / LUTN; toSrgb[i] = Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); }
  const Xn = 0.95047, Zn = 1.08883;
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const fi = t => { const t3 = t * t * t; return t3 > 0.008856 ? t3 : (t - 16 / 116) / 7.787; };

  function rgb2lab(r, g, b) {
    const R = toLin[r], G = toLin[g], B = toLin[b];
    const x = f((R * 0.4124 + G * 0.3576 + B * 0.1805) / Xn), y = f(R * 0.2126 + G * 0.7152 + B * 0.0722), z = f((R * 0.0193 + G * 0.1192 + B * 0.9505) / Zn);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  function lab2rgb(L, a, b, out, o) {
    const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
    const X = fi(fx) * Xn, Y = fi(fy), Z = fi(fz) * Zn;
    let R = X * 3.2406 - Y * 1.5372 - Z * 0.4986, G = -X * 0.9689 + Y * 1.8758 + Z * 0.0415, B = X * 0.0557 - Y * 0.2040 + Z * 1.0570;
    out[o] = toSrgb[Math.round(Math.min(1, Math.max(0, R)) * LUTN)];
    out[o + 1] = toSrgb[Math.round(Math.min(1, Math.max(0, G)) * LUTN)];
    out[o + 2] = toSrgb[Math.round(Math.min(1, Math.max(0, B)) * LUTN)];
  }
  const hex2rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

  function loadImg(src) {
    return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = "anonymous"; im.decoding = "async"; im.onload = () => res(im); im.onerror = () => rej(new Error("تعذّر تحميل الصورة")); im.src = src; });
  }

  /* Build a recolorable scene from a photo URL + mask URL (white = fabric). */
  async function scene(photoUrl, maskUrl) {
    const [im, mk] = await Promise.all([loadImg(photoUrl), loadImg(maskUrl)]);
    const s = Math.min(1, MAXW / Math.max(im.naturalWidth, im.naturalHeight));
    const w = Math.round(im.naturalWidth * s), h = Math.round(im.naturalHeight * s);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const cx = cv.getContext("2d", { willReadFrequently: true });
    cx.drawImage(im, 0, 0, w, h); const base = cx.getImageData(0, 0, w, h);
    cx.clearRect(0, 0, w, h); cx.drawImage(mk, 0, 0, w, h); const md = cx.getImageData(0, 0, w, h).data;
    const n = w * h, m = new Float32Array(n), L = new Float32Array(n);
    const idx = []; let sumL = 0, sumW = 0, sa = 0, sb = 0;
    const px = base.data;
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const v = md[o] / 255 * (md[o + 3] / 255);
      if (v > 0.02) {
        m[i] = v; idx.push(i);
        const lab = rgb2lab(px[o], px[o + 1], px[o + 2]); L[i] = lab[0];
        sumL += lab[0] * v; sumW += v; sa += lab[1] * v; sb += lab[2] * v;
      }
    }
    // robust spread of lightness (for contrast preservation)
    const meanL = sumW ? sumL / sumW : 50;
    return { w, h, base, m, L, idx: Uint32Array.from(idx), meanL, meanA: sumW ? sa / sumW : 0, meanB: sumW ? sb / sumW : 0, coverage: idx.length / n, canvas: cv };
  }

  /* Render scene with target fabric color (#rrggbb). Returns ImageData. */
  function render(sc, hex) {
    const out = new ImageData(new Uint8ClampedArray(sc.base.data), sc.w, sc.h);
    if (!hex) return out;
    const [tr, tg, tb] = hex2rgb(hex); const [Lt, at, bt] = rgb2lab(tr, tg, tb);
    // keep shading: scale lightness deviations; darker targets compress highlights a bit
    const k = Math.max(0.55, Math.min(1.15, (Lt + 12) / (sc.meanL + 12)));
    const d = out.data, src = sc.base.data, tmp = new Uint8ClampedArray(3);
    for (let j = 0; j < sc.idx.length; j++) {
      const i = sc.idx[j], o = i * 4, mv = sc.m[i];
      let Ln = Lt + (sc.L[i] - sc.meanL) * k;
      Ln = Ln < 0 ? 0 : Ln > 100 ? 100 : Ln;
      // fade chroma in deep shadows/highlights so they stay natural
      const cf = Math.max(0.35, 1 - Math.abs(Ln - Lt) / 70);
      lab2rgb(Ln, at * cf, bt * cf, tmp, 0);
      d[o] = src[o] + (tmp[0] - src[o]) * mv;
      d[o + 1] = src[o + 1] + (tmp[1] - src[o + 1]) * mv;
      d[o + 2] = src[o + 2] + (tmp[2] - src[o + 2]) * mv;
    }
    return out;
  }

  /* Average color of a swatch image (center 60%), as #rrggbb */
  async function swatchColor(url) {
    const im = await loadImg(url); const cv = document.createElement("canvas"); const S = 64; cv.width = S; cv.height = S;
    const cx = cv.getContext("2d", { willReadFrequently: true });
    const w = im.naturalWidth, h = im.naturalHeight;
    cx.drawImage(im, w * 0.2, h * 0.2, w * 0.6, h * 0.6, 0, 0, S, S);
    const d = cx.getImageData(0, 0, S, S).data; let r = 0, g = 0, b = 0; const n = S * S;
    // average in linear light
    for (let o = 0; o < d.length; o += 4) { r += toLin[d[o]]; g += toLin[d[o + 1]]; b += toLin[d[o + 2]]; }
    const c = v => toSrgb[Math.round(Math.min(1, v / n) * LUTN)].toString(16).padStart(2, "0");
    return "#" + c(r) + c(g) + c(b);
  }

  window.Recolor = { scene, render, swatchColor, loadImg, rgb2lab, MAXW };
})();
