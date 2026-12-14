{
const C = window.ARJ, sb = C.sb, esc = C.esc, $ = s => document.querySelector(s);
const app = $("#app");
const S = { cats: [], prods: [], settings: { whatsapp: "966546745618", tagline: "اختر جلستك… وصمّم مساحتك" }, loaded: false };
let fav = C.store.get("fav", []);          // [{code, chosen, color, fabric, size, note}]
let cmp = C.store.get("cmp", []);          // [code]
let cust = C.store.get("cust", { name: "", phone: "", city: "", notes: "" });

const ICON = {
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9Z"/></svg>',
  heartF: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9Z"/></svg>',
  cmp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 6-6 6 6 6"/></svg>'
};

const saveFav = () => { C.store.set("fav", fav); badges(); };
const saveCmp = () => { C.store.set("cmp", cmp); badges(); };
const isFav = code => fav.some(f => f.code === code);
const byCode = code => S.prods.find(p => p.code === code);
const catOf = p => S.cats.find(c => c.id === p.category_id);
const firstImg = p => (p.images && p.images[0] && p.images[0].url) || "";
const waNum = () => String(S.settings.whatsapp || "").replace(/\D/g, "");
const baseUrl = () => location.origin + location.pathname;
const prodUrl = p => baseUrl() + "#/p/" + encodeURIComponent(p.code);
const waLink = (text, num) => `https://wa.me/${num || waNum()}?text=${encodeURIComponent(text)}`;

function badges() {
  const f = $("#favN"), c = $("#cmpN");
  f.hidden = !fav.length; f.textContent = fav.length;
  c.hidden = !cmp.length; c.textContent = cmp.length;
}

function toggleFav(code) {
  if (isFav(code)) { fav = fav.filter(f => f.code !== code); C.toast("أُزيل من اختياراتك"); }
  else { fav.push({ code, chosen: false, color: "", fabric: "", size: "", note: "" }); C.toast("أُضيف إلى اختياراتك ♡"); }
  saveFav();
}
function toggleCmp(code) {
  if (cmp.includes(code)) { cmp = cmp.filter(c => c !== code); C.toast("أُزيل من المقارنة"); }
  else { if (cmp.length >= 4) { C.toast("يمكن مقارنة 4 تصاميم كحد أقصى", true); return false; } cmp.push(code); C.toast("أُضيف إلى المقارنة"); }
  saveCmp(); return true;
}

/* ---------- data ---------- */
async function load() {
  try {
    const cached = sessionStorage.getItem("arj_data");
    if (cached) { Object.assign(S, JSON.parse(cached)); S.loaded = true; render(); }
  } catch (e) {}
  const [c, p, s] = await Promise.all([
    sb.from("categories").select("*").order("sort"),
    sb.from("products").select("id,code,name,category_id,description,fabric,colors,sizes,materials,price,show_price,is_new,featured,illustrative,sort,views,images,tone,created_at").order("sort").order("created_at"),
    sb.from("settings").select("*")
  ]);
  if (c.error || p.error) {
    if (!S.loaded) app.innerHTML = `<div class="wrap empty-state"><h3>تعذّر تحميل الكتالوج</h3><p>تحقق من اتصال الإنترنت ثم أعد المحاولة.</p><button class="btn" onclick="location.reload()">إعادة المحاولة</button></div>`;
    return;
  }
  S.cats = c.data; S.prods = p.data;
  (s.data || []).forEach(r => S.settings[r.key] = r.value);
  S.loaded = true;
  try { sessionStorage.setItem("arj_data", JSON.stringify({ cats: S.cats, prods: S.prods, settings: S.settings })); } catch (e) {}
  // clean stale saved items
  fav = fav.filter(f => byCode(f.code)); cmp = cmp.filter(byCode); saveFav(); saveCmp();
  chrome(); render();
}
function chrome() {
  const n = waNum();
  $("#fab").href = waLink("السلام عليكم، أتواصل معكم من كتالوج أرجوان هوم.");
  const ft = $("#ftWa"); ft.href = $("#fab").href; ft.textContent = "+" + n;
  if (S.settings.logo_url) $("#logoImg").innerHTML = `<img src="${esc(S.settings.logo_url)}" alt="شعار أرجوان هوم">`;
}

/* ---------- router ---------- */
function parse() {
  const h = location.hash.replace(/^#\/?/, "");
  const [path, qs] = h.split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] || "home", arg: parts[1], q: new URLSearchParams(qs || "") };
}
let lastKey = "";
function render() {
  if (!S.loaded) return;
  const r = parse();
  const key = location.hash;
  if (lastKey) try { sessionStorage.setItem("arj_sc_" + lastKey, scrollY); } catch (e) {}
  const views = { home, all, c: catView, p: product, list, compare, checkout, done };
  (views[r.name] || home)(r);
  document.body.classList.toggle("fab-off", ["list","checkout","done","compare"].includes(r.name));
  document.querySelectorAll("nav.links a").forEach(a => a.classList.toggle("on", a.dataset.r === r.name));
  let y = 0; try { y = +sessionStorage.getItem("arj_sc_" + key) || 0; } catch (e) {}
  if (key !== lastKey) scrollTo(0, r.name === "p" ? 0 : y);
  lastKey = key;
  if (!["checkout", "done"].includes(r.name)) C.store.set("last", key);
}
addEventListener("hashchange", render);

/* ---------- card ---------- */
function card(p) {
  const u = firstImg(p), cat = catOf(p);
  return `<article class="card fade">
    <a class="ph" href="#/p/${encodeURIComponent(p.code)}" aria-label="${esc(p.name)}">
      ${u ? `<img loading="lazy" src="${esc(C.img(u, 700))}" srcset="${esc(C.srcset(u))}" sizes="(max-width:600px) 100vw, 320px" alt="${esc(p.name)}">` : ""}
      <span class="tags">${p.is_new ? '<span class="chip gold">جديد</span>' : ""}${p.featured ? '<span class="chip dark">مميز</span>' : ""}</span>
    </a>
    <span class="acts">
      <button class="icon-btn ${isFav(p.code) ? "on" : ""}" data-fav="${esc(p.code)}" aria-label="أضف إلى اختياراتي">${isFav(p.code) ? ICON.heartF : ICON.heart}</button>
      <button class="icon-btn ${cmp.includes(p.code) ? "on" : ""}" data-cmp="${esc(p.code)}" aria-label="أضف للمقارنة">${ICON.cmp}</button>
    </span>
    <a class="t" href="#/p/${encodeURIComponent(p.code)}"><h3>${esc(p.name)}</h3></a>
    <div class="meta"><span dir="ltr">${esc(p.code)}</span><span>${esc(cat ? cat.name : "")}</span></div>
  </article>`;
}
app.addEventListener("click", e => {
  const f = e.target.closest("[data-fav]"), c = e.target.closest("[data-cmp]");
  if (f) { e.preventDefault(); toggleFav(f.dataset.fav); f.classList.toggle("on", isFav(f.dataset.fav)); f.innerHTML = isFav(f.dataset.fav) ? ICON.heartF : ICON.heart; }
  if (c) { e.preventDefault(); toggleCmp(c.dataset.cmp); c.classList.toggle("on", cmp.includes(c.dataset.cmp)); }
});

/* ---------- home ---------- */
function home() {
  const vis = S.prods;
  const hero = S.settings.hero_url || "https://images.unsplash.com/photo-1616047006789-b7af5afb8c20";
  const latest = [...vis].sort((a, b) => (b.is_new - a.is_new) || (new Date(b.created_at) - new Date(a.created_at))).slice(0, 8);
  const popular = [...vis].sort((a, b) => b.views - a.views).slice(0, 8);
  const featured = vis.filter(p => p.featured).slice(0, 8);
  const last = C.store.get("last", "");
  const lastP = last.startsWith("#/p/") ? byCode(decodeURIComponent(last.slice(4))) : null;
  app.innerHTML = `
  <section class="hero">
    <img src="${esc(C.img(hero, 1800))}" srcset="${esc(C.srcset(hero))}" sizes="100vw" alt="جلسة كنب فاخرة" fetchpriority="high">
    <div class="wrap fade">
      <div class="brand">ARJWAN HOME</div>
      <h1>${esc(S.settings.tagline || "اختر جلستك… وصمّم مساحتك")}</h1>
      <p>تصفّح تصاميم أطقم الكنب والجلسات، احفظ ما يعجبك، قارن بينها، ثم أرسل اختيارك لنا مباشرة.</p>
      <div class="row"><a class="btn gold" href="#/all">استكشف التصاميم</a><a class="btn ghost" href="${esc(waLink("السلام عليكم، أتواصل معكم من كتالوج أرجوان هوم."))}" target="_blank" rel="noopener">تواصل مع المعرض</a></div>
    </div>
  </section>
  ${lastP ? `<div class="wrap" style="padding-top:18px"><a class="chip" href="#/p/${encodeURIComponent(lastP.code)}" style="text-decoration:none">↩ تابع من حيث توقفت: ${esc(lastP.name)}</a></div>` : ""}
  <section class="sec"><div class="wrap">
    <div class="sec-h"><div><h2>أقسام التصاميم</h2><p>اختر نوع الجلسة التي تناسب مساحتك</p></div><a href="#/all">كل التصاميم ←</a></div>
    <div class="cats">${S.cats.map(c => {
      const ps = vis.filter(p => p.category_id === c.id), u = ps.find(firstImg);
      return u ? `<a class="cat fade" href="#/c/${esc(c.slug)}"><img loading="lazy" src="${esc(C.img(firstImg(u), 700))}" alt=""><div><h3>${esc(c.name)}</h3><span>${ps.length} تصميم</span></div></a>`
        : `<div class="cat empty"><div><h3 style="font-size:19px">${esc(c.name)}</h3><span>تصاميم قريباً</span></div></div>`;
    }).join("")}</div>
  </div></section>
  ${row("أحدث الموديلات", "آخر ما أُضيف إلى الكتالوج", latest)}
  ${featured.length ? row("التصاميم المميزة", "مختارات المعرض", featured, true) : ""}
  ${row("الأكثر مشاهدة", "التصاميم التي يتصفحها العملاء أكثر", popular)}
  <section class="sec" style="background:var(--ink);color:var(--cream)"><div class="wrap" style="display:grid;gap:18px;justify-items:start">
    <h2 style="font-size:clamp(26px,3.4vw,38px)">كيف تختار وتعتمد تصميمك؟</h2>
    <div class="grid" style="width:100%;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))">
      ${[["تصفّح", "افتح أي تصميم وشاهد صوره وتفاصيله."], ["احفظ", "اضغط ♡ لإضافة ما يعجبك إلى اختياراتك."], ["قارن", "ضع حتى 4 تصاميم جنباً إلى جنب."], ["اعتمد", "حدّد اللون والمقاس وأرسل اختيارك عبر واتساب."]].map((s, i) => `<div><div style="font-family:var(--f-d);font-size:30px;color:var(--gold2)">${i + 1}</div><h3 style="font-size:20px;margin:4px 0">${s[0]}</h3><p class="muted" style="color:var(--stone);margin:0">${s[1]}</p></div>`).join("")}
    </div>
    <a class="btn gold" href="#/all">ابدأ الآن</a>
  </div></section>`;
}
function row(title, sub, list, alt) {
  if (!list.length) return "";
  return `<section class="sec" ${alt ? 'style="background:var(--sand)"' : ""}><div class="wrap"><div class="sec-h"><div><h2>${title}</h2><p>${sub}</p></div><a href="#/all">عرض الكل ←</a></div><div class="grid">${list.map(card).join("")}</div></div></section>`;
}

/* ---------- all / category ---------- */
function catView(r) { const c = S.cats.find(c => c.slug === r.arg); all({ q: new URLSearchParams(c ? "cat=" + c.slug : "") }); }
function all(r) {
  const st = { q: r.q.get("q") || "", cat: r.q.get("cat") || "", tone: r.q.get("tone") || "", flag: r.q.get("flag") || "" };
  const tones = [...new Set(S.prods.map(p => p.tone).filter(Boolean))].sort();
  const cat = S.cats.find(c => c.slug === st.cat);
  app.innerHTML = `<section class="sec" style="padding-top:34px"><div class="wrap">
    <div class="sec-h"><div><h2>${esc(cat ? cat.name : "كل التصاميم")}</h2><p id="cnt"></p></div></div>
    <div class="scroll-tabs"><a href="#/all" class="${!st.cat ? "on" : ""}" data-cat="">الكل</a>${S.cats.map(c => `<a href="#/c/${esc(c.slug)}" data-cat="${esc(c.slug)}" class="${st.cat === c.slug ? "on" : ""}">${esc(c.name)}</a>`).join("")}</div>
    <div class="toolbar">
      <input class="in q" id="q" type="search" placeholder="ابحث باسم الموديل أو رقمه (مثل AH-012)" value="${esc(st.q)}" aria-label="بحث">
      <select class="in" id="fcat" aria-label="القسم"><option value="">كل الأقسام</option>${S.cats.map(c => `<option value="${esc(c.slug)}" ${st.cat === c.slug ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
      <select class="in" id="ftone" aria-label="اللون"><option value="">كل الألوان</option>${tones.map(t => `<option ${st.tone === t ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
      <select class="in" id="fflag" aria-label="التصنيف"><option value="">الكل</option><option value="new" ${st.flag === "new" ? "selected" : ""}>الجديد</option><option value="featured" ${st.flag === "featured" ? "selected" : ""}>المميز</option><option value="popular" ${st.flag === "popular" ? "selected" : ""}>الأكثر مشاهدة</option></select>
    </div>
    <div class="grid" id="res"></div>
  </div></section>`;
  const draw = () => {
    const q = $("#q").value.trim().toLowerCase(), c = $("#fcat").value, t = $("#ftone").value, f = $("#fflag").value;
    const cc = S.cats.find(x => x.slug === c);
    let list = S.prods.filter(p => (!cc || p.category_id === cc.id) && (!t || p.tone === t) && (f !== "new" || p.is_new) && (f !== "featured" || p.featured)
      && (!q || (p.name + " " + p.code + " " + (p.description || "") + " " + (p.tone || "")).toLowerCase().includes(q)));
    if (f === "popular") list = [...list].sort((a, b) => b.views - a.views);
    $("#res").innerHTML = list.length ? list.map(card).join("") : `<div class="empty-state" style="grid-column:1/-1"><h3>لا توجد تصاميم مطابقة</h3><p>جرّب كلمة بحث أخرى أو أزل بعض الفلاتر.</p></div>`;
    $("#cnt").textContent = list.length + " تصميم";
    const qs = new URLSearchParams(); if (q) qs.set("q", q); if (c) qs.set("cat", c); if (t) qs.set("tone", t); if (f) qs.set("flag", f);
    const nh = "#/all" + (qs.toString() ? "?" + qs : "");
    if (location.hash !== nh) { history.replaceState(null, "", nh); lastKey = nh; }
    document.querySelectorAll(".scroll-tabs a").forEach(a => a.classList.toggle("on", a.dataset.cat === c));
  };
  let tm; $("#q").addEventListener("input", () => { clearTimeout(tm); tm = setTimeout(draw, 160); });
  ["#fcat", "#ftone", "#fflag"].forEach(s => $(s).addEventListener("change", draw));
  document.querySelectorAll(".scroll-tabs a").forEach(a => a.addEventListener("click", e => { e.preventDefault(); $("#fcat").value = a.dataset.cat; draw(); }));
  draw();
  if (r.q.get("focus")) $("#q").focus();
}

/* ---------- product ---------- */
function product(r) {
  const p = byCode(r.arg);
  if (!p) { app.innerHTML = `<div class="wrap empty-state"><h3>هذا التصميم غير متوفر</h3><p>ربما أُخفي أو حُذف من الكتالوج.</p><a class="btn" href="#/all">تصفّح التصاميم</a></div>`; return; }
  try { const k = "arj_v_" + p.id; if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, 1); sb.rpc("add_view", { pid: p.id }).then(() => {}); } } catch (e) {}
  const cat = catOf(p), imgs = p.images || [];
  const sp = (label, v) => `<div><dt>${label}</dt><dd>${v ? esc(v) : '<em class="na">يُحدَّد عند التواصل مع المعرض</em>'}</dd></div>`;
  const price = p.show_price && p.price != null ? `<div class="price">${Number(p.price).toLocaleString("en")} ر.س</div>` : `<div class="muted">السعر يُحدَّد بالتنسيق مع المعرض حسب المقاس والخامة.</div>`;
  const related = S.prods.filter(x => x.category_id === p.category_id && x.code !== p.code).slice(0, 4);
  app.innerHTML = `<div class="wrap">
    <div class="muted" style="padding-top:20px"><a href="#/">الرئيسية</a> / ${cat ? `<a href="#/c/${esc(cat.slug)}">${esc(cat.name)}</a> / ` : ""}<span dir="ltr">${esc(p.code)}</span></div>
    <div class="pp">
      <div class="gal">
        <div class="gal-wrap">
          <div class="main" id="gm">${imgs.map((im, i) => `<div><img src="${esc(C.img(im.url, 1200))}" srcset="${esc(C.srcset(im.url))}" sizes="(max-width:900px) 100vw, 700px" alt="${esc(p.name)} - صورة ${i + 1}" data-i="${i}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}></div>`).join("") || '<div></div>'}</div>
          ${imgs.length > 1 ? `<button class="icon-btn nav prev" id="gp" aria-label="السابق">${ICON.prev}</button><button class="icon-btn nav next" id="gn" aria-label="التالي">${ICON.next}</button>` : ""}
          ${p.illustrative ? '<span class="chip ill" style="position:absolute;bottom:10px;inset-inline-start:10px">صورة توضيحية</span>' : ""}
        </div>
        ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((im, i) => `<button data-t="${i}" class="${i ? "" : "on"}" aria-label="صورة ${i + 1}"><img loading="lazy" src="${esc(C.img(im.url, 200))}" alt=""></button>`).join("")}</div>` : ""}
      </div>
      <div class="info fade">
        <span class="code">${esc(p.code)}</span>
        <div class="row" style="margin-top:6px">${cat ? `<span class="chip">${esc(cat.name)}</span>` : ""}${p.is_new ? '<span class="chip gold">جديد</span>' : ""}${p.featured ? '<span class="chip dark">مميز</span>' : ""}</div>
        <h1>${esc(p.name)}</h1>
        <p class="desc">${esc(p.description || "")}</p>
        ${price}
        <dl class="specs">
          ${sp("نوع القماش", p.fabric)}
          ${sp("الألوان المتاحة", (p.colors || []).join("، "))}
          ${sp("المقاسات", p.sizes)}
          ${sp("الخامات والتشطيب", p.materials)}
        </dl>
        <div class="muted">✓ يمكن طلب مقاس أو لون أو قماش مخصص لهذا التصميم.</div>
        ${p.illustrative ? '<div class="ill-note">الصورة توضيحية لفكرة التصميم، والتنفيذ النهائي والمواصفات يتم الاتفاق عليها مع المعرض.</div>' : ""}
        <div class="cta">
          <button class="btn gold wide" id="choose">${isFav(p.code) && fav.find(f => f.code === p.code).chosen ? "✓ تم اختيار هذا التصميم" : "اختر هذا التصميم"}</button>
          <button class="btn ghost" id="favB">${isFav(p.code) ? "♥ في اختياراتي" : "♡ أضف للمفضلة"}</button>
          <button class="btn ghost" id="cmpB">${cmp.includes(p.code) ? "✓ في المقارنة" : "قارن"}</button>
          <a class="btn wa wide" target="_blank" rel="noopener" href="${esc(waLink(`السلام عليكم، أستفسر عن التصميم ${p.code} - ${p.name}\n${prodUrl(p)}`))}">استفسر عن هذا التصميم عبر واتساب</a>
          <a class="btn ghost wide" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`${p.name} (${p.code}) — أرجوان هوم\n${prodUrl(p)}`)}">${ICON.share.replace("<svg", '<svg width="18" height="18"')} شارك التصميم</a>
        </div>
      </div>
    </div>
    ${related.length ? `<div class="sec-h"><h2 style="font-size:26px">تصاميم مشابهة</h2></div><div class="grid" style="margin-bottom:60px">${related.map(card).join("")}</div>` : ""}
  </div>`;
  const gm = $("#gm");
  const go = i => { const n = gm.children.length; i = (i + n) % n; gm.children[i].scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" }); };
  const cur = () => Math.round(Math.abs(gm.scrollLeft) / gm.clientWidth);
  if ($("#gp")) { $("#gp").onclick = () => go(cur() - 1); $("#gn").onclick = () => go(cur() + 1); }
  gm.addEventListener("scroll", () => { const i = cur(); document.querySelectorAll(".thumbs button").forEach((b, j) => b.classList.toggle("on", i === j)); }, { passive: true });
  document.querySelectorAll(".thumbs button").forEach(b => b.onclick = () => go(+b.dataset.t));
  gm.addEventListener("click", e => { const im = e.target.closest("img"); if (im) lightbox(imgs, +im.dataset.i); });
  $("#favB").onclick = () => { toggleFav(p.code); product(r); };
  $("#cmpB").onclick = () => { toggleCmp(p.code); product(r); };
  $("#choose").onclick = () => {
    if (!isFav(p.code)) fav.push({ code: p.code, chosen: true, color: "", fabric: "", size: "", note: "" });
    else fav.find(f => f.code === p.code).chosen = true;
    saveFav(); C.toast("تم اختيار التصميم — حدّد التفاصيل ثم أرسل اعتمادك"); location.hash = "#/list";
  };
  const keys = e => { if (!document.body.contains(gm)) return removeEventListener("keydown", keys); if (e.key === "ArrowLeft") go(cur() + 1); if (e.key === "ArrowRight") go(cur() - 1); };
  addEventListener("keydown", keys);
}
function lightbox(imgs, i) {
  const d = document.createElement("div"); d.className = "lb";
  const draw = () => d.innerHTML = `<img src="${esc(C.img(imgs[i].url, 2000))}" alt=""><button class="icon-btn x" aria-label="إغلاق">${ICON.x}</button>${imgs.length > 1 ? `<button class="icon-btn" style="position:absolute;inset-inline-start:12px;top:50%" data-d="-1" aria-label="السابق">${ICON.prev}</button><button class="icon-btn" style="position:absolute;inset-inline-end:12px;top:50%" data-d="1" aria-label="التالي">${ICON.next}</button>` : ""}`;
  draw(); document.body.appendChild(d);
  const close = () => { d.remove(); removeEventListener("keydown", k); };
  const k = e => { if (e.key === "Escape") close(); };
  addEventListener("keydown", k);
  d.onclick = e => { const b = e.target.closest("[data-d]"); if (b) { i = (i + +b.dataset.d + imgs.length) % imgs.length; draw(); } else if (e.target === d || e.target.closest(".x")) close(); };
}

/* ---------- my list ---------- */
function optField(p, f, key, label) {
  const v = esc(f[key] || "");
  if (key === "color" && p.colors && p.colors.length) {
    return `<label class="f">${label}<select class="in" data-k="color" data-c="${esc(p.code)}"><option value="">— اختر —</option>${p.colors.map(c => `<option ${f.color === c ? "selected" : ""}>${esc(c)}</option>`).join("")}<option value="لون مخصص" ${f.color === "لون مخصص" ? "selected" : ""}>لون مخصص (أكتبه بالملاحظات)</option></select></label>`;
  }
  const ph = { color: "مثال: بيج فاتح", fabric: p.fabric || "مثال: مخمل / كتان", size: p.sizes || "مثال: 3+2+1 أو 320×220 سم" }[key];
  return `<label class="f">${label}<input class="in" data-k="${key}" data-c="${esc(p.code)}" value="${v}" placeholder="${esc(ph)}" maxlength="120"></label>`;
}
function list() {
  const items = fav.map(f => ({ f, p: byCode(f.code) })).filter(x => x.p);
  const chosen = items.filter(x => x.f.chosen).length;
  app.innerHTML = `<section class="sec" style="padding-top:34px"><div class="wrap">
    <div class="steps"><span class="on">1. اختياراتي</span><span>2. بياناتك</span><span>3. المراجعة والإرسال</span></div>
    <div class="sec-h"><div><h2>اختياراتي</h2><p>علّم التصاميم التي تريد اعتمادها، وحدّد اللون والقماش والمقاس إن رغبت.</p></div>${items.length > 1 ? '<a href="#/compare" id="cmpAll">قارن اختياراتي ←</a>' : ""}</div>
    ${items.length ? items.map(({ f, p }) => `<div class="sel-item ${f.chosen ? "chosen" : ""}" data-row="${esc(p.code)}">
      <a href="#/p/${encodeURIComponent(p.code)}"><img src="${esc(C.img(firstImg(p), 300))}" alt="${esc(p.name)}" loading="lazy"></a>
      <div>
        <div class="row" style="justify-content:space-between"><div><b>${esc(p.name)}</b> <span class="muted" dir="ltr">${esc(p.code)}</span></div>
        <button class="btn ghost sm" data-del="${esc(p.code)}">إزالة</button></div>
        <label class="toggle"><input type="checkbox" data-ch="${esc(p.code)}" ${f.chosen ? "checked" : ""}> اعتمد هذا التصميم</label>
        <div class="opts">
          ${optField(p, f, "color", "اللون")}${optField(p, f, "fabric", "القماش")}${optField(p, f, "size", "المقاس")}
          <label class="f full">ملاحظة على هذا التصميم<input class="in" data-k="note" data-c="${esc(p.code)}" value="${esc(f.note || "")}" maxlength="300" placeholder="أي تعديل تريده على التصميم"></label>
        </div>
      </div></div>`).join("")
      : `<div class="empty-state"><h3>قائمتك فارغة</h3><p>اضغط ♡ على أي تصميم يعجبك ليظهر هنا.</p><a class="btn" href="#/all">تصفّح التصاميم</a></div>`}
  </div></section>
  ${items.length ? `<div class="sticky-bar"><div class="wrap"><span id="chN">${chosen} تصميم معتمد من ${items.length}</span><a class="btn gold" id="next" href="#/checkout">التالي: بياناتك ←</a></div></div>` : ""}`;
  const upd = () => { const n = fav.filter(f => f.chosen).length; const el = $("#chN"); if (el) el.textContent = `${n} تصميم معتمد من ${fav.length}`; };
  app.querySelectorAll("[data-k]").forEach(el => el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
    const f = fav.find(x => x.code === el.dataset.c); f[el.dataset.k] = el.value.slice(0, 300); C.store.set("fav", fav);
  }));
  app.querySelectorAll("[data-ch]").forEach(el => el.addEventListener("change", () => {
    fav.find(x => x.code === el.dataset.ch).chosen = el.checked; saveFav();
    el.closest(".sel-item").classList.toggle("chosen", el.checked); upd();
  }));
  app.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { fav = fav.filter(f => f.code !== b.dataset.del); saveFav(); list(); });
  const cmpAll = $("#cmpAll"); if (cmpAll) cmpAll.onclick = e => { e.preventDefault(); cmp = items.slice(0, 4).map(x => x.p.code); saveCmp(); location.hash = "#/compare"; };
  const nx = $("#next"); if (nx) nx.onclick = e => { if (!fav.some(f => f.chosen)) { e.preventDefault(); C.toast("علّم تصميماً واحداً على الأقل بـ «اعتمد هذا التصميم»", true); } };
}

/* ---------- compare ---------- */
function compare() {
  const ps = cmp.map(byCode).filter(Boolean);
  const rows = [["الصورة", p => `<a href="#/p/${encodeURIComponent(p.code)}"><img src="${esc(C.img(firstImg(p), 500))}" alt="${esc(p.name)}" loading="lazy"></a>`],
    ["الموديل", p => `<b>${esc(p.name)}</b><div class="muted" dir="ltr">${esc(p.code)}</div>`],
    ["القسم", p => esc((catOf(p) || {}).name || "")], ["اللون في الصورة", p => esc(p.tone || "—")],
    ["القماش", p => esc(p.fabric || "يُحدَّد لاحقاً")], ["الألوان المتاحة", p => esc((p.colors || []).join("، ") || "حسب الطلب")],
    ["المقاسات", p => esc(p.sizes || "حسب الطلب")], ["الخامات", p => esc(p.materials || "يُحدَّد لاحقاً")],
    ["السعر", p => p.show_price && p.price != null ? Number(p.price).toLocaleString("en") + " ر.س" : "عند التواصل"],
    ["", p => `<div class="row"><button class="btn gold sm" data-pick="${esc(p.code)}">${isFav(p.code) && fav.find(f => f.code === p.code).chosen ? "✓ مختار" : "اختر"}</button><button class="btn ghost sm" data-rm="${esc(p.code)}">إزالة</button></div>`]];
  app.innerHTML = `<section class="sec" style="padding-top:34px"><div class="wrap">
    <div class="sec-h"><div><h2>المقارنة</h2><p>قارن حتى 4 تصاميم جنباً إلى جنب</p></div>${ps.length ? '<a href="#" id="clr">مسح المقارنة</a>' : ""}</div>
    ${ps.length ? `<div class="cmp"><table><tbody>${rows.map(([l, fn]) => `<tr><th>${l}</th>${ps.map(p => `<td>${fn(p)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
      : `<div class="empty-state"><h3>لا توجد تصاميم في المقارنة</h3><p>اضغط زر المقارنة على بطاقات التصاميم لإضافتها هنا.</p><a class="btn" href="#/all">تصفّح التصاميم</a></div>`}
  </div></section>`;
  app.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { cmp = cmp.filter(c => c !== b.dataset.rm); saveCmp(); compare(); });
  app.querySelectorAll("[data-pick]").forEach(b => b.onclick = () => {
    const c = b.dataset.pick; if (!isFav(c)) fav.push({ code: c, chosen: true, color: "", fabric: "", size: "", note: "" }); else fav.find(f => f.code === c).chosen = true;
    saveFav(); C.toast("تم الاختيار"); compare();
  });
  const clr = $("#clr"); if (clr) clr.onclick = e => { e.preventDefault(); cmp = []; saveCmp(); compare(); };
}

/* ---------- checkout ---------- */
function normPhone(v) {
  let d = String(v).replace(/[^\d+]/g, "").replace(/[٠-٩]/g, x => "٠١٢٣٤٥٦٧٨٩".indexOf(x));
  d = d.replace(/^\+/, "").replace(/^00/, "");
  if (/^05\d{8}$/.test(d)) d = "966" + d.slice(1);
  if (/^5\d{8}$/.test(d)) d = "966" + d;
  return d;
}
function checkout(r) {
  const items = fav.filter(f => f.chosen && byCode(f.code));
  if (!items.length) { location.hash = "#/list"; return; }
  const step = r.arg === "review" ? 2 : 1;
  if (step === 1) {
    app.innerHTML = `<section class="sec" style="padding-top:34px"><div class="wrap">
      <div class="steps"><span>1. اختياراتي</span><span class="on">2. بياناتك</span><span>3. المراجعة والإرسال</span></div>
      <h2 style="margin-bottom:18px">بياناتك للتواصل</h2>
      <form class="form" id="cf" novalidate>
        <label class="f">الاسم *<input class="in" name="name" required maxlength="80" value="${esc(cust.name)}" autocomplete="name"><span class="err" data-e="name"></span></label>
        <label class="f">رقم الجوال *<input class="in" name="phone" required inputmode="tel" dir="ltr" maxlength="20" placeholder="05xxxxxxxx" value="${esc(cust.phone)}" autocomplete="tel"><span class="err" data-e="phone"></span></label>
        <label class="f full">المدينة / الحي<input class="in" name="city" maxlength="60" value="${esc(cust.city)}"></label>
        <label class="f full">ملاحظات وطلبات خاصة<textarea class="in" name="notes" maxlength="2000" placeholder="مثل: موعد التوصيل المفضل، مقاس المجلس، تعديلات على التصميم…">${esc(cust.notes)}</textarea></label>
        <div class="full row"><a class="btn ghost" href="#/list">→ رجوع</a><button class="btn gold" type="submit">مراجعة الملخص ←</button></div>
      </form></div></section>`;
    const fm = $("#cf");
    fm.addEventListener("input", () => { cust = Object.fromEntries(new FormData(fm)); C.store.set("cust", cust); });
    fm.onsubmit = e => {
      e.preventDefault(); cust = Object.fromEntries(new FormData(fm)); C.store.set("cust", cust);
      let ok = true; fm.querySelectorAll(".err").forEach(x => x.textContent = "");
      if (cust.name.trim().length < 2) { fm.querySelector('[data-e="name"]').textContent = "اكتب اسمك (حرفان على الأقل)"; ok = false; }
      if (!/^\d{8,15}$/.test(normPhone(cust.phone))) { fm.querySelector('[data-e="phone"]').textContent = "رقم الجوال غير صحيح"; ok = false; }
      if (ok) location.hash = "#/checkout/review";
    };
    return;
  }
  // review
  if (cust.name.trim().length < 2 || !/^\d{8,15}$/.test(normPhone(cust.phone))) { location.hash = "#/checkout"; return; }
  const order = buildOrder(items);
  app.innerHTML = `<section class="sec" style="padding-top:34px"><div class="wrap">
    <div class="steps"><span>1. اختياراتي</span><span>2. بياناتك</span><span class="on">3. المراجعة والإرسال</span></div>
    <h2 style="margin-bottom:18px">راجع ملخص اختياراتك</h2>
    ${summaryHtml(order)}
    <div class="row no-print" style="margin-top:20px"><a class="btn ghost" href="#/checkout">→ تعديل البيانات</a><button class="btn gold" id="send">إرسال اعتمادي إلى أرجوان هوم</button></div>
  </div></section>`;
  $("#send").onclick = async () => {
    const b = $("#send"); b.disabled = true; b.textContent = "جارٍ الإرسال…";
    const { error } = await sb.from("orders").insert({ id: order.id, ref: order.ref, customer_name: order.name, phone: order.phone, city: order.city || null, notes: order.notes || null, items: order.items });
    if (error) { b.disabled = false; b.textContent = "إرسال اعتمادي إلى أرجوان هوم"; C.toast("تعذّر حفظ الطلب، تأكد من الاتصال وحاول مجدداً", true); console.error(error); return; }
    C.store.set("lastOrder", order);
    fav = fav.filter(f => !f.chosen); saveFav();
    location.hash = "#/done/" + order.ref;
    setTimeout(() => { const w = $("#waSend"); if (w) w.focus(); }, 300);
  };
}
function buildOrder(items) {
  const ref = Array.from(crypto.getRandomValues(new Uint8Array(4)), x => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 32]).join("") + Date.now().toString(36).slice(-2).toUpperCase();
  return {
    id: crypto.randomUUID(), ref, date: new Date().toISOString(),
    name: cust.name.trim(), phone: normPhone(cust.phone), city: (cust.city || "").trim(), notes: (cust.notes || "").trim(),
    items: items.map(f => { const p = byCode(f.code); return { id: p.id, code: p.code, name: p.name, image: firstImg(p), color: f.color || "", fabric: f.fabric || "", size: f.size || "", note: f.note || "" }; })
  };
}
function summaryHtml(o) {
  return `<div class="summary">
    <div class="hd"><div><b style="font-family:var(--f-d);letter-spacing:.15em;direction:ltr;display:inline-block">ARJWAN HOME</b><div class="muted">ملخص اختيار التصاميم</div></div>
      <div style="text-align:end"><div>رقم الطلب: <b dir="ltr">${esc(o.ref)}</b></div><div class="muted">${esc(C.fmtDate(o.date))}</div></div></div>
    <dl><dt>الاسم</dt><dd>${esc(o.name)}</dd><dt>الجوال</dt><dd dir="ltr" style="text-align:end">+${esc(o.phone)}</dd>${o.city ? `<dt>المدينة</dt><dd>${esc(o.city)}</dd>` : ""}</dl>
    <h3 style="font-size:18px;margin:18px 0 4px">التصاميم المختارة (${o.items.length})</h3>
    ${o.items.map(it => `<div class="it"><img src="${esc(C.img(it.image, 300))}" alt="${esc(it.name)}"><div><b>${esc(it.name)}</b> <span class="muted" dir="ltr">${esc(it.code)}</span>
      <dl><dt>اللون</dt><dd>${esc(it.color || "—")}</dd><dt>القماش</dt><dd>${esc(it.fabric || "—")}</dd><dt>المقاس</dt><dd>${esc(it.size || "—")}</dd>${it.note ? `<dt>ملاحظة</dt><dd>${esc(it.note)}</dd>` : ""}</dl></div></div>`).join("")}
    ${o.notes ? `<h3 style="font-size:18px;margin:16px 0 4px">ملاحظات العميل</h3><p style="margin:0;white-space:pre-wrap">${esc(o.notes)}</p>` : ""}
    <p class="disclaimer">اختيار التصميم لا يعني تأكيد السعر أو إتمام الشراء؛ الاعتماد النهائي والتسعير يتمّان بالتنسيق مع المعرض.</p>
  </div>`;
}
function waText(o) {
  return [`*طلب اعتماد تصاميم — أرجوان هوم*`, `رقم الطلب: ${o.ref}`, `التاريخ: ${C.fmtDate(o.date)}`, ``, `الاسم: ${o.name}`, `الجوال: +${o.phone}`, o.city ? `المدينة: ${o.city}` : "", ``,
    `*التصاميم المختارة:*`, ...o.items.map((it, i) => [`${i + 1}) ${it.code} — ${it.name}`, it.color ? `   اللون: ${it.color}` : "", it.fabric ? `   القماش: ${it.fabric}` : "", it.size ? `   المقاس: ${it.size}` : "", it.note ? `   ملاحظة: ${it.note}` : "", `   ${baseUrl()}#/p/${encodeURIComponent(it.code)}`].filter(Boolean).join("\n")),
    o.notes ? `\n*ملاحظات:* ${o.notes}` : ""].filter(x => x !== "").join("\n").replace(/\n{3,}/g, "\n\n");
}
function done(r) {
  const o = C.store.get("lastOrder", null);
  if (!o || o.ref !== r.arg) { app.innerHTML = `<div class="wrap empty-state"><h3>لم نجد هذا الملخص على هذا الجهاز</h3><a class="btn" href="#/">الرئيسية</a></div>`; return; }
  app.innerHTML = `<section class="sec" style="padding-top:34px"><div class="wrap">
    <div class="no-print" style="background:var(--white);border:1px solid var(--gold);border-radius:18px;padding:20px;margin-bottom:20px;max-width:860px">
      <h2 style="font-size:26px">✓ تم حفظ اختيارك</h2>
      <p style="margin:8px 0 14px">الخطوة الأخيرة: أرسل الملخص إلى أرجوان هوم عبر واتساب ليتواصل معك المعرض.</p>
      <div class="row"><a class="btn wa" id="waSend" target="_blank" rel="noopener" href="${esc(waLink(waText(o)))}">إرسال الملخص عبر واتساب</a>
      <button class="btn ghost" id="pr">طباعة / حفظ PDF</button><button class="btn ghost" id="cp">نسخ الملخص</button></div>
    </div>
    ${summaryHtml(o)}
    <div class="no-print" style="margin-top:20px"><a class="btn ghost" href="#/all">متابعة التصفح</a></div>
  </div></section>`;
  $("#pr").onclick = () => window.print();
  $("#cp").onclick = async () => { try { await navigator.clipboard.writeText(waText(o)); C.toast("تم نسخ الملخص"); } catch (e) { C.toast("تعذّر النسخ", true); } };
}

badges();
load();
}
