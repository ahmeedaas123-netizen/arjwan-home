{
const C = window.ARJ, sb = C.sb, esc = C.esc, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = $("#root");
const A = { tab: "products", cats: [], prods: [], cols: [], fabs: [], links: [], settings: {} };

/* ---------- helpers ---------- */
function dialog(html, onMount) {
  const m = document.createElement("div"); m.className = "modal"; m.innerHTML = `<div class="box">${html}</div>`;
  document.body.appendChild(m); const close = () => m.remove();
  m.addEventListener("click", e => { if (e.target === m) close(); });
  onMount && onMount(m, close); return { m, close };
}
function confirmBox(msg, yes = "تأكيد", danger = true) {
  return new Promise(res => dialog(`<h3>${esc(msg)}</h3><div class="row" style="margin-top:16px;justify-content:flex-end"><button class="btn ghost" data-n>إلغاء</button><button class="btn ${danger ? "" : "gold"}" data-y style="${danger ? "background:var(--bad);border-color:var(--bad)" : ""}">${esc(yes)}</button></div>`,
    (m, close) => { $("[data-n]", m).onclick = () => { close(); res(false); }; $("[data-y]", m).onclick = () => { close(); res(true); }; }));
}
const fail = (e, msg) => { console.error(e); C.toast(msg || ("حدث خطأ: " + (e.message || e)), true); };
const slugify = s => (s || "").trim().toLowerCase().replace(/[^\w؀-ۿ]+/g, "-").replace(/^-|-$/g, "") || "cat-" + Date.now().toString(36);

async function compress(file, max = 2400) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("ملف صورة غير مدعوم");
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  const blob = await new Promise(r => cv.toBlob(r, "image/webp", 0.9));
  return blob && blob.type === "image/webp" ? blob : await new Promise(r => cv.toBlob(r, "image/jpeg", 0.9));
}
async function upload(file, folder = "models") {
  const blob = await compress(file);
  const ext = blob.type === "image/webp" ? "webp" : "jpg";
  const path = `${folder}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from(C.bucket).upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) throw error;
  return sb.storage.from(C.bucket).getPublicUrl(path).data.publicUrl;
}

/* ---------- auth ---------- */
async function start() {
  const { data } = await sb.auth.getSession();
  if (!data.session) return login();
  const { data: ok } = await sb.rpc("is_admin");
  if (!ok) { await sb.auth.signOut(); return login("هذا الحساب ليس لديه صلاحية الإدارة."); }
  await loadAll(); shell();
}
function login(msg) {
  root.innerHTML = `<div class="login"><form id="lf">
    <div><b style="font-family:var(--f-d);letter-spacing:.14em;font-size:22px;direction:ltr;display:block">ARJWAN HOME</b><div class="muted">لوحة إدارة الكتالوج</div></div>
    <label class="f">البريد الإلكتروني<input class="in" name="email" type="email" required dir="ltr" autocomplete="username"></label>
    <label class="f">كلمة المرور<input class="in" name="password" type="password" required dir="ltr" autocomplete="current-password"></label>
    <div class="err" id="le">${esc(msg || "")}</div>
    <button class="btn gold" type="submit">دخول</button></form></div>`;
  $("#lf").onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const b = $("button", e.target); b.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: f.email.trim(), password: f.password });
    b.disabled = false;
    if (error) { $("#le").textContent = "بيانات الدخول غير صحيحة"; return; }
    start();
  };
}

async function uploadVideo(file) {
  if (file.size > 50 * 1024 * 1024) throw new Error("حجم الفيديو أكبر من 50 ميجا — اختصره أو صغّره ثم أعد المحاولة");
  const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp4";
  const path = `videos/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from(C.bucket).upload(path, file, { contentType: file.type || "video/mp4", cacheControl: "31536000" });
  if (error) throw error;
  const url = sb.storage.from(C.bucket).getPublicUrl(path).data.publicUrl;
  let poster = "";
  try { poster = await uploadBlob(await videoPoster(file), "videos"); } catch (e) { console.warn(e); }
  return { url, poster };
}
function videoPoster(file) {
  return new Promise((ok, bad) => {
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = URL.createObjectURL(file);
    v.onloadeddata = () => { v.currentTime = Math.min(1.2, (v.duration || 2) / 3); };
    v.onseeked = () => { const c = document.createElement("canvas"), s = Math.min(1, 1600 / v.videoWidth); c.width = v.videoWidth * s; c.height = v.videoHeight * s; c.getContext("2d").drawImage(v, 0, 0, c.width, c.height); c.toBlob(b => { URL.revokeObjectURL(v.src); b ? ok(b) : bad(new Error("poster")); }, "image/jpeg", 0.85); };
    v.onerror = () => bad(new Error("video"));
  });
}
async function uploadBlob(blob, folder) {
  const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
  const path = `${folder}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await sb.storage.from(C.bucket).upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) throw error;
  return sb.storage.from(C.bucket).getPublicUrl(path).data.publicUrl;
}

/* ---------- data ---------- */
async function loadAll() {
  const [c, p, s, fc, fb, pc] = await Promise.all([
    sb.from("categories").select("*").order("sort"),
    sb.from("products").select("*").order("sort").order("created_at"),
    sb.from("settings").select("*"),
    sb.from("fabric_collections").select("*").order("sort"),
    sb.from("fabrics").select("*").order("sort").order("code"),
    sb.from("product_collections").select("*")
  ]);
  const er = [c, p, s, fc, fb, pc].find(x => x.error); if (er) return fail(er.error, "تعذّر تحميل البيانات");
  A.cats = c.data; A.prods = p.data; A.cols = fc.data; A.fabs = fb.data; A.links = pc.data;
  A.settings = {}; (s.data || []).forEach(r => A.settings[r.key] = r.value);
  try { sessionStorage.removeItem("arj_data2"); } catch (e) {}
}
function shell() {
  const pend = A.prods.filter(p => p.source === "web" && !p.approved).length;
  root.innerHTML = `<div class="bar"><div class="wrap"><b>ARJWAN HOME</b><a class="btn sm" href="./" target="_blank">عرض المعرض</a><button class="btn sm" id="out">خروج</button></div></div>
  <div class="wrap"><div class="tabs">${[["products", `التصاميم (${A.prods.length})`], ["fabrics", `الأقمشة (${A.fabs.length})`], ["review", `مراجعة صور الإنترنت${pend ? ` (${pend})` : ""}`], ["cats", "الأقسام"], ["settings", "الإعدادات"]].map(([k, l]) => `<button data-tab="${k}" class="${A.tab === k ? "on" : ""}">${l}</button>`).join("")}</div><div id="pane"></div></div>`;
  $("#out").onclick = async () => { await sb.auth.signOut(); login(); };
  $$("[data-tab]").forEach(b => b.onclick = () => { A.tab = b.dataset.tab; shell(); });
  ({ products, fabrics, review, cats, settings })[A.tab]();
}
const colName = id => (A.cols.find(c => c.id === id) || {}).name || "";

/* ---------- products ---------- */
let pf = { q: "", cat: "", vis: "" };
function products() {
  $("#pane").innerHTML = `<div class="panel">
    <div class="tools"><input class="in" id="pq" placeholder="بحث بالاسم أو الرقم" value="${esc(pf.q)}">
      <select class="in" id="pc"><option value="">كل الأقسام</option>${A.cats.map(c => `<option value="${c.id}" ${pf.cat == c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}<option value="none" ${pf.cat === "none" ? "selected" : ""}>بدون قسم</option></select>
      <select class="in" id="pv"><option value="">الكل</option><option value="own" ${pf.vis === "own" ? "selected" : ""}>صور المعرض</option><option value="web" ${pf.vis === "web" ? "selected" : ""}>صور الإنترنت</option><option value="0" ${pf.vis === "0" ? "selected" : ""}>المخفية</option><option value="nomask" ${pf.vis === "nomask" ? "selected" : ""}>غير مجهّزة للأقمشة</option></select>
      <button class="btn gold" id="add">+ تصميم جديد</button></div>
    <div class="plist" id="pl"></div></div>`;
  const draw = () => {
    pf = { q: $("#pq").value.trim().toLowerCase(), cat: $("#pc").value, vis: $("#pv").value };
    const list = A.prods.filter(p => (!pf.q || (p.name + " " + p.code).toLowerCase().includes(pf.q)) && (!pf.cat || (pf.cat === "none" ? !p.category_id : p.category_id == pf.cat))
      && (!pf.vis || (pf.vis === "0" ? !p.visible : pf.vis === "nomask" ? !(p.images || []).some(i => i.mask || i.wmask) : p.source === pf.vis)));
    $("#pl").innerHTML = list.length ? list.map(p => {
      const cat = A.cats.find(c => c.id === p.category_id), u = p.images && p.images[0] && p.images[0].url, mk = (p.images || []).filter(i => i.mask || i.wmask).length;
      return `<div class="pr ${p.visible ? "" : "hid"}">${u ? `<img src="${esc(C.img(u, 200))}" alt="" loading="lazy">` : '<div class="noimg"></div>'}
        <div><b>${esc(p.name)}</b> <span class="muted" dir="ltr">${esc(p.code)}</span><div class="row" style="gap:6px;margin-top:4px">
        <span class="chip">${esc(cat ? cat.name : "بدون قسم")}</span>${p.visible ? "" : '<span class="chip dark">مخفي</span>'}${p.source === "web" ? `<span class="chip">${p.approved ? "إنترنت ✓ معتمد" : "إنترنت — بانتظار المراجعة"}</span>` : ""}
        <span class="chip ${mk ? "gold" : ""}">${mk ? `🎨 جاهز للأقمشة (${mk})` : "غير مجهّز للأقمشة"}</span><span class="muted">👁 ${p.views}</span></div></div>
        <div class="acts"><button class="btn ghost sm" data-up="${p.id}" aria-label="تقديم">▲</button><button class="btn ghost sm" data-dn="${p.id}" aria-label="تأخير">▼</button>
        <button class="btn ghost sm" data-vis="${p.id}">${p.visible ? "إخفاء" : "إظهار"}</button><button class="btn sm" data-ed="${p.id}">تعديل</button><button class="btn ghost sm" data-rm="${p.id}" style="color:var(--bad)">حذف</button></div></div>`;
    }).join("") : '<div class="muted" style="padding:20px;text-align:center">لا توجد تصاميم</div>';
  };
  let t; $("#pq").oninput = () => { clearTimeout(t); t = setTimeout(draw, 150); }; $("#pc").onchange = draw; $("#pv").onchange = draw;
  $("#add").onclick = () => editor(null);
  $("#pl").onclick = async e => {
    const b = e.target.closest("button"); if (!b) return;
    const id = b.dataset.ed || b.dataset.vis || b.dataset.rm || b.dataset.up || b.dataset.dn; const p = A.prods.find(x => x.id === id); if (!p) return;
    if (b.dataset.ed) editor(p);
    if (b.dataset.vis) { const { error } = await sb.from("products").update({ visible: !p.visible }).eq("id", id); if (error) return fail(error); p.visible = !p.visible; draw(); }
    if (b.dataset.rm) { if (!(await confirmBox(`حذف التصميم «${p.name}» نهائياً؟`, "حذف"))) return; const { error } = await sb.from("products").delete().eq("id", id); if (error) return fail(error); A.prods = A.prods.filter(x => x.id !== id); draw(); C.toast("تم الحذف"); }
    if (b.dataset.up || b.dataset.dn) await move(p, b.dataset.up ? -1 : 1, draw);
  };
  draw();
}
async function move(p, dir, draw) {
  A.prods.sort((a, b) => a.sort - b.sort || new Date(a.created_at) - new Date(b.created_at));
  const i = A.prods.indexOf(p), j = i + dir; if (j < 0 || j >= A.prods.length) return;
  [A.prods[i], A.prods[j]] = [A.prods[j], A.prods[i]];
  const ch = []; A.prods.forEach((x, k) => { if (x.sort !== k + 1) { x.sort = k + 1; ch.push(x); } });
  const res = await Promise.all(ch.map(x => sb.from("products").update({ sort: x.sort }).eq("id", x.id)));
  const er = res.find(r => r.error); if (er) return fail(er.error); draw();
}
function nextCode() { const n = Math.max(0, ...A.prods.map(p => +(/^AH-(\d+)$/.exec(p.code) || [0, 0])[1])); return "AH-" + String(n + 1).padStart(3, "0"); }
function editor(p) {
  const isNew = !p;
  const isBed = () => { const sel = document.querySelector('[name="category_id"]'), id = sel && sel.value ? +sel.value : d.category_id; return (A.cats.find(c => c.id === id) || {}).section === "bedroom"; };
  const d = p ? JSON.parse(JSON.stringify(p)) : { code: nextCode(), name: "", category_id: A.cats[0] && A.cats[0].id, description: "", tone: "", is_new: true, featured: false, visible: true, source: "own", approved: true, images: [], videos: [], sort: Math.max(0, ...A.prods.map(x => x.sort)) + 1 };
  if (!Array.isArray(d.videos)) d.videos = [];
  const linked = new Set(p ? A.links.filter(l => l.product_id === p.id).map(l => l.collection_id) : []);
  const { m, close } = dialog(`<h3>${isNew ? "تصميم جديد" : "تعديل التصميم"}</h3>
    <form class="ed" id="ef" novalidate>
      <label class="f">رقم الموديل *<input class="in" name="code" required maxlength="30" dir="ltr" value="${esc(d.code)}"></label>
      <label class="f">الاسم *<input class="in" name="name" required maxlength="120" value="${esc(d.name)}"></label>
      <label class="f">القسم<select class="in" name="category_id"><option value="">بدون قسم</option>${A.cats.map(c => `<option value="${c.id}" ${d.category_id === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
      <label class="f">اللون الأصلي (وصف)<input class="in" name="tone" maxlength="40" value="${esc(d.tone || "")}" placeholder="مثل: بيج"></label>
      <label class="f full">وصف مختصر<textarea class="in" name="description" maxlength="1000">${esc(d.description || "")}</textarea></label>
      <label class="f full">مميزات التصميم <span class="muted">(كل سطر ميزة — مثل: الشكل: زاوية L بشيزلونج)</span><textarea class="in" name="highlights" maxlength="800" placeholder="الشكل: …&#10;اللمسات: …&#10;يناسب: …">${esc((d.highlights || []).join("\n"))}</textarea></label>
      <label class="f full">الخامات والتفاصيل <span class="muted">(تظهر في صفحة التصميم)</span><textarea class="in" name="materials" maxlength="600" placeholder="مثل: هيكل خشب زان، إسفنج عالي الكثافة، أرجل خشب طبيعي">${esc(d.materials || "")}</textarea></label>
      <label class="f">القماش<input class="in" name="fabric" maxlength="120" value="${esc(d.fabric || "")}" placeholder="مثل: كتان، مخمل، بوكليه"></label>
      <label class="f">المقاسات<input class="in" name="sizes" maxlength="200" value="${esc(d.sizes || "")}" placeholder="مثل: الكنبة 3 م × 90 سم"></label>
      <label class="f">مصدر الصور<select class="in" name="source"><option value="own" ${d.source === "own" ? "selected" : ""}>صور المعرض</option><option value="web" ${d.source === "web" ? "selected" : ""}>صورة من الإنترنت (توضيحية)</option></select></label>
      <label class="f">الترتيب<input class="in" name="sort" type="number" step="1" value="${d.sort}"></label>
      <div class="full checks">
        <label><input type="checkbox" name="visible" ${d.visible ? "checked" : ""}> ظاهر في المعرض</label>
        <label><input type="checkbox" name="approved" ${d.approved ? "checked" : ""}> معتمد للعرض</label>
        <label><input type="checkbox" name="is_new" ${d.is_new ? "checked" : ""}> جديد</label>
        <label><input type="checkbox" name="featured" ${d.featured ? "checked" : ""}> من المختارات</label>
      </div>
      <div class="full"><div class="f" style="margin-bottom:6px">مجموعات الأقمشة المتاحة لهذا التصميم <span class="muted">(إن لم تختر شيئاً تظهر كل المجموعات)</span></div>
        <div class="checks">${A.cols.map(c => `<label><input type="checkbox" name="col" value="${c.id}" ${linked.has(c.id) ? "checked" : ""}> ${esc(c.name)}</label>`).join("") || '<span class="muted">لا توجد مجموعات أقمشة بعد</span>'}</div></div>
      <div class="full"><div class="f" style="margin-bottom:8px">الصور (الأولى هي الرئيسية — اضغط 🎨 لتحديد مناطق القماش في الصورة)</div><div class="imgs" id="ims"></div>
        <div class="drop" id="drop" style="margin-top:10px">اسحب الصور هنا أو اضغط لاختيارها (تُحفظ بجودة عالية)<input type="file" id="fi" accept="image/*" multiple hidden></div>
        <div class="row" style="margin-top:8px"><input class="in" id="iu" placeholder="أو الصق رابط صورة https://…" dir="ltr" style="flex:1"><button type="button" class="btn ghost sm" id="iadd">إضافة الرابط</button></div></div>
      <div class="full"><div class="f" style="margin-bottom:8px">الفيديوهات <span class="muted">(تظهر أول شي في صفحة التصميم — يفضَّل أقل من 30 ثانية و50 ميجا)</span></div><div class="imgs" id="vds"></div>
        <label class="btn ghost sm" style="margin-top:8px">+ إضافة فيديو<input type="file" id="vf" accept="video/mp4,video/quicktime,video/webm" multiple hidden></label> <span class="muted" id="vst"></span></div>
      <div class="err full" id="ee"></div>
      <div class="full row" style="justify-content:flex-end"><button type="button" class="btn ghost" id="ec">إلغاء</button><button class="btn gold" type="submit" id="es">حفظ</button></div>
    </form>`);
  $(".box", m).classList.add("lg");
  const drawImgs = () => {
    const wd = isBed(), mkx = im => wd ? im.wmask : im.mask, fx = im => wd ? im.wfxr : im.fxr;
    $("#ims", m).innerHTML = d.images.map((im, i) => `<div class="im"><img src="${esc(C.img(im.url, 300))}" alt="">${i === 0 ? '<span class="chip gold first">رئيسية</span>' : ""}${mkx(im) ? `<span class="chip dark" style="position:absolute;top:4px;inset-inline-end:4px">${wd ? "🪵" : "🎨"} جاهزة</span>` : fx(im) ? `<span class="chip" title="${esc(fx(im))}" style="position:absolute;top:4px;inset-inline-end:4px;background:#a3302f;color:#fff">✕ ${esc(fx(im).slice(0, 26))}</span>` : ""}<div class="c">
      <button type="button" data-l="${i}" aria-label="تقديم">→</button><button type="button" data-k="${i}" aria-label="تحديد القماش" title="تحديد مناطق القماش">🎨</button><button type="button" data-r="${i}" aria-label="تأخير">←</button><button type="button" data-x="${i}" aria-label="حذف">✕</button></div></div>`).join("") || '<div class="muted">لا توجد صور بعد</div>';
  };
  drawImgs();
  const drawVids = () => { $("#vds", m).innerHTML = d.videos.map((v, i) => `<div class="im"><video src="${esc(v.url)}" ${v.poster ? `poster="${esc(v.poster)}"` : ""} muted playsinline preload="metadata" style="width:100%;height:100%;object-fit:cover"></video><div class="c"><button type="button" data-vx="${i}" aria-label="حذف الفيديو">✕</button></div></div>`).join("") || '<div class="muted">لا توجد فيديوهات</div>'; };
  drawVids();
  $("#vds", m).onclick = e => { const b = e.target.closest("[data-vx]"); if (b) { d.videos.splice(+b.dataset.vx, 1); drawVids(); } };
  $("#vf", m).onchange = async e => { const fs = [...e.target.files]; let k = 0; for (const f of fs) { $("#vst", m).textContent = `جارٍ رفع الفيديو ${++k}/${fs.length}…`; try { d.videos.push(await uploadVideo(f)); drawVids(); } catch (er) { fail(er, er.message || "تعذّر رفع الفيديو"); } } $("#vst", m).textContent = ""; e.target.value = ""; };
  $("#ims", m).onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    const sw = (i, j) => { if (j < 0 || j >= d.images.length) return; [d.images[i], d.images[j]] = [d.images[j], d.images[i]]; };
    if (b.dataset.l) sw(+b.dataset.l, +b.dataset.l - 1); if (b.dataset.r) sw(+b.dataset.r, +b.dataset.r + 1); if (b.dataset.x) d.images.splice(+b.dataset.x, 1);
    if (b.dataset.k) {
      const im = d.images[+b.dataset.k];
      if (isBed()) window.MaskEditor.open({ wood: true, photoUrl: C.img(im.url, 1600), maskUrl: im.wmask, upload: blob => uploadBlob(blob, "masks"), onSaved: url => { im.wmask = url; delete im.wfxr; drawImgs(); C.toast("حُفظ تحديد الخشب — اضغط «حفظ» لحفظ التصميم"); } });
      else window.MaskEditor.open({ photoUrl: C.img(im.url, 1600), maskUrl: im.mask, upload: blob => uploadBlob(blob, "masks"), onSaved: url => { im.mask = url; drawImgs(); C.toast("حُفظ تحديد القماش — اضغط «حفظ» لحفظ التصميم"); } });
      return;
    }
    drawImgs();
  };
  const addFiles = async files => {
    const dz = $("#drop", m); const n = files.length; let k = 0;
    for (const f of files) { if (!f.type.startsWith("image/")) continue; dz.firstChild.textContent = `جارٍ رفع الصور… ${++k}/${n}`; try { d.images.push({ url: await upload(f), source: "upload" }); drawImgs(); } catch (e) { fail(e, "تعذّر رفع صورة: " + (e.message || "")); } }
    dz.firstChild.textContent = "اسحب الصور هنا أو اضغط لاختيارها (تُحفظ بجودة عالية)";
  };
  $("#fi", m).onchange = e => addFiles([...e.target.files]);
  const dz = $("#drop", m);
  dz.onclick = e => { if (e.target === dz) $("#fi", m).click(); };
  dz.ondragover = e => { e.preventDefault(); dz.classList.add("over"); }; dz.ondragleave = () => dz.classList.remove("over");
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove("over"); addFiles([...e.dataTransfer.files]); };
  $("#iadd", m).onclick = () => { const u = $("#iu", m).value.trim(); if (!/^https:\/\//.test(u)) return C.toast("الرابط يجب أن يبدأ بـ https://", true); d.images.push({ url: u, source: "url" }); $("#iu", m).value = ""; drawImgs(); };
  $("#ec", m).onclick = close;
  $("#ef", m).onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), g = k => (f.get(k) || "").toString().trim();
    const row = { code: g("code").toUpperCase(), name: g("name"), category_id: g("category_id") ? +g("category_id") : null, tone: g("tone") || null, description: g("description") || null, materials: g("materials") || null, highlights: g("highlights").split("\n").map(x => x.trim()).filter(Boolean), fabric: g("fabric") || null, sizes: g("sizes") || null,
      source: g("source"), sort: +g("sort") || 0, visible: !!f.get("visible"), approved: !!f.get("approved"), is_new: !!f.get("is_new"), featured: !!f.get("featured"), illustrative: g("source") === "web", images: d.images.length || !d.videos.length ? d.images : [{ url: d.videos[0].poster, source: "own", poster: true }].filter(x => x.url), videos: d.videos };
    const ee = $("#ee", m);
    if (!row.code || !row.name) { ee.textContent = "رقم الموديل واسمه مطلوبان"; return; }
    if (row.visible && !row.images.length) { ee.textContent = "أضف صورة واحدة على الأقل قبل إظهار التصميم"; return; }
    const b = $("#es", m); b.disabled = true; b.textContent = "جارٍ الحفظ…";
    const { data, error } = await (isNew ? sb.from("products").insert(row).select().single() : sb.from("products").update(row).eq("id", p.id).select().single());
    if (error) { b.disabled = false; b.textContent = "حفظ"; ee.textContent = error.code === "23505" ? "رقم الموديل مستخدم لتصميم آخر" : "تعذّر الحفظ: " + error.message; return; }
    const want = f.getAll("col").map(Number);
    await sb.from("product_collections").delete().eq("product_id", data.id);
    if (want.length) { const r2 = await sb.from("product_collections").insert(want.map(c => ({ product_id: data.id, collection_id: c }))); if (r2.error) fail(r2.error); }
    A.links = A.links.filter(l => l.product_id !== data.id).concat(want.map(c => ({ product_id: data.id, collection_id: c })));
    if (isNew) A.prods.push(data); else Object.assign(p, data);
    A.prods.sort((a, b) => a.sort - b.sort); close(); C.toast("تم الحفظ ✓"); products();
  };
}

/* ---------- fabrics ---------- */
let fcSel = null;
function fabrics() {
  if (!fcSel || !A.cols.some(c => c.id === fcSel)) fcSel = A.cols[0] && A.cols[0].id;
  const col = A.cols.find(c => c.id === fcSel), list = A.fabs.filter(f => f.collection_id === fcSel);
  $("#pane").innerHTML = `<div class="panel">
    <div class="row" style="margin-bottom:12px"><b style="margin-inline-end:auto">مجموعات الأقمشة (الكتالوجات)</b><button class="btn gold sm" id="ncol">+ مجموعة جديدة</button></div>
    <div class="tabs" style="padding-top:0">${A.cols.map(c => `<button data-c="${c.id}" class="${c.id === fcSel ? "on" : ""}">${esc(c.name)} (${A.fabs.filter(f => f.collection_id === c.id).length})${c.visible ? "" : " — مخفية"}</button>`).join("") || '<span class="muted">أضف أول مجموعة أقمشة (مثلاً اسم الكتالوج أو الشركة).</span>'}</div>
    ${col ? `<div class="row" style="margin:6px 0 14px"><span class="muted" style="margin-inline-end:auto">${esc(col.supplier || "")}</span><button class="btn ghost sm" id="ecol">تعديل المجموعة</button><button class="btn ghost sm" id="vcol">${col.visible ? "إخفاء" : "إظهار"}</button><button class="btn ghost sm" id="dcol" style="color:var(--bad)">حذف المجموعة</button></div>
    <div class="drop" id="fdrop">ارفع صور العينات هنا (اسم الملف يصبح رقم العينة) — يُستخرج لون كل عينة تلقائياً<input type="file" id="ffi" accept="image/*" multiple hidden></div>
    <div class="row" style="margin:10px 0 16px"><button class="btn ghost sm" id="nfab">+ عينة بلون فقط (بدون صورة)</button></div>
    <div class="imgs" id="fl" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${list.map(f => `<div style="border:1px solid var(--line);border-radius:12px;padding:8px;${f.visible ? "" : "opacity:.5"}">
      <div style="aspect-ratio:1;border-radius:8px;${f.image_url ? `background:url('${esc(C.img(f.image_url, 300))}') center/cover` : `background:${esc(f.color)}`}"></div>
      <div class="row" style="gap:6px;margin-top:6px"><span style="width:18px;height:18px;border-radius:50%;background:${esc(f.color)};border:1px solid var(--line)"></span><b dir="ltr">${esc(f.code)}</b></div>
      <div class="muted" style="min-height:1.5em">${esc(f.name || "")}</div>
      <div class="row" style="gap:4px"><button class="btn ghost sm" data-fe="${f.id}">تعديل</button><button class="btn ghost sm" data-fd="${f.id}" style="color:var(--bad)">حذف</button></div></div>`).join("")}</div>` : ""}
  </div>`;
  $$("[data-c]").forEach(b => b.onclick = () => { fcSel = +b.dataset.c; fabrics(); });
  $("#ncol").onclick = () => colEditor(null);
  if (!col) return;
  $("#ecol").onclick = () => colEditor(col);
  $("#vcol").onclick = async () => { const { error } = await sb.from("fabric_collections").update({ visible: !col.visible }).eq("id", col.id); if (error) return fail(error); col.visible = !col.visible; fabrics(); };
  $("#dcol").onclick = async () => { if (!(await confirmBox(`حذف مجموعة «${col.name}» وكل عيناتها؟`, "حذف"))) return; const { error } = await sb.from("fabric_collections").delete().eq("id", col.id); if (error) return fail(error); A.cols = A.cols.filter(c => c !== col); A.fabs = A.fabs.filter(f => f.collection_id !== col.id); A.links = A.links.filter(l => l.collection_id !== col.id); fabrics(); };
  $("#nfab").onclick = () => fabEditor({ collection_id: col.id, code: "", name: "", color: "#a9a7a3", image_url: null, visible: true, sort: list.length + 1 }, true);
  const fdz = $("#fdrop");
  const add = async files => {
    let k = 0, ok = 0; const n = files.length;
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue; fdz.firstChild.textContent = `جارٍ رفع العينات… ${++k}/${n}`;
      try {
        const url = await upload(file, "fabrics"); let color = "#888888"; try { color = await window.Recolor.swatchColor(url); } catch (e) {}
        let code = file.name.replace(/\.[^.]+$/, "").trim().slice(0, 40) || ("F-" + Date.now().toString(36));
        while (A.fabs.some(f => f.collection_id === col.id && f.code === code)) code += "-2";
        const { data, error } = await sb.from("fabrics").insert({ collection_id: col.id, code, image_url: url, color, sort: A.fabs.length + 1 }).select().single();
        if (error) throw error; A.fabs.push(data); ok++;
      } catch (e) { fail(e, "تعذّر رفع " + file.name); }
    }
    C.toast(`أُضيفت ${ok} عينة`); fabrics();
  };
  $("#ffi").onchange = e => add([...e.target.files]);
  fdz.onclick = e => { if (e.target === fdz) $("#ffi").click(); };
  fdz.ondragover = e => { e.preventDefault(); fdz.classList.add("over"); }; fdz.ondragleave = () => fdz.classList.remove("over");
  fdz.ondrop = e => { e.preventDefault(); fdz.classList.remove("over"); add([...e.dataTransfer.files]); };
  $("#fl").onclick = async e => {
    const b = e.target.closest("button"); if (!b) return; const f = A.fabs.find(x => x.id === (b.dataset.fe || b.dataset.fd)); if (!f) return;
    if (b.dataset.fe) fabEditor(f, false);
    if (b.dataset.fd) { if (!(await confirmBox(`حذف العينة ${f.code}؟`, "حذف"))) return; const { error } = await sb.from("fabrics").delete().eq("id", f.id); if (error) return fail(error); A.fabs = A.fabs.filter(x => x !== f); fabrics(); }
  };
}
function colEditor(c) {
  dialog(`<h3>${c ? "تعديل المجموعة" : "مجموعة أقمشة جديدة"}</h3><form class="ed" id="cf" style="grid-template-columns:minmax(0,1fr)">
    <label class="f">اسم المجموعة / الكتالوج *<input class="in" name="name" required maxlength="80" value="${esc(c ? c.name : "")}"></label>
    <label class="f">الشركة أو ملاحظة<input class="in" name="supplier" maxlength="120" value="${esc(c ? c.supplier || "" : "")}"></label>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-x>إلغاء</button><button class="btn gold">حفظ</button></div></form>`, (m, close) => {
    $("[data-x]", m).onclick = close;
    $("#cf", m).onsubmit = async e => {
      e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const row = { name: f.name.trim(), supplier: f.supplier.trim() || null }; if (!row.name) return;
      if (c) { const { error } = await sb.from("fabric_collections").update(row).eq("id", c.id); if (error) return fail(error); Object.assign(c, row); }
      else { const { data, error } = await sb.from("fabric_collections").insert({ ...row, sort: A.cols.length + 1 }).select().single(); if (error) return fail(error); A.cols.push(data); fcSel = data.id; }
      close(); fabrics();
    };
  });
}
function fabEditor(f, isNew) {
  dialog(`<h3>${isNew ? "عينة جديدة" : "تعديل العينة"}</h3><form class="ed" id="ff">
    <label class="f">رقم العينة *<input class="in" name="code" required maxlength="40" dir="ltr" value="${esc(f.code)}"></label>
    <label class="f">الاسم<input class="in" name="name" maxlength="80" value="${esc(f.name || "")}"></label>
    <label class="f">اللون المستخدم في التجربة<input class="in" name="color" type="color" value="${esc(f.color)}" style="padding:4px"></label>
    <label class="f">المجموعة<select class="in" name="collection_id">${A.cols.map(c => `<option value="${c.id}" ${c.id === f.collection_id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
    <div class="full checks"><label><input type="checkbox" name="visible" ${f.visible ? "checked" : ""}> ظاهرة للعملاء</label></div>
    ${f.image_url ? `<div class="full muted">اللون استُخرج تلقائياً من صورة العينة؛ عدّله إن لزم ليطابق القماش الحقيقي.</div>` : ""}
    <div class="err full" id="fe"></div>
    <div class="full row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-x>إلغاء</button><button class="btn gold">حفظ</button></div></form>`, (m, close) => {
    $("[data-x]", m).onclick = close;
    $("#ff", m).onsubmit = async e => {
      e.preventDefault(); const g = new FormData(e.target);
      const row = { code: g.get("code").trim(), name: g.get("name").trim() || null, color: g.get("color"), collection_id: +g.get("collection_id"), visible: !!g.get("visible") };
      if (!row.code) return;
      const q = isNew ? sb.from("fabrics").insert({ ...row, sort: f.sort }).select().single() : sb.from("fabrics").update(row).eq("id", f.id).select().single();
      const { data, error } = await q; if (error) { $("#fe", m).textContent = error.code === "23505" ? "رقم العينة مستخدم في هذه المجموعة" : error.message; return; }
      if (isNew) A.fabs.push(data); else Object.assign(f, data); close(); fabrics();
    };
  });
}

/* ---------- review web images ---------- */
function review() {
  const list = A.prods.filter(p => p.source === "web");
  $("#pane").innerHTML = `<div class="panel">
    <p class="muted" style="margin-top:0">هذه تصاميم بصور من الإنترنت (مجانية الاستخدام من Unsplash) أُضيفت كأمثلة توضيحية، وليست منتجات متوفرة لديك. اعتمد المناسب منها أو احذفه. ${A.settings.show_unapproved === false || A.settings.show_unapproved === "false" ? "<b>حالياً لا يظهر للعملاء إلا المعتمد.</b>" : "<b>حالياً تظهر كلها للعملاء بوسم «صورة توضيحية» — غيّر ذلك من الإعدادات.</b>"}</p>
    <div class="imgs" style="grid-template-columns:repeat(auto-fill,minmax(260px,1fr))">${list.map(p => `<div style="border:1px solid var(--line);border-radius:12px;overflow:hidden">
      <img src="${esc(C.img(p.images[0] && p.images[0].url, 600))}" alt="" style="width:100%;aspect-ratio:3/2;object-fit:cover" loading="lazy">
      <div style="padding:10px;display:grid;gap:6px"><div><b>${esc(p.name)}</b> <span class="muted" dir="ltr">${esc(p.code)}</span></div>
      <div class="muted">${esc((A.cats.find(c => c.id === p.category_id) || {}).name || "")} · ${p.approved ? "✓ معتمد" : "بانتظار المراجعة"}</div>
      <div class="row"><button class="btn ${p.approved ? "ghost" : "gold"} sm" data-ap="${p.id}">${p.approved ? "إلغاء الاعتماد" : "اعتماد"}</button><button class="btn ghost sm" data-ed="${p.id}">تعديل</button><button class="btn ghost sm" data-rm="${p.id}" style="color:var(--bad)">حذف</button></div></div></div>`).join("") || '<div class="muted">لا توجد صور من الإنترنت</div>'}</div></div>`;
  $("#pane").onclick = async e => {
    const b = e.target.closest("button"); if (!b) return; const p = A.prods.find(x => x.id === (b.dataset.ap || b.dataset.ed || b.dataset.rm)); if (!p) return;
    if (b.dataset.ap) { const { error } = await sb.from("products").update({ approved: !p.approved }).eq("id", p.id); if (error) return fail(error); p.approved = !p.approved; shell(); }
    if (b.dataset.ed) editor(p);
    if (b.dataset.rm) { if (!(await confirmBox(`حذف «${p.name}»؟`, "حذف"))) return; const { error } = await sb.from("products").delete().eq("id", p.id); if (error) return fail(error); A.prods = A.prods.filter(x => x !== p); shell(); }
  };
}
/* ---------- categories ---------- */
function cats() {
  $("#pane").innerHTML = `<div class="panel">
    <form class="row" id="cf" style="margin-bottom:14px"><input class="in" name="name" placeholder="اسم قسم جديد" required maxlength="80" style="flex:1;min-width:200px"><select class="in" name="section" style="width:auto"><option value="sofa">ضمن: الكنب والجلسات</option><option value="bedroom">ضمن: الخزائن وغرف النوم</option><option value="curtain">ضمن: الستائر</option></select><button class="btn gold">+ إضافة قسم</button></form>
    <div class="plist">${A.cats.map((c, i) => `<div class="pr ${c.visible ? "" : "hid"}" style="grid-template-columns:minmax(0,1fr) auto" data-c="${c.id}">
      <div><input class="in" data-name value="${esc(c.name)}" maxlength="80"><div class="row" style="margin-top:6px;gap:8px"><select class="in" data-sec style="width:auto;padding:6px 10px"><option value="sofa" ${(c.section || "sofa") === "sofa" ? "selected" : ""}>الكنب والجلسات</option><option value="bedroom" ${c.section === "bedroom" ? "selected" : ""}>الخزائن وغرف النوم</option><option value="curtain" ${c.section === "curtain" ? "selected" : ""}>الستائر</option></select><span class="muted">${A.prods.filter(p => p.category_id === c.id).length} موديل</span></div></div>
      <div class="acts"><button class="btn ghost sm" data-mv="-1" ${i ? "" : "disabled"}>▲</button><button class="btn ghost sm" data-mv="1" ${i < A.cats.length - 1 ? "" : "disabled"}>▼</button>
      <button class="btn sm" data-sv>حفظ الاسم</button><button class="btn ghost sm" data-vis>${c.visible ? "إخفاء" : "إظهار"}</button><button class="btn ghost sm" data-rm style="color:var(--bad)">حذف</button></div></div>`).join("")}</div></div>`;
  $("#cf").onsubmit = async e => {
    e.preventDefault(); const fd = new FormData(e.target), name = fd.get("name").trim(), section = fd.get("section"); if (!name) return;
    const { data, error } = await sb.from("categories").insert({ name, section, slug: slugify(name) + "-" + Date.now().toString(36).slice(-3), sort: A.cats.length + 1 }).select().single();
    if (error) return fail(error); A.cats.push(data); cats(); C.toast("أُضيف القسم");
  };
  $$("[data-sec]").forEach(sel => sel.onchange = async () => {
    const c = A.cats.find(x => x.id == sel.closest("[data-c]").dataset.c);
    const { error } = await sb.from("categories").update({ section: sel.value }).eq("id", c.id); if (error) return fail(error); c.section = sel.value; C.toast("تم نقل القسم ✓");
  });
  $("#pane").onclick = async e => {
    const row = e.target.closest("[data-c]"), b = e.target.closest("button"); if (!row || !b) return;
    const c = A.cats.find(x => x.id == row.dataset.c);
    if (b.hasAttribute("data-sv")) { const name = $("[data-name]", row).value.trim(); if (!name) return; const { error } = await sb.from("categories").update({ name }).eq("id", c.id); if (error) return fail(error); c.name = name; C.toast("تم الحفظ"); }
    if (b.hasAttribute("data-vis")) { const { error } = await sb.from("categories").update({ visible: !c.visible }).eq("id", c.id); if (error) return fail(error); c.visible = !c.visible; cats(); }
    if (b.hasAttribute("data-rm")) { if (!(await confirmBox(`حذف قسم «${c.name}»؟ الموديلات داخله ستبقى بدون قسم.`, "حذف"))) return; const { error } = await sb.from("categories").delete().eq("id", c.id); if (error) return fail(error); A.cats = A.cats.filter(x => x !== c); A.prods.forEach(p => { if (p.category_id === c.id) p.category_id = null; }); cats(); }
    if (b.dataset.mv) {
      const i = A.cats.indexOf(c), j = i + +b.dataset.mv; [A.cats[i], A.cats[j]] = [A.cats[j], A.cats[i]];
      const res = await Promise.all(A.cats.map((x, k) => (x.sort = k + 1, sb.from("categories").update({ sort: k + 1 }).eq("id", x.id))));
      const er = res.find(r => r.error); if (er) return fail(er.error); cats();
    }
  };
}

/* ---------- settings ---------- */
function settings() {
  const s = A.settings, showAll = !(s.show_unapproved === false || s.show_unapproved === "false");
  $("#pane").innerHTML = `<div class="panel"><form class="ed" id="sf">
    <label class="f">رقم واتساب المعرض (مع مفتاح الدولة)<input class="in" name="whatsapp" dir="ltr" required value="${esc(s.whatsapp || "")}" placeholder="9665xxxxxxxx"></label>
    <label class="f">العبارة التسويقية<input class="in" name="tagline" maxlength="80" value="${esc(s.tagline || "")}"></label>
    <div class="f">صورة الواجهة الرئيسية<div class="row"><input class="in" name="hero_url" dir="ltr" value="${esc(s.hero_url || "")}" placeholder="اتركه فارغاً للافتراضية" style="flex:1"><label class="btn ghost sm">رفع<input type="file" accept="image/*" hidden data-up="hero_url"></label></div></div>
    <div class="f">صورة قسم «الكنب والجلسات» في الواجهة<div class="row"><input class="in" name="sofa_cover_url" dir="ltr" value="${esc(s.sofa_cover_url || "")}" placeholder="اتركه فارغاً للتلقائية" style="flex:1"><label class="btn ghost sm">رفع<input type="file" accept="image/*" hidden data-up="sofa_cover_url"></label></div></div>
    <div class="f">صورة قسم «الخزائن وغرف النوم» في الواجهة<div class="row"><input class="in" name="bedroom_cover_url" dir="ltr" value="${esc(s.bedroom_cover_url || "")}" placeholder="اتركه فارغاً للتلقائية" style="flex:1"><label class="btn ghost sm">رفع<input type="file" accept="image/*" hidden data-up="bedroom_cover_url"></label></div></div>
    <div class="f">صورة قسم «الستائر» في الواجهة<div class="row"><input class="in" name="curtain_cover_url" dir="ltr" value="${esc(s.curtain_cover_url || "")}" placeholder="اتركه فارغاً للتلقائية" style="flex:1"><label class="btn ghost sm">رفع<input type="file" accept="image/*" hidden data-up="curtain_cover_url"></label></div></div>
    <div class="f">الشعار (PNG شفاف يفضَّل)<div class="row"><input class="in" name="logo_url" dir="ltr" value="${esc(s.logo_url || "")}" placeholder="رابط الشعار" style="flex:1"><label class="btn ghost sm">رفع<input type="file" accept="image/png,image/webp,image/jpeg" hidden data-up="logo_url"></label></div></div>
    <div class="full checks"><label><input type="checkbox" name="show_unapproved" ${showAll ? "checked" : ""}> إظهار صور الإنترنت غير المعتمدة للعملاء (بوسم «صورة توضيحية»)</label></div>
    <div class="full row"><button class="btn gold">حفظ الإعدادات</button></div></form></div>
    <div class="panel"><h3 style="margin-bottom:10px">تغيير كلمة المرور</h3><form class="row" id="pw"><input class="in" type="password" name="p" minlength="8" required placeholder="كلمة مرور جديدة (8 أحرف على الأقل)" dir="ltr" style="flex:1;min-width:220px" autocomplete="new-password"><button class="btn">تغيير</button></form></div>`;
  $$("[data-up]").forEach(inp => inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return; C.toast("جارٍ الرفع…");
    try { const u = await upload(f, "site"); $(`[name="${inp.dataset.up}"]`).value = u; C.toast("تم الرفع — اضغط حفظ الإعدادات"); } catch (e) { fail(e); }
  });
  $("#sf").onsubmit = async e => {
    e.preventDefault(); const fd = new FormData(e.target);
    const wa = String(fd.get("whatsapp")).replace(/\D/g, ""); if (!/^\d{8,15}$/.test(wa)) return C.toast("رقم الواتساب غير صحيح", true);
    const rows = [{ key: "whatsapp", value: wa }, { key: "tagline", value: String(fd.get("tagline")).trim() }, { key: "hero_url", value: String(fd.get("hero_url")).trim() }, { key: "logo_url", value: String(fd.get("logo_url")).trim() }, { key: "sofa_cover_url", value: String(fd.get("sofa_cover_url")).trim() }, { key: "bedroom_cover_url", value: String(fd.get("bedroom_cover_url")).trim() }, { key: "curtain_cover_url", value: String(fd.get("curtain_cover_url")).trim() }, { key: "show_unapproved", value: !!fd.get("show_unapproved") }];
    const { error } = await sb.from("settings").upsert(rows); if (error) return fail(error);
    rows.forEach(r => A.settings[r.key] = r.value); C.toast("تم حفظ الإعدادات ✓");
  };
  $("#pw").onsubmit = async e => {
    e.preventDefault(); const p = new FormData(e.target).get("p");
    const { error } = await sb.auth.updateUser({ password: p }); if (error) return fail(error); e.target.reset(); C.toast("تم تغيير كلمة المرور ✓");
  };
}

start();
}
