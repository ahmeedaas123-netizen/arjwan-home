{
const C = window.ARJ, sb = C.sb, esc = C.esc, $ = s => document.querySelector(s), R = window.Recolor;
const app = $("#app");
const S = { cats: [], prods: [], cols: [], fabs: [], links: [], settings: { whatsapp: "966546745618", tagline: "اختر جلستك… وصمّم مساحتك", show_unapproved: true }, loaded: false };
let mine = C.store.get("mine", []);   // [{id, code, name, fabric:{id,code,name,col,color,img}|null, img (dataURL), date}]

const ICON = {
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 6 6 6-6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 6-6 6 6 6"/></svg>'
};
const waNum = () => String(S.settings.whatsapp || "").replace(/\D/g, "");
const baseUrl = () => location.origin + location.pathname;
const waLink = (text, num) => `https://wa.me/${num ?? waNum()}?text=${encodeURIComponent(text)}`;
const byCode = code => S.prods.find(p => p.code === code);
const catOf = p => S.cats.find(c => c.id === p.category_id);
const firstImg = p => (p.images && p.images[0] && p.images[0].url) || "";
const FABRIC_ON = false; // أدوات تجربة الأقمشة — تُفعَّل لاحقاً
const hasMask = p => FABRIC_ON && (p.images || []).some(i => i.mask);
const fabById = id => S.fabs.find(f => f.id === id);
const colOf = f => S.cols.find(c => c.id === f.collection_id);
const swStyle = f => f.image_url ? `background-image:url('${esc(C.img(f.image_url, 160))}');background-color:${esc(f.color)}` : `background:${esc(f.color)}`;
const saveMine = () => { try { localStorage.setItem("arj_mine", JSON.stringify(mine)); } catch (e) { C.toast("مساحة الحفظ ممتلئة، احذف بعض التصاميم القديمة", true); } badge(); };
const badge = () => { const b = $("#mineN"); if (!b) return; b.hidden = !mine.length; b.textContent = mine.length; };
function dataURLtoBlob(u) { const [h, d] = u.split(","); const bin = atob(d); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: h.match(/:(.*?);/)[1] }); }

/* ---------- data ---------- */
async function load() {
  try { const c = sessionStorage.getItem("arj_data3"); if (c) { Object.assign(S, JSON.parse(c)); S.loaded = true; chrome(); render(); } } catch (e) {}
  const [c, p, s, fc, fb, pc] = await Promise.all([
    sb.from("categories").select("*").order("sort"),
    sb.from("products").select("id,code,name,category_id,description,is_new,featured,illustrative,source,approved,sort,views,images,tone,created_at").order("sort").order("created_at"),
    sb.from("settings").select("*"),
    sb.from("fabric_collections").select("*").order("sort"),
    sb.from("fabrics").select("id,collection_id,code,name,image_url,color,sort").order("sort"),
    sb.from("product_collections").select("*")
  ]);
  if (c.error || p.error) {
    if (!S.loaded) app.innerHTML = `<div class="wrap empty-state"><h3>تعذّر تحميل المعرض</h3><p>تحقق من اتصال الإنترنت ثم أعد المحاولة.</p><button class="btn" onclick="location.reload()">إعادة المحاولة</button></div>`;
    return;
  }
  (s.data || []).forEach(r => S.settings[r.key] = r.value);
  const showAll = S.settings.show_unapproved !== false && S.settings.show_unapproved !== "false";
  S.cats = c.data; S.prods = p.data.filter(x => showAll || x.source !== "web" || x.approved);
  S.cols = fc.data || []; S.fabs = fb.data || []; S.links = pc.data || [];
  S.loaded = true;
  try { sessionStorage.setItem("arj_data3", JSON.stringify({ cats: S.cats, prods: S.prods, cols: S.cols, fabs: S.fabs, links: S.links, settings: S.settings })); } catch (e) {}
  chrome(); render(true);
}
function chrome() {
  const n = waNum(); const l = waLink("السلام عليكم، أتواصل معكم من معرض أرجوان هوم الإلكتروني.");
  $("#fab").href = l; const hw = $("#hdrWa"); if (hw) hw.href = l; const ft = $("#ftWa"); ft.href = l; ft.textContent = "+" + n;
  if (S.settings.logo_url) $("#logoImg").innerHTML = `<img src="${esc(S.settings.logo_url)}" alt="شعار أرجوان هوم">`;
}

/* ---------- router ---------- */
function parse() {
  const h = location.hash.replace(/^#\/?/, ""); const [path, qs] = h.split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] || "home", arg: parts[1], q: new URLSearchParams(qs || "") };
}
let lastKey = "";
function render(refresh) {
  if (!S.loaded) return;
  const r = parse(), key = location.hash;
  if (refresh && r.name === "p" && lastKey === key) return; // don't rebuild the viewer while trying fabrics
  if (lastKey && !refresh) try { sessionStorage.setItem("arj_sc_" + lastKey, scrollY); } catch (e) {}
  closeSheet();
  const RT = { home, s: section, all, c: catView, p: product, mine: minePage };
  curSec = r.name === "s" ? (SECS[r.arg] ? r.arg : "sofa") : r.name === "c" ? secOfCat(S.cats.find(x => x.slug === r.arg)) : r.name === "p" && byCode(r.arg) ? secOfProd(byCode(r.arg)) : "";
  (RT[r.name] || home)(r); markNav();
  document.body.classList.toggle("fab-off", r.name === "p");
  document.querySelectorAll("nav.links a").forEach(a => a.classList.toggle("on", a.dataset.r === r.name));
  if (key !== lastKey) { let y = 0; try { y = +sessionStorage.getItem("arj_sc_" + key) || 0; } catch (e) {} scrollTo(0, r.name === "p" ? 0 : y); }
  lastKey = key; C.store.set("last", key);
}
addEventListener("hashchange", () => render());

/* ---------- gallery item ---------- */
function item(p) {
  const u = firstImg(p), cat = catOf(p);
  return `<a class="item fade" href="#/p/${encodeURIComponent(p.code)}">
    <div class="ph">${u ? `<img loading="lazy" src="${esc(C.img(u, 1200))}" srcset="${esc(C.srcset(u))}" sizes="(max-width:800px) 100vw, 760px" alt="${esc(p.name)}">` : ""}
      <span class="tags">${p.source === "web" ? '<span class="chip ill">صورة توضيحية</span>' : ""}</span>
      ${hasMask(p) ? '<span class="try">🎨 جرّب الأقمشة</span>' : ""}</div>
    <div class="cap"><h3>${esc(p.name)}</h3><span class="code">${esc(p.code)}</span></div>
    <div class="muted" style="padding:0 4px">${esc(cat ? cat.name : "")}</div></a>`;
}

/* ---------- sections (كنب / خزائن وغرف نوم) ---------- */
const SECS = {
  sofa: { name: "الكنب والجلسات", short: "كنب وجلسات", sub: "أطقم، مجالس، زوايا وجلسات مودرن وكلاسيك", key: "sofa_cover_url" },
  bedroom: { name: "الخزائن وغرف النوم", short: "خزائن وغرف نوم", sub: "غرف نوم متكاملة وخزائن ودواليب بالمقاس", key: "bedroom_cover_url" }
};
const secOfCat = c => (c && c.section) || "sofa";
const secOfProd = p => secOfCat(catOf(p));
const secProds = sec => S.prods.filter(p => secOfProd(p) === sec);
const secCover = sec => {
  if (S.settings[SECS[sec].key]) return S.settings[SECS[sec].key];
  if (sec === "bedroom") { const p = secProds("bedroom").find(firstImg); return p ? firstImg(p) : "https://images.unsplash.com/photo-1633505650701-6104c4fc72c2"; }
  const f = S.prods.find(p => p.code === "AR-049") || S.prods.find(p => p.featured && p.source === "own") || S.prods[0];
  return S.settings.hero_url || firstImg(f);
};
const nCount = n => n + " " + (n > 2 && n < 11 ? "تصاميم" : "تصميم");
function secTile(sec) {
  const u = secCover(sec), n = secProds(sec).length;
  return `<a class="sect fade" href="#/s/${sec}"><img src="${esc(C.img(u, 1400))}" srcset="${esc(C.srcset(u))}" sizes="(max-width:800px) 100vw, 760px" alt="">
    <div><h2>${SECS[sec].name}</h2><p>${SECS[sec].sub}</p><span class="go">${n ? nCount(n) : "قريباً"} <b>←</b></span></div></a>`;
}

/* ---------- home ---------- */
function home() {
  app.innerHTML = `<section class="welcome"><div class="wrap fade">
      <div class="brand">ARJWAN HOME</div>
      <h1>${esc(S.settings.tagline || "اختر جلستك… وصمّم مساحتك")}</h1>
      <p>اختر القسم وتصفّح التصاميم، واللي يعجبك أرسله لنا بضغطة.</p></div></section>
    <section class="sects">${secTile("sofa")}${secTile("bedroom")}</section>`;
}

/* ---------- section page ---------- */
function section(r) {
  const sec = SECS[r.arg] ? r.arg : "sofa", list = secProds(sec);
  const cats = S.cats.filter(c => secOfCat(c) === sec && S.prods.some(p => p.category_id === c.id));
  if (!list.length) {
    const u = secCover(sec);
    app.innerHTML = `<section class="soon"><div class="ph"><img src="${esc(C.img(u, 1400))}" srcset="${esc(C.srcset(u))}" sizes="100vw" alt=""></div>
      <div class="wrap fade"><h1>${SECS[sec].name}</h1><p>نجهّز تصاميم هذا القسم وتنزل هنا قريباً بإذن الله.<br>تبي تفصّل الحين؟ أرسل لنا وش تحتاج ونخدمك.</p>
      <a class="btn wa wide" target="_blank" rel="noopener" href="${esc(waLink("السلام عليكم، أبي أستفسر عن " + SECS[sec].name + " من أرجوان هوم."))}">اسألنا على واتساب</a>
      <a class="btn ghost wide" href="#/s/${sec === "sofa" ? "bedroom" : "sofa"}" style="margin-top:10px">تصفّح ${SECS[sec === "sofa" ? "bedroom" : "sofa"].name}</a></div></section>`;
    return;
  }
  app.innerHTML = `<section class="sec" style="padding-top:26px"><div class="wrap">
    <div class="sec-h"><div><h2>${SECS[sec].name}</h2><p>اختر النوع اللي يناسبك</p></div></div>
    <div class="cats">${cats.map(c => {
      const ps = S.prods.filter(p => p.category_id === c.id), u = firstImg(ps.find(firstImg));
      return `<a class="cat fade" href="#/c/${esc(c.slug)}"><img loading="lazy" src="${esc(C.img(u, 1200))}" srcset="${esc(C.srcset(u))}" sizes="(max-width:800px) 100vw, 760px" alt=""><div><h3>${esc(c.name)}</h3><span>${nCount(ps.length)}</span></div></a>`;
    }).join("")}</div></div></section>
    <div class="wrap" style="text-align:center;padding:4px 18px 50px"><a class="btn gold" href="#/all?sec=${sec}" style="min-width:260px">شاهد كل ${SECS[sec].name}</a></div>`;
}

/* ---------- all / category ---------- */
function catView(r) { all({ q: new URLSearchParams("cat=" + (r.arg || "")) }); }
function all(r) {
  const st = { q: r.q.get("q") || "", cat: r.q.get("cat") || "" };
  const c0 = S.cats.find(x => x.slug === st.cat), sec = c0 ? secOfCat(c0) : (SECS[r.q.get("sec")] ? r.q.get("sec") : "sofa");
  app.innerHTML = `<section class="sec" style="padding-top:22px"><div class="wrap">
    <a class="back" href="#/s/${sec}">→ ${SECS[sec].name}</a>
    <div class="sec-h"><div><h2 id="ttl"></h2><p id="cnt"></p></div></div>
    <div class="tabs-row" id="tabs"><a href="#" data-cat="">الكل</a>${S.cats.filter(c => secOfCat(c) === sec && S.prods.some(p => p.category_id === c.id)).map(c => `<a href="#" data-cat="${esc(c.slug)}">${esc(c.name)}</a>`).join("")}</div>
    <input id="q" type="hidden" value="${esc(st.q)}">
    <div class="gal" id="res"></div></div></section>`;
  let cat = st.cat;
  const draw = () => {
    const q = $("#q").value.trim().toLowerCase(), cc = S.cats.find(x => x.slug === cat);
    const list = S.prods.filter(p => (cc ? p.category_id === cc.id : secOfProd(p) === sec) && (!q || (p.name + " " + p.code).toLowerCase().includes(q)));
    $("#res").innerHTML = list.length ? list.map(item).join("") : `<div class="empty-state" style="grid-column:1/-1"><h3>تصاميم هذا القسم قادمة قريباً</h3><p>تصفّح الأقسام الأخرى حالياً.</p></div>`;
    $("#ttl").textContent = cc ? cc.name : SECS[sec].name; $("#cnt").textContent = nCount(list.length);
    document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("on", a.dataset.cat === cat));
    const qs = new URLSearchParams(); if (q) qs.set("q", q); if (cat) qs.set("cat", cat); else qs.set("sec", sec);
    const nh = "#/all?" + qs; if (location.hash !== nh) { history.replaceState(null, "", nh); lastKey = nh; }
    curSec = sec; markNav();
  };
  let t; $("#q").oninput = () => { clearTimeout(t); t = setTimeout(draw, 150); };
  document.querySelectorAll("#tabs a").forEach(a => a.onclick = e => { e.preventDefault(); cat = a.dataset.cat; draw(); a.scrollIntoView({ inline: "center", block: "nearest" }); });
  draw();
}

/* ---------- bottom nav ---------- */
let curSec = "";
function markNav() { document.querySelectorAll("#bnav a").forEach(a => a.classList.toggle("on", a.dataset.s === curSec)); }

/* ---------- product viewer + fabric try-on ---------- */
let V = null; // current viewer state
function fabricsFor(p) {
  const ids = S.links.filter(l => l.product_id === p.id).map(l => l.collection_id);
  const cols = ids.length ? S.cols.filter(c => ids.includes(c.id)) : S.cols;
  return { cols, fabs: S.fabs.filter(f => cols.some(c => c.id === f.collection_id)) };
}
function product(r) {
  const p = byCode(r.arg);
  if (!p) { app.innerHTML = `<div class="wrap empty-state"><h3>هذا التصميم غير متوفر</h3><a class="btn" href="#/all">تصفّح التصاميم</a></div>`; return; }
  try { const k = "arj_v_" + p.id; if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, 1); sb.rpc("add_view", { pid: p.id }).then(() => {}); } } catch (e) {}
  const cat = catOf(p), imgs = p.images || [], F = fabricsFor(p);
  V = { p, idx: 0, fabric: null, tried: [], scenes: {}, F };
  app.innerHTML = `<div class="wrap">
    <div style="padding-top:12px"><a href="${cat ? "#/c/" + esc(cat.slug) : "#/all"}" class="muted" style="text-decoration:none">→ رجوع</a></div>
    <div class="pv">
      <div>
        <div class="stage" id="stage">
          <div class="slides" id="slides">${imgs.map((im, i) => `<div class="slide" data-i="${i}"><img src="${esc(C.img(im.url, 1600))}" srcset="${esc(C.srcset(im.url))}" sizes="(max-width:960px) 100vw, 900px" alt="${esc(p.name)} — صورة ${i + 1}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}><canvas></canvas></div>`).join("")}</div>
          ${imgs.length > 1 ? `<button class="icon-btn nav prev" id="gp" aria-label="السابق">${ICON.prev}</button><button class="icon-btn nav next" id="gn" aria-label="التالي">${ICON.next}</button>` : ""}
          ${p.source === "web" ? '<span class="chip ill ill">صورة توضيحية</span>' : ""}
          <span class="chip dark busy">جارٍ تجهيز القماش…</span>
        </div>
        ${imgs.length > 1 ? `<div class="dots">${imgs.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>` : ""}
        ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((im, i) => `<button data-t="${i}" class="${i ? "" : "on"}" aria-label="صورة ${i + 1}"><img loading="lazy" src="${esc(C.img(im.url, 240))}" alt=""></button>`).join("")}</div>` : ""}
      </div>
      <div class="info fade">
        <span class="code">${esc(p.code)}</span>
        <h1>${esc(p.name)}</h1>
        <p class="desc">${esc(p.description || "")}</p>
        ${FABRIC_ON ? '<div class="fabbox" id="fabbox"></div>' : ""}
        <div class="acts">
          <button class="btn wa wide" id="pickB" style="min-height:56px;font-size:18px">أبي هذا التصميم — أرسله على واتساب</button>
        </div>
        <p class="muted" style="margin-top:10px">نفصّله لك بالمقاس والقماش واللون اللي تختاره.</p>
        ${p.source === "web" ? '<div class="note">صورة توضيحية لفكرة التصميم من الإنترنت، والتنفيذ يتم بالتنسيق مع المعرض.</div>' : ""}
      </div>
    </div>
    ${(() => { const rel = S.prods.filter(x => x.category_id === p.category_id && x.code !== p.code).slice(0, 4); return rel.length ? `<div class="sec-h"><h2 style="font-size:26px">تصاميم أخرى في القسم</h2></div><div class="gal" style="margin-bottom:60px">${rel.map(item).join("")}</div>` : ""; })()}
  </div>`;
  const slides = $("#slides");
  const fi = slides.querySelector("img");
  const fitRatio = () => { if (fi && fi.naturalWidth) { const r = Math.min(16 / 9, Math.max(4 / 5, fi.naturalWidth / fi.naturalHeight)); slides.querySelectorAll(".slide").forEach(s => s.style.aspectRatio = r); } };
  if (fi) { if (fi.complete) fitRatio(); else fi.addEventListener("load", fitRatio, { once: true }); }
  const cur = () => Math.round(Math.abs(slides.scrollLeft) / slides.clientWidth);
  const go = i => { const n = slides.children.length; if (!n) return; i = (i + n) % n; slides.children[i].scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" }); };
  if ($("#gp")) { $("#gp").onclick = () => go(cur() - 1); $("#gn").onclick = () => go(cur() + 1); }
  let st; slides.addEventListener("scroll", () => { clearTimeout(st); st = setTimeout(() => { const i = cur(); if (i !== V.idx) { V.idx = i; document.querySelectorAll(".thumbs button").forEach((b, j) => b.classList.toggle("on", i === j)); document.querySelectorAll(".dots i").forEach((b, j) => b.classList.toggle("on", i === j)); fabBox(); if (V.fabric) apply(V.fabric, true); } }, 80); }, { passive: true });
  document.querySelectorAll(".thumbs button").forEach(b => b.onclick = () => go(+b.dataset.t));
  if ($("#tryB")) $("#tryB").onclick = openSheet;
  $("#pickB").onclick = pick;
  const kh = e => { if (!document.body.contains(slides)) return removeEventListener("keydown", kh); if (e.key === "ArrowLeft") go(cur() + 1); if (e.key === "ArrowRight") go(cur() - 1); };
  addEventListener("keydown", kh);
  fabBox();
  const fid = r.q.get("f"); if (FABRIC_ON && fid && fabById(fid)) apply(fabById(fid));
}
function curImg() { return V.p.images[V.idx] || {}; }
function fabBox() {
  const f = V.fabric, im = curImg(), box = $("#fabbox"); if (!box || !FABRIC_ON) return;
  const masked = hasMask(V.p);
  box.innerHTML = !masked ? `<div class="muted">هذا التصميم لم يُجهّز بعد لتجربة الأقمشة. يمكنك مشاركته معنا واختيار القماش من العينات في المعرض.</div>`
    : `<div class="cur">${f ? `<span class="sw" style="${swStyle(f)}"></span><div style="flex:1"><b dir="ltr">${esc(f.code)}</b> ${esc(f.name || "")}<div class="muted">${esc((colOf(f) || {}).name || "")}</div></div><button class="btn ghost sm" id="reset">↺ اللون الأصلي</button>`
      : `<span class="sw" style="background:conic-gradient(#c8b59a,#5c6b4a,#26324f,#6e2a35,#c8b59a)"></span><div style="flex:1">اللون الأصلي للتصميم<div class="muted">اختر قماشاً لتراه على الطقم كاملاً</div></div>`}</div>
      ${!im.mask ? `<div class="muted" style="margin-top:6px">هذه الصورة غير مجهّزة لتغيير القماش؛ تنقّل إلى صورة أخرى.</div>` : ""}
      ${V.tried.length ? `<div class="muted" style="margin-top:10px">جرّبت:</div><div class="tried">${V.tried.map(t => `<button data-try="${esc(t.id)}"><span class="sw" style="${swStyle(t)}"></span>${esc(t.code)}</button>`).join("")}</div>` : ""}`;
  if ($("#tryB")) $("#tryB").disabled = !masked;
  const rs = $("#reset"); if (rs) rs.onclick = reset;
  box.querySelectorAll("[data-try]").forEach(b => b.onclick = () => apply(fabById(b.dataset.try)));
}
async function getScene(i) {
  const im = V.p.images[i]; if (!im || !im.mask) return null;
  if (!V.scenes[i]) V.scenes[i] = R.scene(C.img(im.url, 1600), im.mask).catch(e => { console.error(e); return null; });
  return V.scenes[i];
}
async function apply(f, silent) {
  if (!f || !V) return;
  V.fabric = f; if (!V.tried.some(t => t.id === f.id)) V.tried.unshift(f); V.tried = V.tried.slice(0, 12);
  const i = V.idx, slide = document.querySelector(`.slide[data-i="${i}"]`), stage = $("#stage");
  fabBox(); markSheet();
  if (!slide || !curImg().mask) return;
  stage.classList.add("loading");
  const sc = await getScene(i); stage.classList.remove("loading");
  if (!sc) { if (!silent) C.toast("تعذّر تجهيز الصورة لتغيير القماش", true); return; }
  if (V.fabric !== f || V.idx !== i) return;
  const cv = slide.querySelector("canvas"); cv.width = sc.w; cv.height = sc.h;
  cv.getContext("2d").putImageData(R.render(sc, f.color), 0, 0);
  slide.classList.add("colored");
  history.replaceState(null, "", `#/p/${encodeURIComponent(V.p.code)}?f=${f.id}`); lastKey = location.hash;
}
function reset() {
  V.fabric = null; document.querySelectorAll(".slide").forEach(s => s.classList.remove("colored"));
  history.replaceState(null, "", `#/p/${encodeURIComponent(V.p.code)}`); lastKey = location.hash; fabBox(); markSheet();
}

/* ---------- fabric sheet ---------- */
let shCol = null;
function openSheet() {
  if (!V) return;
  const { cols, fabs } = V.F;
  if (!fabs.length) { C.toast("لم تُضف أقمشة لهذا التصميم بعد", true); return; }
  if (!curImg().mask) { const j = V.p.images.findIndex(x => x.mask); if (j >= 0) $("#slides").children[j].scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); }
  if (!shCol || !cols.some(c => c.id === shCol)) shCol = cols[0] && cols[0].id;
  $("#ctabs").innerHTML = cols.map(c => `<button data-col="${c.id}" class="${c.id === shCol ? "on" : ""}">${esc(c.name)}</button>`).join("");
  $("#ctabs").onclick = e => { const b = e.target.closest("[data-col]"); if (!b) return; shCol = +b.dataset.col; openSheet(); };
  const list = fabs.filter(f => f.collection_id === shCol);
  $("#swgrid").innerHTML = list.map(f => `<button class="swb ${V.fabric && V.fabric.id === f.id ? "on" : ""}" data-f="${esc(f.id)}"><span class="sw" style="${swStyle(f)}"></span><b>${esc(f.code)}</b><small>${esc(f.name || "")}</small></button>`).join("") || '<div class="muted">لا توجد عينات في هذه المجموعة</div>';
  $("#swgrid").onclick = e => { const b = e.target.closest("[data-f]"); if (b) apply(fabById(b.dataset.f)); };
  const sh = $("#sheet"); sh.classList.add("open"); sh.setAttribute("aria-hidden", "false");
}
function markSheet() { document.querySelectorAll("#swgrid .swb").forEach(b => b.classList.toggle("on", !!(V && V.fabric && V.fabric.id === b.dataset.f))); }
function closeSheet() { const sh = $("#sheet"); sh.classList.remove("open"); sh.setAttribute("aria-hidden", "true"); }
$("#sheet").addEventListener("click", e => { if (e.target.closest("[data-close]")) closeSheet(); });
$("#shReset").onclick = () => { if (V) reset(); };
addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });

/* ---------- like / share ---------- */
function snapshot() {
  // current view (recolored canvas or original image) as small JPEG
  const slide = document.querySelector(`.slide[data-i="${V.idx}"]`); if (!slide) return null;
  const src = slide.classList.contains("colored") ? slide.querySelector("canvas") : slide.querySelector("img");
  const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight; if (!w0) return null;
  const s = Math.min(1, 1000 / w0), cv = document.createElement("canvas"); cv.width = Math.round(w0 * s); cv.height = Math.round(h0 * s);
  try { cv.getContext("2d").drawImage(src, 0, 0, cv.width, cv.height); return cv.toDataURL("image/jpeg", 0.8); } catch (e) { return null; }
}
const fabInfo = f => f ? { id: f.id, code: f.code, name: f.name || "", col: (colOf(f) || {}).name || "", color: f.color, img: f.image_url || "" } : null;
function like() {
  const img = snapshot();
  const d = { id: Date.now().toString(36), code: V.p.code, name: V.p.name, fabric: fabInfo(V.fabric), img: img || C.img(firstImg(V.p), 900), date: new Date().toISOString() };
  mine = mine.filter(x => !(x.code === d.code && (x.fabric && x.fabric.id) === (d.fabric && d.fabric.id)));
  mine.unshift(d); saveMine();
  C.toast(d.fabric ? `حُفظ التصميم بقماش ${d.fabric.code} ♥` : "حُفظ التصميم ♥");
}
function shareText(d) {
  return [`السلام عليكم، أعجبني هذا التصميم من أرجوان هوم:`, `${d.name} — رقم ${d.code}`, d.fabric ? `القماش: ${d.fabric.code}${d.fabric.name ? " (" + d.fabric.name + ")" : ""}${d.fabric.col ? " — " + d.fabric.col : ""}` : "القماش: اللون الأصلي", `${baseUrl()}#/p/${encodeURIComponent(d.code)}${d.fabric ? "?f=" + d.fabric.id : ""}`].join("\n");
}
async function shareDesign(d) {
  const text = shareText(d);
  try {
    if (d.img && d.img.startsWith("data:") && navigator.canShare) {
      const file = new File([dataURLtoBlob(d.img)], `ARJWAN-${d.code}${d.fabric ? "-" + d.fabric.code : ""}.jpg`, { type: "image/jpeg" });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
    }
  } catch (e) { if (e && e.name === "AbortError") return; }
  open(waLink(text), "_blank", "noopener");
}
function share() {
  const img = snapshot();
  shareDesign({ code: V.p.code, name: V.p.name, fabric: fabInfo(V.fabric), img });
}

function pick() {
  const img = snapshot();
  const d = { code: V.p.code, name: V.p.name, fabric: null, img };
  const text = [`السلام عليكم، أبي هذا التصميم من أرجوان هوم:`, `${d.name} — رقم ${d.code}`, `${baseUrl()}#/p/${encodeURIComponent(d.code)}`].join("\n");
  (async () => {
    try {
      if (img && navigator.canShare) {
        const file = new File([dataURLtoBlob(img)], `ARJWAN-${d.code}.jpg`, { type: "image/jpeg" });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
      }
    } catch (e) { if (e && e.name === "AbortError") return; }
    location.href = waLink(text);
  })();
}
/* ---------- my designs ---------- */
function minePage() {
  app.innerHTML = `<section class="sec" style="padding-top:28px"><div class="wrap">
    <div class="sec-h"><div><h2>تصاميمي</h2><p>التصاميم التي أعجبتك — محفوظة على جهازك.</p></div>${mine.length ? '<button class="btn wa" id="sendAll">إرسال الكل عبر واتساب</button>' : ""}</div>
    ${mine.length ? `<div class="mine">${mine.map(d => `<div class="card fade"><a href="#/p/${encodeURIComponent(d.code)}${d.fabric ? "?f=" + esc(d.fabric.id) : ""}"><img src="${esc(d.img)}" alt="${esc(d.name)}" loading="lazy"></a>
      <div class="b"><div class="row" style="justify-content:space-between"><b>${esc(d.name)}</b><span class="muted" dir="ltr">${esc(d.code)}</span></div>
      <div class="row">${d.fabric ? `<span class="sw" style="${d.fabric.img ? `background-image:url('${esc(C.img(d.fabric.img, 120))}')` : `background:${esc(d.fabric.color)}`};width:30px;height:30px"></span><span>قماش <b dir="ltr">${esc(d.fabric.code)}</b> ${esc(d.fabric.name)} <span class="muted">${esc(d.fabric.col)}</span></span>` : '<span class="muted">اللون الأصلي</span>'}</div>
      <div class="row"><button class="btn wa sm" data-sh="${esc(d.id)}">مشاركة</button><a class="btn ghost sm" href="#/p/${encodeURIComponent(d.code)}${d.fabric ? "?f=" + esc(d.fabric.id) : ""}">فتح</a><button class="btn ghost sm" data-rm="${esc(d.id)}" style="color:var(--bad)">حذف</button></div></div></div>`).join("")}</div>`
      : `<div class="empty-state"><h3>لم تحفظ أي تصميم بعد</h3><p>افتح أي طقم واضغط «أعجبني هذا التصميم».</p><a class="btn" href="#/all">تصفّح التصاميم</a></div>`}
  </div></section>`;
  app.querySelectorAll("[data-sh]").forEach(b => b.onclick = () => shareDesign(mine.find(d => d.id === b.dataset.sh)));
  app.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { mine = mine.filter(d => d.id !== b.dataset.rm); saveMine(); minePage(); });
  const sa = $("#sendAll"); if (sa) sa.onclick = () => open(waLink(["السلام عليكم، هذه التصاميم التي أعجبتني من أرجوان هوم:", ...mine.map((d, i) => `${i + 1}) ${d.name} — ${d.code} — ${d.fabric ? "قماش " + d.fabric.code + (d.fabric.col ? " (" + d.fabric.col + ")" : "") : "اللون الأصلي"}\n${baseUrl()}#/p/${encodeURIComponent(d.code)}${d.fabric ? "?f=" + d.fabric.id : ""}`)].join("\n")), "_blank", "noopener");
}

badge();
load();
}
