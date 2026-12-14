{
const C = window.ARJ, sb = C.sb, esc = C.esc, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = $("#root");
const A = { tab: "products", cats: [], prods: [], orders: [], settings: {} };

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

async function compress(file, max = 1800) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("ملف صورة غير مدعوم");
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
  cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
  const blob = await new Promise(r => cv.toBlob(r, "image/webp", 0.84));
  return blob && blob.type === "image/webp" ? blob : await new Promise(r => cv.toBlob(r, "image/jpeg", 0.85));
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

/* ---------- data ---------- */
async function loadAll() {
  const [c, p, o, s] = await Promise.all([
    sb.from("categories").select("*").order("sort"),
    sb.from("products").select("*").order("sort").order("created_at"),
    sb.from("orders").select("*").order("created_at", { ascending: false }).limit(500),
    sb.from("settings").select("*")
  ]);
  if (c.error || p.error || o.error) return fail(c.error || p.error || o.error, "تعذّر تحميل البيانات");
  A.cats = c.data; A.prods = p.data; A.orders = o.data; A.settings = {}; (s.data || []).forEach(r => A.settings[r.key] = r.value);
  try { sessionStorage.removeItem("arj_data"); } catch (e) {}
}

function shell() {
  const newN = A.orders.filter(o => o.status === "جديد").length;
  root.innerHTML = `<div class="bar"><div class="wrap"><b>ARJWAN HOME</b><a class="btn sm" href="./" target="_blank">عرض الكتالوج</a><button class="btn sm" id="out">خروج</button></div></div>
  <div class="wrap"><div class="tabs">${[["products", `الموديلات (${A.prods.length})`], ["orders", `الطلبات${newN ? ` (${newN} جديد)` : ""}`], ["cats", "الأقسام"], ["settings", "الإعدادات"]].map(([k, l]) => `<button data-tab="${k}" class="${A.tab === k ? "on" : ""}">${l}</button>`).join("")}</div><div id="pane"></div></div>`;
  $("#out").onclick = async () => { await sb.auth.signOut(); login(); };
  $$("[data-tab]").forEach(b => b.onclick = () => { A.tab = b.dataset.tab; shell(); });
  ({ products, orders, cats, settings })[A.tab]();
}

/* ---------- products ---------- */
let pf = { q: "", cat: "", vis: "" };
function products() {
  $("#pane").innerHTML = `<div class="panel">
    <div class="tools"><input class="in" id="pq" placeholder="بحث بالاسم أو الرقم" value="${esc(pf.q)}">
      <select class="in" id="pc"><option value="">كل الأقسام</option>${A.cats.map(c => `<option value="${c.id}" ${pf.cat == c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}<option value="none" ${pf.cat === "none" ? "selected" : ""}>بدون قسم</option></select>
      <select class="in" id="pv"><option value="">الكل</option><option value="1" ${pf.vis === "1" ? "selected" : ""}>الظاهرة</option><option value="0" ${pf.vis === "0" ? "selected" : ""}>المخفية</option><option value="ill" ${pf.vis === "ill" ? "selected" : ""}>صور توضيحية</option></select>
      <button class="btn gold" id="add">+ موديل جديد</button></div>
    <div class="plist" id="pl"></div></div>`;
  const draw = () => {
    pf = { q: $("#pq").value.trim().toLowerCase(), cat: $("#pc").value, vis: $("#pv").value };
    const list = A.prods.filter(p => (!pf.q || (p.name + " " + p.code).toLowerCase().includes(pf.q)) && (!pf.cat || (pf.cat === "none" ? !p.category_id : p.category_id == pf.cat))
      && (!pf.vis || (pf.vis === "ill" ? p.illustrative : String(+p.visible) === pf.vis)));
    $("#pl").innerHTML = list.length ? list.map(p => {
      const cat = A.cats.find(c => c.id === p.category_id), u = p.images && p.images[0] && p.images[0].url;
      return `<div class="pr ${p.visible ? "" : "hid"}">${u ? `<img src="${esc(C.img(u, 200))}" alt="" loading="lazy">` : '<div class="noimg"></div>'}
        <div><b>${esc(p.name)}</b> <span class="muted" dir="ltr">${esc(p.code)}</span><div class="row" style="gap:6px;margin-top:4px">
        <span class="chip">${esc(cat ? cat.name : "بدون قسم")}</span>${p.visible ? "" : '<span class="chip dark">مخفي</span>'}${p.is_new ? '<span class="chip gold">جديد</span>' : ""}${p.featured ? '<span class="chip">مميز</span>' : ""}${p.illustrative ? '<span class="chip">صورة توضيحية</span>' : ""}<span class="muted">👁 ${p.views}</span></div></div>
        <div class="acts"><button class="btn ghost sm" data-up="${p.id}" aria-label="تقديم">▲</button><button class="btn ghost sm" data-dn="${p.id}" aria-label="تأخير">▼</button>
        <button class="btn ghost sm" data-vis="${p.id}">${p.visible ? "إخفاء" : "إظهار"}</button><button class="btn sm" data-ed="${p.id}">تعديل</button><button class="btn ghost sm" data-rm="${p.id}" style="color:var(--bad)">حذف</button></div></div>`;
    }).join("") : '<div class="muted" style="padding:20px;text-align:center">لا توجد موديلات</div>';
  };
  let t; $("#pq").oninput = () => { clearTimeout(t); t = setTimeout(draw, 150); }; $("#pc").onchange = draw; $("#pv").onchange = draw;
  $("#add").onclick = () => editor(null);
  $("#pl").onclick = async e => {
    const b = e.target.closest("button"); if (!b) return;
    const id = b.dataset.ed || b.dataset.vis || b.dataset.rm || b.dataset.up || b.dataset.dn; const p = A.prods.find(x => x.id === id); if (!p) return;
    if (b.dataset.ed) editor(p);
    if (b.dataset.vis) { const { error } = await sb.from("products").update({ visible: !p.visible }).eq("id", id); if (error) return fail(error); p.visible = !p.visible; draw(); C.toast(p.visible ? "أصبح ظاهراً للعملاء" : "أُخفي عن العملاء"); }
    if (b.dataset.rm) { if (!(await confirmBox(`حذف الموديل «${p.name}» نهائياً؟`, "حذف"))) return; const { error } = await sb.from("products").delete().eq("id", id); if (error) return fail(error); A.prods = A.prods.filter(x => x.id !== id); draw(); C.toast("تم الحذف"); }
    if (b.dataset.up || b.dataset.dn) await move(p, b.dataset.up ? -1 : 1, draw);
  };
  draw();
}
async function move(p, dir, draw) {
  A.prods.sort((a, b) => a.sort - b.sort || new Date(a.created_at) - new Date(b.created_at));
  const i = A.prods.indexOf(p), j = i + dir; if (j < 0 || j >= A.prods.length) return;
  [A.prods[i], A.prods[j]] = [A.prods[j], A.prods[i]];
  const changes = []; A.prods.forEach((x, k) => { if (x.sort !== k + 1) { x.sort = k + 1; changes.push(x); } });
  const res = await Promise.all(changes.map(x => sb.from("products").update({ sort: x.sort }).eq("id", x.id)));
  const er = res.find(r => r.error); if (er) return fail(er.error);
  draw();
}
function nextCode() {
  const n = Math.max(0, ...A.prods.map(p => +(/^AH-(\d+)$/.exec(p.code) || [0, 0])[1]));
  return "AH-" + String(n + 1).padStart(3, "0");
}
function editor(p) {
  const isNew = !p;
  const d = p ? JSON.parse(JSON.stringify(p)) : { code: nextCode(), name: "", category_id: A.cats[0] && A.cats[0].id, description: "", fabric: "", colors: [], sizes: "", materials: "", price: null, show_price: false, is_new: true, featured: false, visible: true, illustrative: false, tone: "", images: [], sort: (Math.max(0, ...A.prods.map(x => x.sort)) + 1) };
  const { m, close } = dialog(`<h3>${isNew ? "موديل جديد" : "تعديل الموديل"}</h3>
    <form class="ed" id="ef" novalidate>
      <label class="f">رقم الموديل *<input class="in" name="code" required maxlength="30" dir="ltr" value="${esc(d.code)}"></label>
      <label class="f">اسم الموديل *<input class="in" name="name" required maxlength="120" value="${esc(d.name)}"></label>
      <label class="f">القسم<select class="in" name="category_id"><option value="">بدون قسم</option>${A.cats.map(c => `<option value="${c.id}" ${d.category_id === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
      <label class="f">اللون الظاهر (للفلترة)<input class="in" name="tone" maxlength="40" value="${esc(d.tone || "")}" placeholder="مثل: بيج"></label>
      <label class="f full">الوصف<textarea class="in" name="description" maxlength="2000">${esc(d.description || "")}</textarea></label>
      <label class="f">نوع القماش<input class="in" name="fabric" maxlength="200" value="${esc(d.fabric || "")}" placeholder="اتركه فارغاً إن لم يُحدَّد"></label>
      <label class="f">الألوان المتاحة (افصل بفاصلة)<input class="in" name="colors" maxlength="400" value="${esc((d.colors || []).join("، "))}" placeholder="بيج، رمادي، كحلي"></label>
      <label class="f">المقاسات<input class="in" name="sizes" maxlength="300" value="${esc(d.sizes || "")}" placeholder="مثل: 3+2+1 / 320×220 سم"></label>
      <label class="f">الخامات والتشطيب<input class="in" name="materials" maxlength="300" value="${esc(d.materials || "")}"></label>
      <label class="f">السعر (ر.س)<input class="in" name="price" type="number" min="0" step="1" inputmode="numeric" value="${d.price ?? ""}"></label>
      <label class="f">الترتيب<input class="in" name="sort" type="number" step="1" value="${d.sort}"></label>
      <div class="full checks">
        <label><input type="checkbox" name="show_price" ${d.show_price ? "checked" : ""}> إظهار السعر للعملاء</label>
        <label><input type="checkbox" name="visible" ${d.visible ? "checked" : ""}> ظاهر في الكتالوج</label>
        <label><input type="checkbox" name="is_new" ${d.is_new ? "checked" : ""}> جديد</label>
        <label><input type="checkbox" name="featured" ${d.featured ? "checked" : ""}> مميز</label>
        <label><input type="checkbox" name="illustrative" ${d.illustrative ? "checked" : ""}> الصور توضيحية (ليست للموديل الفعلي)</label>
      </div>
      <div class="full"><div class="f" style="margin-bottom:8px">الصور (الأولى هي الصورة الرئيسية)</div><div class="imgs" id="ims"></div>
        <div class="drop" id="drop" style="margin-top:10px">اسحب الصور هنا أو اضغط لاختيارها (تُضغط تلقائياً لسرعة الفتح)<input type="file" id="fi" accept="image/*" multiple hidden></div>
        <div class="row" style="margin-top:8px"><input class="in" id="iu" placeholder="أو الصق رابط صورة https://…" dir="ltr" style="flex:1"><button type="button" class="btn ghost sm" id="iadd">إضافة الرابط</button></div></div>
      <div class="err full" id="ee"></div>
      <div class="full row" style="justify-content:flex-end"><button type="button" class="btn ghost" id="ec">إلغاء</button><button class="btn gold" type="submit" id="es">حفظ</button></div>
    </form>`);
  $(".box", m).classList.add("lg");
  const drawImgs = () => {
    $("#ims", m).innerHTML = d.images.map((im, i) => `<div class="im"><img src="${esc(C.img(im.url, 300))}" alt="">${i === 0 ? '<span class="chip gold first">رئيسية</span>' : ""}<div class="c">
      <button type="button" data-l="${i}" aria-label="تقديم">→</button><button type="button" data-r="${i}" aria-label="تأخير">←</button><button type="button" data-x="${i}" aria-label="حذف">✕</button></div></div>`).join("") || '<div class="muted">لا توجد صور بعد</div>';
  };
  drawImgs();
  $("#ims", m).onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    const sw = (i, j) => { if (j < 0 || j >= d.images.length) return; [d.images[i], d.images[j]] = [d.images[j], d.images[i]]; };
    if (b.dataset.l) sw(+b.dataset.l, +b.dataset.l - 1); if (b.dataset.r) sw(+b.dataset.r, +b.dataset.r + 1); if (b.dataset.x) d.images.splice(+b.dataset.x, 1);
    drawImgs();
  };
  const addFiles = async files => {
    const dz = $("#drop", m); const n = files.length; let k = 0;
    for (const f of files) {
      if (!f.type.startsWith("image/")) continue;
      dz.textContent = `جارٍ رفع الصور… ${++k}/${n}`;
      try { d.images.push({ url: await upload(f), source: "upload" }); drawImgs(); } catch (e) { fail(e, "تعذّر رفع صورة: " + (e.message || "")); }
    }
    dz.innerHTML = 'اسحب الصور هنا أو اضغط لاختيارها<input type="file" id="fi" accept="image/*" multiple hidden>'; bindFi();
  };
  const bindFi = () => { $("#fi", m).onchange = e => addFiles([...e.target.files]); };
  bindFi();
  const dz = $("#drop", m);
  dz.onclick = e => { if (e.target === dz) $("#fi", m).click(); };
  dz.ondragover = e => { e.preventDefault(); dz.classList.add("over"); }; dz.ondragleave = () => dz.classList.remove("over");
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove("over"); addFiles([...e.dataTransfer.files]); };
  $("#iadd", m).onclick = () => { const u = $("#iu", m).value.trim(); if (!/^https:\/\//.test(u)) return C.toast("الرابط يجب أن يبدأ بـ https://", true); d.images.push({ url: u, source: "url" }); $("#iu", m).value = ""; drawImgs(); };
  $("#ec", m).onclick = close;
  $("#ef", m).onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target), g = k => (f.get(k) || "").toString().trim();
    const row = {
      code: g("code").toUpperCase(), name: g("name"), category_id: g("category_id") ? +g("category_id") : null, tone: g("tone") || null,
      description: g("description") || null, fabric: g("fabric") || null, colors: g("colors").split(/[،,]/).map(s => s.trim()).filter(Boolean),
      sizes: g("sizes") || null, materials: g("materials") || null, price: g("price") === "" ? null : Math.max(0, +g("price")), sort: +g("sort") || 0,
      show_price: !!f.get("show_price"), visible: !!f.get("visible"), is_new: !!f.get("is_new"), featured: !!f.get("featured"), illustrative: !!f.get("illustrative"), images: d.images
    };
    const ee = $("#ee", m);
    if (!row.code || !row.name) { ee.textContent = "رقم الموديل واسمه مطلوبان"; return; }
    if (row.show_price && row.price == null) { ee.textContent = "أدخل السعر أو ألغِ خيار إظهار السعر"; return; }
    if (row.visible && !row.images.length) { ee.textContent = "أضف صورة واحدة على الأقل قبل إظهار الموديل"; return; }
    const b = $("#es", m); b.disabled = true; b.textContent = "جارٍ الحفظ…";
    const q = isNew ? sb.from("products").insert(row).select().single() : sb.from("products").update(row).eq("id", p.id).select().single();
    const { data, error } = await q; b.disabled = false; b.textContent = "حفظ";
    if (error) { ee.textContent = error.code === "23505" ? "رقم الموديل مستخدم لموديل آخر" : "تعذّر الحفظ: " + error.message; return; }
    if (isNew) A.prods.push(data); else Object.assign(p, data);
    A.prods.sort((a, b) => a.sort - b.sort); close(); C.toast("تم الحفظ ✓"); products();
  };
}

/* ---------- orders ---------- */
const STATUSES = ["جديد", "قيد المتابعة", "تم التواصل", "مكتمل", "ملغي"];
let of = "";
function orders() {
  const list = A.orders.filter(o => !of || o.status === of);
  $("#pane").innerHTML = `<div class="panel">
    <div class="stats">${STATUSES.map(s => `<div><b>${A.orders.filter(o => o.status === s).length}</b>${s}</div>`).join("")}</div>
    <div class="row" style="margin-bottom:14px"><select class="in" id="of" style="max-width:220px"><option value="">كل الطلبات</option>${STATUSES.map(s => `<option ${of === s ? "selected" : ""}>${s}</option>`).join("")}</select>
    <button class="btn ghost sm" id="rf">تحديث</button><button class="btn ghost sm" id="csv">تصدير CSV (Excel)</button></div>
    ${list.length ? list.map(o => `<div class="ord" data-o="${o.id}">
      <div class="row" style="justify-content:space-between"><div><b>${esc(o.customer_name)}</b> · <a dir="ltr" href="https://wa.me/${esc(o.phone)}" target="_blank" rel="noopener">+${esc(o.phone)}</a>${o.city ? ` · ${esc(o.city)}` : ""}</div>
      <div class="row"><span class="muted" dir="ltr">#${esc(o.ref)}</span><span class="muted">${esc(C.fmtDate(o.created_at))}</span><span class="st ${o.status === "جديد" ? "new" : ""}">${esc(o.status)}</span></div></div>
      <div class="its">${(o.items || []).map(it => `<div>${it.image ? `<img src="${esc(C.img(it.image, 300))}" alt="" loading="lazy">` : ""}<b dir="ltr">${esc(it.code)}</b> ${esc(it.name)}<br>${it.color ? "اللون: " + esc(it.color) + "<br>" : ""}${it.fabric ? "القماش: " + esc(it.fabric) + "<br>" : ""}${it.size ? "المقاس: " + esc(it.size) + "<br>" : ""}${it.note ? "ملاحظة: " + esc(it.note) : ""}</div>`).join("")}</div>
      ${o.notes ? `<div style="white-space:pre-wrap;margin-bottom:8px"><span class="muted">ملاحظات العميل:</span> ${esc(o.notes)}</div>` : ""}
      <div class="row"><select class="in" data-st style="max-width:180px">${STATUSES.map(s => `<option ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}</select>
      <input class="in" data-note placeholder="ملاحظة داخلية" value="${esc(o.admin_note || "")}" style="flex:1;min-width:180px"><button class="btn sm" data-save>حفظ</button>
      <a class="btn wa sm" target="_blank" rel="noopener" href="https://wa.me/${esc(o.phone)}?text=${encodeURIComponent(`مرحباً ${o.customer_name}، معك أرجوان هوم بخصوص طلبك رقم ${o.ref}.`)}">مراسلة العميل</a>
      <button class="btn ghost sm" data-del style="color:var(--bad)">حذف</button></div></div>`).join("") : '<div class="muted" style="padding:20px;text-align:center">لا توجد طلبات بعد</div>'}
  </div>`;
  $("#of").onchange = e => { of = e.target.value; orders(); };
  $("#rf").onclick = async () => { await loadAll(); shell(); C.toast("تم التحديث"); };
  $("#csv").onclick = () => {
    const rows = [["رقم الطلب", "التاريخ", "الاسم", "الجوال", "المدينة", "الحالة", "الموديلات", "التفاصيل", "ملاحظات العميل", "ملاحظة داخلية"]];
    list.forEach(o => rows.push([o.ref, C.fmtDate(o.created_at), o.customer_name, "+" + o.phone, o.city || "", o.status, (o.items || []).map(i => i.code).join(" | "),
      (o.items || []).map(i => `${i.code}: ${[i.color && "لون " + i.color, i.fabric && "قماش " + i.fabric, i.size && "مقاس " + i.size, i.note].filter(Boolean).join("، ")}`).join(" | "), o.notes || "", o.admin_note || ""]));
    const csv = "﻿" + rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = `arjwan-orders-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };
  $("#pane").onclick = async e => {
    const card = e.target.closest("[data-o]"); if (!card) return; const o = A.orders.find(x => x.id === card.dataset.o);
    if (e.target.closest("[data-save]")) {
      const up = { status: $("[data-st]", card).value, admin_note: $("[data-note]", card).value.trim() || null };
      const { error } = await sb.from("orders").update(up).eq("id", o.id); if (error) return fail(error); Object.assign(o, up); C.toast("تم حفظ الطلب"); orders();
    }
    if (e.target.closest("[data-del]")) { if (!(await confirmBox(`حذف طلب ${o.customer_name}؟`, "حذف"))) return; const { error } = await sb.from("orders").delete().eq("id", o.id); if (error) return fail(error); A.orders = A.orders.filter(x => x !== o); orders(); }
  };
}

/* ---------- categories ---------- */
function cats() {
  $("#pane").innerHTML = `<div class="panel">
    <form class="row" id="cf" style="margin-bottom:14px"><input class="in" name="name" placeholder="اسم قسم جديد" required maxlength="80" style="flex:1;min-width:200px"><button class="btn gold">+ إضافة قسم</button></form>
    <div class="plist">${A.cats.map((c, i) => `<div class="pr ${c.visible ? "" : "hid"}" style="grid-template-columns:minmax(0,1fr) auto" data-c="${c.id}">
      <div><input class="in" data-name value="${esc(c.name)}" maxlength="80"><div class="muted" style="margin-top:4px">${A.prods.filter(p => p.category_id === c.id).length} موديل</div></div>
      <div class="acts"><button class="btn ghost sm" data-mv="-1" ${i ? "" : "disabled"}>▲</button><button class="btn ghost sm" data-mv="1" ${i < A.cats.length - 1 ? "" : "disabled"}>▼</button>
      <button class="btn sm" data-sv>حفظ الاسم</button><button class="btn ghost sm" data-vis>${c.visible ? "إخفاء" : "إظهار"}</button><button class="btn ghost sm" data-rm style="color:var(--bad)">حذف</button></div></div>`).join("")}</div></div>`;
  $("#cf").onsubmit = async e => {
    e.preventDefault(); const name = new FormData(e.target).get("name").trim(); if (!name) return;
    const { data, error } = await sb.from("categories").insert({ name, slug: slugify(name) + "-" + Date.now().toString(36).slice(-3), sort: A.cats.length + 1 }).select().single();
    if (error) return fail(error); A.cats.push(data); cats(); C.toast("أُضيف القسم");
  };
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
  const s = A.settings;
  $("#pane").innerHTML = `<div class="panel"><form class="ed" id="sf">
    <label class="f">رقم واتساب المعرض (مع مفتاح الدولة)<input class="in" name="whatsapp" dir="ltr" required value="${esc(s.whatsapp || "")}" placeholder="9665xxxxxxxx"></label>
    <label class="f">العبارة التسويقية<input class="in" name="tagline" maxlength="80" value="${esc(s.tagline || "")}"></label>
    <div class="f">صورة الواجهة الرئيسية<div class="row"><input class="in" name="hero_url" dir="ltr" value="${esc(s.hero_url || "")}" placeholder="اتركه فارغاً للافتراضية" style="flex:1"><label class="btn ghost sm">رفع<input type="file" accept="image/*" hidden data-up="hero_url"></label></div></div>
    <div class="f">الشعار (PNG شفاف يفضَّل)<div class="row"><input class="in" name="logo_url" dir="ltr" value="${esc(s.logo_url || "")}" placeholder="رابط الشعار" style="flex:1"><label class="btn ghost sm">رفع<input type="file" accept="image/png,image/webp,image/jpeg" hidden data-up="logo_url"></label></div></div>
    <div class="full row"><button class="btn gold">حفظ الإعدادات</button></div></form></div>
    <div class="panel"><h3 style="margin-bottom:10px">تغيير كلمة المرور</h3><form class="row" id="pw"><input class="in" type="password" name="p" minlength="8" required placeholder="كلمة مرور جديدة (8 أحرف على الأقل)" dir="ltr" style="flex:1;min-width:220px" autocomplete="new-password"><button class="btn">تغيير</button></form></div>`;
  $$("[data-up]").forEach(inp => inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return; C.toast("جارٍ الرفع…");
    try { const u = await upload(f, "site"); $(`[name="${inp.dataset.up}"]`).value = u; C.toast("تم الرفع — اضغط حفظ الإعدادات"); } catch (e) { fail(e); }
  });
  $("#sf").onsubmit = async e => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    f.whatsapp = f.whatsapp.replace(/\D/g, ""); if (!/^\d{8,15}$/.test(f.whatsapp)) return C.toast("رقم الواتساب غير صحيح", true);
    const rows = Object.entries(f).map(([key, v]) => ({ key, value: v.trim() }));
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
