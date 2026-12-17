/* Admin tool: mark the fabric areas of a photo (magic wand + brush), save as a mask PNG. */
(function () {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  async function open({ photoUrl, maskUrl, upload, onSaved, wood }) {
    let og = null, ob = null; // wood masks: keep grain direction (G) and material group (B) from the automatic mask
    const R = window.Recolor;
    const m = document.createElement("div"); m.className = "me";
    m.innerHTML = `<style>
      .me{position:fixed;inset:0;background:#191714;z-index:90;display:grid;grid-template-rows:auto minmax(0,1fr) auto;color:#f6f1e9}
      .me .tb{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 12px;background:#24211d}
      .me .tb .btn{min-height:40px;padding:0 14px;font-size:14px;border-color:#5a534b;background:transparent;color:#f6f1e9}
      .me .tb .btn.on{background:#b08d57;border-color:#b08d57}
      .me .tb label{display:flex;align-items:center;gap:6px;font-size:13px}
      .me .tb input[type=range]{width:110px;accent-color:#b08d57}
      .me .mest{position:relative;overflow:hidden;display:grid;place-items:center;padding:10px;touch-action:none;min-height:0}
      .me canvas{display:block;width:100%;height:100%;border-radius:0}
      .me .wrapc{position:relative;line-height:0}
      .me .wrapc canvas+canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
      .me .ft{display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;align-items:center;padding:10px 12px;background:#24211d;font-size:13px}
      .me .hint{color:#c9bfb0}
    </style>
    <div class="tb">
      <button class="btn on" data-t="wand">🪄 عصا سحرية</button><button class="btn" data-t="brush">🖌 فرشاة</button>
      <button class="btn on" data-mode="add">+ إضافة</button><button class="btn" data-mode="sub">− إزالة</button>
      <label>الحساسية<input type="range" id="me_tol" min="3" max="50" value="14"></label>
      <label>حجم الفرشاة<input type="range" id="me_bs" min="4" max="120" value="28"></label>
      <button class="btn" id="me_close">سد الفجوات الصغيرة</button><button class="btn" id="me_undo">↶ تراجع</button><button class="btn" id="me_clr">مسح الكل</button>
      <label>معاينة<input type="color" id="me_pc" value="#4a4a4c"></label><button class="btn" id="me_pv">👁 معاينة اللون</button>
    </div>
    <div class="mest"><div class="wrapc"><canvas id="me_c1"></canvas><canvas id="me_c2"></canvas></div></div>
    <div class="ft"><span class="hint" id="me_hint">جارٍ تحميل الصورة…</span><span style="display:flex;gap:8px"><button class="btn" id="me_cancel" style="background:transparent;color:#f6f1e9;border-color:#5a534b">إلغاء</button><button class="btn gold" id="me_save">حفظ التحديد</button></span></div>`;
    document.body.appendChild(m);
    const $ = s => m.querySelector(s), hint = $("#me_hint");
    const close = () => m.remove();
    $("#me_cancel").onclick = close;

    let im;
    try { im = await R.loadImg(photoUrl); } catch (e) { hint.textContent = "تعذّر تحميل الصورة (قد يمنع الموقع المصدر المعالجة)."; return; }
    const s = Math.min(1, R.MAXW / Math.max(im.naturalWidth, im.naturalHeight));
    const W = Math.round(im.naturalWidth * s), H = Math.round(im.naturalHeight * s), N = W * H;
    const c1 = $("#me_c1"), c2 = $("#me_c2"); c1.width = c2.width = W; c1.height = c2.height = H;
    const x1 = c1.getContext("2d", { willReadFrequently: true }), x2 = c2.getContext("2d");
    x1.drawImage(im, 0, 0, W, H);
    const fit = () => { const st = m.querySelector(".mest"), wr = m.querySelector(".wrapc"); const k = Math.min((st.clientWidth - 20) / W, (st.clientHeight - 20) / H); wr.style.width = Math.floor(W * k) + "px"; wr.style.height = Math.floor(H * k) + "px"; };
    fit(); addEventListener("resize", fit);
    let base; try { base = x1.getImageData(0, 0, W, H); } catch (e) { hint.textContent = "هذه الصورة لا تسمح بالمعالجة (حماية من مصدرها). ارفعها إلى المعرض أولاً."; return; }
    const Ls = new Float32Array(N), As = new Float32Array(N), Bs = new Float32Array(N);
    for (let i = 0, o = 0; i < N; i++, o += 4) { const l = R.rgb2lab(base.data[o], base.data[o + 1], base.data[o + 2]); Ls[i] = l[0]; As[i] = l[1]; Bs[i] = l[2]; }
    let mask = new Uint8Array(N);
    if (maskUrl) {
      try { const mk = await R.loadImg(maskUrl); const t = document.createElement("canvas"); t.width = W; t.height = H; const tx = t.getContext("2d"); tx.drawImage(mk, 0, 0, W, H); const d = tx.getImageData(0, 0, W, H).data; if (wood) { og = new Uint8Array(N); ob = new Uint8Array(N); } for (let i = 0; i < N; i++) { mask[i] = (wood ? d[i * 4] : Math.max(d[i * 4], d[i * 4 + 1])) > 127 ? 255 : 0; if (wood) { og[i] = d[i * 4 + 1]; ob[i] = d[i * 4 + 2]; } } } catch (e) {} // R = sofa, G = cushions in the same fabric (B = decorative, left out); wood: R = wood
    }
    const hist = [];
    const push = () => { hist.push(mask.slice()); if (hist.length > 25) hist.shift(); };
    let tool = "wand", mode = "add", preview = false;
    const ov = x2.createImageData(W, H);
    function draw() {
      if (preview) {
        x2.clearRect(0, 0, W, H);
        const sc = { w: W, h: H, base, m: new Float32Array(N), L: Ls, idx: null, meanL: 0 };
        const idx = []; let sl = 0;
        const fm = feather(mask);
        for (let i = 0; i < N; i++) if (fm[i] > 5) { sc.m[i] = fm[i] / 255; idx.push(i); sl += Ls[i]; }
        sc.idx = Uint32Array.from(idx); sc.meanL = idx.length ? sl / idx.length : 50;
        x1.putImageData(R.render(sc, $("#me_pc").value), 0, 0);
      } else {
        x1.putImageData(base, 0, 0);
        const d = ov.data; for (let i = 0, o = 0; i < N; i++, o += 4) { if (mask[i]) { d[o] = 230; d[o + 1] = 40; d[o + 2] = 90; d[o + 3] = 120; } else d[o + 3] = 0; }
        x2.putImageData(ov, 0, 0);
      }
      const cov = mask.reduce((a, v) => a + (v ? 1 : 0), 0) / N;
      hint.textContent = cov ? `محدد ${(cov * 100).toFixed(1)}٪ من الصورة. حدّد كل أجزاء القماش في كل قطع الطقم، وتجنّب الخشب والمعدن والأرضية.` : "اضغط على القماش بالعصا السحرية، ثم صحّح الحواف بالفرشاة.";
    }
    function feather(src) {
      // 2-pass box blur radius 2 for soft edges
      const r = 2, a = new Float32Array(N), b = new Uint8Array(N);
      for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += src[y * W + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { a[y * W + x] = s / (2 * r + 1); s += src[y * W + Math.min(W - 1, x + r + 1)] - src[y * W + Math.max(0, x - r)]; } }
      for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += a[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { b[y * W + x] = s / (2 * r + 1); s += a[Math.min(H - 1, y + r + 1) * W + x] - a[Math.max(0, y - r) * W + x]; } }
      return b;
    }
    function wand(px, py) {
      const tol = +$("#me_tol").value, seed = py * W + px, sl = Ls[seed], sa = As[seed], sb = Bs[seed];
      const seen = new Uint8Array(N), st = [seed]; seen[seed] = 1; const val = mode === "add" ? 255 : 0;
      const wL = Math.hypot(sa, sb) < 15 ? 1 : 0.5;
      const dist = (i, L, A, B) => Math.sqrt(((Ls[i] - L) * wL) ** 2 + (As[i] - A) ** 2 + (Bs[i] - B) ** 2);
      let cnt = 0;
      while (st.length) {
        const i = st.pop(); mask[i] = val; cnt++;
        const x = i % W, y = (i / W) | 0;
        const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
        for (const j of nb) {
          if (j < 0 || seen[j]) continue; seen[j] = 1;
          if (dist(j, sl, sa, sb) < tol && dist(j, Ls[i], As[i], Bs[i]) < tol * 0.5) st.push(j);
        }
      }
      return cnt;
    }
    function brush(px, py) {
      const r = (+$("#me_bs").value) / 2, val = mode === "add" ? 255 : 0;
      for (let y = Math.max(0, Math.floor(py - r)); y <= Math.min(H - 1, py + r); y++)
        for (let x = Math.max(0, Math.floor(px - r)); x <= Math.min(W - 1, px + r); x++)
          if ((x - px) ** 2 + (y - py) ** 2 <= r * r) mask[y * W + x] = val;
    }
    const pos = e => { const r = c1.getBoundingClientRect(); return [Math.max(0, Math.min(W - 1, Math.round((e.clientX - r.left) / r.width * W))), Math.max(0, Math.min(H - 1, Math.round((e.clientY - r.top) / r.height * H)))]; };
    let down = false;
    c1.addEventListener("pointerdown", e => {
      if (preview) return; e.preventDefault(); c1.setPointerCapture(e.pointerId); const [x, y] = pos(e); push();
      if (tool === "wand") { wand(x, y); draw(); } else { down = true; brush(x, y); draw(); }
    });
    c1.addEventListener("pointermove", e => { if (down) { const [x, y] = pos(e); brush(x, y); draw(); } });
    c1.addEventListener("pointerup", () => down = false);
    m.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { tool = b.dataset.t; m.querySelectorAll("[data-t]").forEach(x => x.classList.toggle("on", x === b)); });
    m.querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { mode = b.dataset.mode; m.querySelectorAll("[data-mode]").forEach(x => x.classList.toggle("on", x === b)); });
    function boxAny(src, r, all) {
      // separable square window: all=false -> dilate (any), all=true -> erode (all)
      const a = new Uint16Array(N), out = new Uint8Array(N), need = all ? (2 * r + 1) : 1;
      for (let y = 0; y < H; y++) { let c = 0; for (let x = -r; x <= r; x++) c += (x >= 0 && x < W && src[y * W + x]) ? 1 : (all && (x < 0 || x >= W) ? 1 : 0); for (let x = 0; x < W; x++) { a[y * W + x] = c; const xo = x - r, xi = x + r + 1; c -= (xo >= 0 ? (src[y * W + xo] ? 1 : 0) : (all ? 1 : 0)); c += (xi < W ? (src[y * W + xi] ? 1 : 0) : (all ? 1 : 0)); } }
      const tmp = new Uint8Array(N); for (let i = 0; i < N; i++) tmp[i] = a[i] >= need ? 1 : 0;
      for (let x = 0; x < W; x++) { let c = 0; for (let y = -r; y <= r; y++) c += (y >= 0 && y < H && tmp[y * W + x]) ? 1 : (all && (y < 0 || y >= H) ? 1 : 0); for (let y = 0; y < H; y++) { out[y * W + x] = c >= need ? 255 : 0; const yo = y - r, yi = y + r + 1; c -= (yo >= 0 ? tmp[yo * W + x] : (all ? 1 : 0)); c += (yi < H ? tmp[yi * W + x] : (all ? 1 : 0)); } }
      return out;
    }
    $("#me_close").onclick = () => { push(); const r = Math.max(2, Math.round(Math.max(W, H) / 400)); mask = boxAny(boxAny(mask, r, false), r, true); draw(); };
    $("#me_undo").onclick = () => { if (hist.length) { mask = hist.pop(); draw(); } };
    $("#me_clr").onclick = () => { push(); mask = new Uint8Array(N); draw(); };
    $("#me_pv").onclick = () => { preview = !preview; $("#me_pv").classList.toggle("on", preview); draw(); };
    $("#me_pc").oninput = () => { if (preview) draw(); };
    $("#me_save").onclick = async () => {
      if (!mask.some(v => v)) { hint.textContent = "لم تحدد أي منطقة قماش بعد."; return; }
      const b = $("#me_save"); b.disabled = true; b.textContent = "جارٍ الحفظ…";
      const fm = feather(mask), t = document.createElement("canvas"); t.width = W; t.height = H;
      const tx = t.getContext("2d"), id = tx.createImageData(W, H);
      for (let i = 0, o = 0; i < N; i++, o += 4) { if (wood) { id.data[o] = fm[i]; id.data[o + 1] = fm[i] ? (og ? og[i] : 0) : 0; id.data[o + 2] = fm[i] ? (ob ? ob[i] : 0) : 0; } else id.data[o] = id.data[o + 1] = id.data[o + 2] = fm[i]; id.data[o + 3] = 255; }
      tx.putImageData(id, 0, 0);
      const blob = await new Promise(r => t.toBlob(r, "image/png"));
      try { const url = await upload(blob); onSaved && onSaved(url); close(); }
      catch (e) { b.disabled = false; b.textContent = "حفظ التحديد"; hint.textContent = "تعذّر الحفظ: " + (e.message || e); }
    };
    draw();
    m._api = { brush: (x, y, sz) => { $("#me_bs").value = sz; brush(x, y); draw(); }, close: () => $("#me_close").click(), wand: (x, y) => { push(); const c = wand(x, y); draw(); return c; }, W, H, mask: () => mask };
    return m;
  }
  window.MaskEditor = { open };
})();
