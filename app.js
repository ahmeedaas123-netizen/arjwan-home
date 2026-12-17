{
const C = window.ARJ, sb = C.sb, esc = C.esc, $ = s => document.querySelector(s), R = window.Recolor;
const app = $("#app");
const S = { cats: [], prods: [], cols: [], fabs: [], links: [], settings: { whatsapp: "966546745618", tagline: "مساحتك تستاهل قطعة تُفصَّل لها", show_unapproved: true }, loaded: false };

const I = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
  zoom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2M11 8v6M8 11h6"/></svg>',
  wa: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3Z"/></svg>'
};
const waNum = () => String(S.settings.whatsapp || "").replace(/\D/g, "");
const baseUrl = () => location.origin + location.pathname;
const waLink = (text, num) => `https://wa.me/${num ?? waNum()}?text=${encodeURIComponent(text)}`;
const byCode = code => S.prods.find(p => p.code === code);
const catOf = p => S.cats.find(c => c.id === p.category_id);
const firstImg = p => (p && p.images && p.images[0] && p.images[0].url) || "";
const FABRIC_ON = false; // تجربة القماش على الصورة — تُفعَّل لاحقاً
const hasMask = p => FABRIC_ON && (p.images || []).some(i => i.mask);
const fabById = id => S.fabs.find(f => f.id === id);
const colOf = f => S.cols.find(c => c.id === f.collection_id);
const swStyle = f => f.image_url ? `background-image:url('${esc(C.img(f.image_url, 400))}');background-color:${esc(f.color)}` : `background:${esc(f.color)}`;
const nCount = n => n + " " + (n > 2 && n < 11 ? "تصاميم" : "تصميم");
function dataURLtoBlob(u) { const [h, d] = u.split(","); const bin = atob(d); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: h.match(/:(.*?);/)[1] }); }

/* image tag: fades in when loaded; srcset for Unsplash images */
const pic = (u, w, alt, sizes, eager) => u ? `<img src="${esc(C.img(u, w))}" ${C.srcset(u) ? `srcset="${esc(C.srcset(u))}" sizes="${sizes || "100vw"}"` : ""} alt="${esc(alt || "")}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" onload="this.classList.add('ok')" onerror="this.classList.add('ok')">` : "";
const settleImgs = root => (root || document).querySelectorAll(".im img").forEach(i => { if (i.complete && i.naturalWidth) i.classList.add("ok"); });

/* ---------- sections ---------- */
const SECS = {
  sofa: { name: "الكنب والجلسات", intro: "أطقم ومجالس وزوايا وجلسات، مودرن وكلاسيك. كل تصميم نفصّله على مقاس مساحتك.", key: "sofa_cover_url" },
  bedroom: { name: "غرف النوم والخزائن", intro: "غرف نوم متكاملة وخزائن ودواليب تُصمَّم على مقاس جدارك.", key: "bedroom_cover_url" },
  curtain: { name: "الستائر", intro: "ستائر مودرن وكلاسيك وويفي، تُفصَّل على مقاس نوافذك وجدرانك بالقماش اللي تختاره.", key: "curtain_cover_url" }
};
const other = s => s === "sofa" ? "bedroom" : "sofa";
const secOfCat = c => (c && c.section) || "sofa";
const secOfProd = p => secOfCat(catOf(p));
const secProds = sec => S.prods.filter(p => secOfProd(p) === sec);
const secCats = sec => S.cats.filter(c => secOfCat(c) === sec && S.prods.some(p => p.category_id === c.id));
function secCover(sec) {
  if (S.settings[SECS[sec].key]) return S.settings[SECS[sec].key];
  if (sec !== "sofa") { const own = secProds(sec).find(p => p.source === "own"); return firstImg(own) || firstImg(secProds(sec)[0]) || "https://images.unsplash.com/photo-1633505650701-6104c4fc72c2"; }
  if (false) { const own = secProds("bedroom").find(p => p.source === "own"); return firstImg(own) || firstImg(secProds("bedroom")[0]) || "https://images.unsplash.com/photo-1633505650701-6104c4fc72c2"; }
  return firstImg(byCode("AR-049")) || firstImg(S.prods.find(p => p.featured && p.source === "own")) || firstImg(S.prods[0]);
}
/* plain-language details: show what the admin entered, otherwise what is true for every made-to-order piece */
function specs(p) {
  const sc = secOfProd(p), bed = sc === "bedroom", cat = catOf(p);
  if (sc === "curtain") return [["النوع", cat ? cat.name : ""], ["اللون في الصورة", p.tone || ""], ["القماش", p.fabric || "تختاره من مكتبة أقمشة الستائر في المعرض"], ["الخامات والتفاصيل", p.materials || ""], ["المقاس", p.sizes || "تُفصَّل على مقاس النافذة أو الجدار"]].filter(r => r[1]);
  return [
    ["النوع", cat ? cat.name : ""],
    ["اللون في الصورة", p.tone || ""],
    [bed ? "الخامة" : "القماش", p.fabric || (bed ? "الخشب واللون حسب اختيارك" : "تختاره من مكتبة الأقمشة في المعرض")],
    ["الخامات والتفاصيل", p.materials || ""],
    ["المقاس", p.sizes || (bed ? "يُصمَّم على مقاس الغرفة" : "يُفصَّل على مقاس مساحتك")]
  ].filter(r => r[1]);
}

/* ---------- data ---------- */
async function load() {
  try { const c = sessionStorage.getItem("arj_data6"); if (c) { Object.assign(S, JSON.parse(c)); S.loaded = true; chrome(); render(); } } catch (e) {}
  const [c, p, s, fc, fb, pc] = await Promise.all([
    sb.from("categories").select("*").order("sort"),
    sb.from("products").select("id,code,name,category_id,description,fabric,sizes,materials,videos,highlights,is_new,featured,illustrative,source,approved,sort,images,tone,created_at").order("sort").order("created_at"),
    sb.from("settings").select("*"),
    sb.from("fabric_collections").select("*").order("sort"),
    sb.from("fabrics").select("id,collection_id,code,name,image_url,color,sort").order("sort"),
    sb.from("product_collections").select("*")
  ]);
  if (c.error || p.error) {
    if (!S.loaded) app.innerHTML = `<div class="wrap empty"><h3>تعذّر تحميل المعرض</h3><p>تأكد من اتصال الإنترنت ثم أعد المحاولة.</p><br><button class="btn" onclick="location.reload()">إعادة المحاولة</button></div>`;
    return;
  }
  (s.data || []).forEach(r => S.settings[r.key] = r.value);
  const showAll = S.settings.show_unapproved !== false && S.settings.show_unapproved !== "false";
  S.cats = c.data; S.prods = p.data.filter(x => showAll || x.source !== "web" || x.approved);
  S.cols = fc.data || []; S.fabs = fb.data || []; S.links = pc.data || [];
  S.loaded = true;
  try { sessionStorage.setItem("arj_data6", JSON.stringify({ cats: S.cats, prods: S.prods, cols: S.cols, fabs: S.fabs, links: S.links, settings: S.settings })); } catch (e) {}
  chrome(); render(true);
}
function chrome() {
  const n = waNum(), l = waLink("السلام عليكم، أتواصل معكم من كتالوج أرجوان هوم.");
  ["#hdrWa", "#ftWa", "#ftWaB"].forEach(s => { const a = $(s); if (a) a.href = l; });
  $("#ftWa").textContent = "+" + n;
  if (S.settings.logo_url) $("#logoImg").innerHTML = `<img src="${esc(S.settings.logo_url)}" alt="">`;
}

/* ---------- router ---------- */
function parse() {
  const h = location.hash.replace(/^#\/?/, ""); const [path, qs] = h.split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] || "home", arg: parts[1], q: new URLSearchParams(qs || "") };
}
let lastKey = "", curSec = "";
const RT = () => ({ home, s: section, all, c: catView, p: product });
function render(refresh) {
  if (!S.loaded) return;
  const r = parse(), key = location.hash;
  if (refresh && r.name === "p" && lastKey === key) return;
  if (lastKey && !refresh) try { sessionStorage.setItem("arj_sc_" + lastKey, scrollY); } catch (e) {}
  closeLb();
  const go = () => {
    curSec = r.name === "s" ? (SECS[r.arg] ? r.arg : "sofa") : r.name === "c" ? secOfCat(S.cats.find(x => x.slug === r.arg)) : r.name === "p" && byCode(r.arg) ? secOfProd(byCode(r.arg)) : r.name === "all" ? (SECS[r.q.get("sec")] ? r.q.get("sec") : "sofa") : "";
    document.body.classList.toggle("pp", r.name === "p");
    (RT()[r.name] || home)(r); markNav(); settleImgs(app);
    if (key !== lastKey) { let y = 0; try { y = +sessionStorage.getItem("arj_sc_" + key) || 0; } catch (e) {} scrollTo(0, r.name === "p" ? 0 : y); }
    lastKey = key;
  };
  if (!refresh && lastKey && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(go); else go();
}
addEventListener("hashchange", () => render());
function markNav() { document.querySelectorAll("#bnav a, .hnav a[data-s]").forEach(a => a.classList.toggle("on", a.dataset.s === curSec)); }
addEventListener("scroll", () => $("#hdr").classList.toggle("line", scrollY > 8), { passive: true });
document.querySelector(".hnav [data-about]").onclick = e => { e.preventDefault(); const go = () => { const a = $("#about"); if (a) a.scrollIntoView({ behavior: "smooth" }); }; if (parse().name !== "home") { location.hash = "#/"; setTimeout(go, 400); } else go(); };

/* ---------- product card ---------- */
function card(p, big) {
  const u = firstImg(p), cat = catOf(p);
  return `<a class="card" href="#/p/${encodeURIComponent(p.code)}">
    <div class="im">${pic(u, 1200, p.name, big ? "(max-width:760px) 82vw, 460px" : "(max-width:760px) 100vw, 620px")}${p.source === "web" ? '<span class="tag">صورة توضيحية</span>' : ""}${(p.videos || []).length ? `<span class="tag vtag">${I.play}فيديو</span>` : ""}</div>
    <div class="t"><div class="r1"><h3>${esc(p.name)}</h3><span class="code">${esc(p.code)}</span></div>
      ${p.description ? `<p class="ds">${esc(p.description)}</p>` : ""}
      <div class="mt">${cat ? `<div><span>النوع </span>${esc(cat.name)}</div>` : ""}${p.tone ? `<div><span>اللون </span>${esc(p.tone)}</div>` : ""}</div></div></a>`;
}

/* ---------- home ---------- */
function home() {
  const hero = S.settings.hero_url || secCover("sofa");
  const feat = S.prods.filter(p => p.featured).slice(0, 8);
  const door = sec => { const n = secProds(sec).length; return `<a class="door" href="#/s/${sec}"><div class="im">${pic(secCover(sec), 1400, "", "(max-width:760px) 100vw, 620px")}</div>
    <div class="t"><h2>${SECS[sec].name}</h2><p>${SECS[sec].intro}</p><span class="tl">${n ? "شاهد " + nCount(n) : "تعرّف على القسم"}</span></div></a>`; };
  app.innerHTML = `
  <section class="hero"><div class="im">${pic(hero, 1800, "", "100vw", true)}</div>
    <div class="cap"><div class="wrap"><h1>${esc(S.settings.tagline || "مساحتك تستاهل قطعة تُفصَّل لها")}</h1>
      <p>تصفّح تصاميم أرجوان هوم، واختر اللي يعجبك، ونفصّله لك بالمقاس والقماش واللون.</p>
      <a class="btn light" href="#doors" id="toDoors">ابدأ التصفّح</a></div></div></section>
  <section class="doors" id="doors">${door("sofa")}${door("bedroom")}${door("curtain")}</section>
  ${feat.length ? `<section class="feat"><div class="wrap head"><div><h2>مختارات من المعرض</h2><p>تصاميم نفّذناها ونحبها</p></div></div>
    <div class="strip">${feat.map(p => card(p, true)).join("")}</div></section>` : ""}
  <section class="about" id="about"><div class="wrap"><div class="in">
    <h2>عن أرجوان هوم</h2>
    <p>معرض يفصّل الكنب والمجالس وغرف النوم والخزائن. تختار التصميم من الكتالوج، ونتفق معك على المقاس والقماش واللون، ونصنعه لبيتك.</p>
    <ul class="facts">
      <li><b>تفصيل بالمقاس</b><span>كل قطعة تُصنع على مقاس مجلسك أو غرفتك.</span></li>
      <li><b>تختار القماش واللون</b><span>مكتبة أقمشة وألوان في المعرض تختار منها بنفسك.</span></li>
      <li><b>مودرن وكلاسيك</b><span>أطقم ومجالس وزوايا وجلسات عربية، وغرف نوم وخزائن.</span></li>
    </ul></div></div></section>`;
  $("#toDoors").onclick = e => { e.preventDefault(); $("#doors").scrollIntoView({ behavior: "smooth" }); };
}

/* ---------- section page ---------- */
function section(r) {
  const sec = SECS[r.arg] ? r.arg : "sofa", list = secProds(sec), cats = secCats(sec);
  if (!list.length) {
    app.innerHTML = `<section class="soon"><div class="im">${pic(secCover(sec), 1400, "", "100vw", true)}</div>
      <div class="wrap"><h1>${SECS[sec].name}</h1><p>تصاميم هذا القسم تنزل هنا قريباً. وإذا تبي تفصّل الحين، أرسل لنا وش تحتاج.</p>
      <a class="btn wide" target="_blank" rel="noopener" href="${esc(waLink("السلام عليكم، أبي أستفسر عن " + SECS[sec].name + " من أرجوان هوم."))}">${I.wa}اسألنا على واتساب</a>
      <a class="btn line wide" href="#/s/${other(sec)}">تصفّح ${SECS[other(sec)].name}</a></div></section>`;
    return;
  }
  app.innerHTML = `<div class="wrap">
    <div class="sp-top"><h1>${SECS[sec].name}</h1><p>${SECS[sec].intro}</p></div>
    <div class="rows">${cats.map(c => {
      const ps = S.prods.filter(p => p.category_id === c.id), u = firstImg(ps.find(p => p.source === "own") || ps[0]);
      return `<a class="rowc" href="#/c/${esc(c.slug)}"><div class="im">${pic(u, 1200, "", "(max-width:760px) 100vw, 620px")}</div><div class="t"><h2>${esc(c.name)}</h2><span>${nCount(ps.length)}</span></div></a>`;
    }).join("")}</div>
    <div class="sp-all"><a class="btn line wide" href="#/all?sec=${sec}">كل ${SECS[sec].name} (${list.length})</a></div></div>`;
}

/* ---------- catalogue ---------- */
function catView(r) { all({ q: new URLSearchParams("cat=" + (r.arg || "")) }); }
function all(r) {
  const c0 = S.cats.find(x => x.slug === r.q.get("cat")), sec = c0 ? secOfCat(c0) : (SECS[r.q.get("sec")] ? r.q.get("sec") : "sofa");
  let cat = c0 ? c0.slug : "";
  app.innerHTML = `<div class="cat-top wrap"><a class="back" href="#/s/${sec}">${I.back}${SECS[sec].name}</a><h1 id="ttl"></h1><p class="n" id="cnt"></p></div>
    <nav class="chips" aria-label="الأنواع"><div class="wrap" id="tabs"><a href="#" data-cat="">الكل</a>${secCats(sec).map(c => `<a href="#" data-cat="${esc(c.slug)}">${esc(c.name)}</a>`).join("")}</div></nav>
    <div class="wrap"><div class="grid" id="res"></div></div>`;
  const draw = () => {
    const cc = S.cats.find(x => x.slug === cat);
    const list = S.prods.filter(p => cc ? p.category_id === cc.id : secOfProd(p) === sec);
    $("#res").innerHTML = list.length ? list.map(p => card(p)).join("") : `<div class="empty" style="grid-column:1/-1"><h3>تصاميم هذا النوع تنزل قريباً</h3><p>تصفّح الأنواع الأخرى حالياً.</p></div>`;
    settleImgs($("#res"));
    $("#ttl").textContent = cc ? cc.name : SECS[sec].name; $("#cnt").textContent = nCount(list.length);
    document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("on", a.dataset.cat === cat));
    const nh = cat ? "#/c/" + encodeURIComponent(cat) : "#/all?sec=" + sec;
    if (location.hash !== nh) { history.replaceState(null, "", nh); lastKey = nh; }
  };
  document.querySelectorAll("#tabs a").forEach(a => a.onclick = e => {
    e.preventDefault(); if (cat === a.dataset.cat) return; cat = a.dataset.cat;
    const y = Math.min(scrollY, $(".chips").offsetTop - parseInt(getComputedStyle(document.documentElement).getPropertyValue("--hdr")));
    const t = () => { draw(); scrollTo(0, Math.max(0, y)); };
    document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches ? document.startViewTransition(t) : t();
    a.scrollIntoView({ inline: "center", block: "nearest" });
  });
  draw();
  const on = $("#tabs a.on"); if (on) on.scrollIntoView({ inline: "center", block: "nearest" });
}

/* ---------- product ---------- */
let V = null;
function fabricsFor(p) {
  const ids = S.links.filter(l => l.product_id === p.id).map(l => l.collection_id);
  const cols = ids.length ? S.cols.filter(c => ids.includes(c.id)) : S.cols;
  const fabs = S.fabs.filter(f => f.image_url && cols.some(c => c.id === f.collection_id)); // only real fabric photos are shown to customers
  return { cols: cols.filter(c => fabs.some(f => f.collection_id === c.id)), fabs };
}
function product(r) {
  const p = byCode(r.arg);
  if (!p) { app.innerHTML = `<div class="wrap empty"><h3>هذا التصميم غير موجود</h3><p>ربما حُذف أو تغيّر رقمه.</p><br><a class="btn" href="#/">الرجوع للرئيسية</a></div>`; return; }
  try { const k = "arj_v_" + p.id; if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, 1); sb.rpc("add_view", { pid: p.id }).then(() => {}); } } catch (e) {}
  const cat = catOf(p), imgs = (p.images || []).filter(i => !i.poster), vids = p.videos || [], F = fabricsFor(p), sec = secOfProd(p);
  const media = [...vids.map(v => ({ v })), ...imgs.map(im => ({ im }))], nv = vids.length;
  V = { p, idx: 0, fabric: null, tried: [], scenes: {}, F };
  const rel = S.prods.filter(x => x.category_id === p.category_id && x.code !== p.code).slice(0, 8);
  app.innerHTML = `<div class="pg">
    <div class="gal" id="stage">
      <div class="slides" id="slides">${media.map((m, i) => m.v ? `<div class="slide vid" data-i="${i}"><video src="${esc(m.v.url)}" ${m.v.poster ? `poster="${esc(m.v.poster)}"` : ""} muted loop playsinline controls preload="${i ? "metadata" : "auto"}" aria-label="فيديو ${esc(p.name)}"></video></div>`
        : `<div class="slide im" data-i="${i}">${pic(m.im.url, 1800, `${p.name} — صورة ${i - nv + 1}`, "(max-width:900px) 100vw, 760px", !i)}<canvas></canvas></div>`).join("")}</div>
      ${media.length > 1 ? `<span class="cnt" id="cnt">1 / ${media.length}</span><button class="gnav p" id="gp" aria-label="الصورة السابقة">${I.prev}</button><button class="gnav n" id="gn" aria-label="الصورة التالية">${I.next}</button>` : ""}
      ${imgs.length ? `<button class="zoomhint" id="zh" aria-label="تكبير الصورة" ${nv ? "hidden" : ""}>${I.zoom}</button>` : ""}
    </div>
    <div class="info">
      ${cat ? `<a class="ct" href="#/c/${esc(cat.slug)}">${esc(cat.name)}</a>` : ""}
      <h1>${esc(p.name)}</h1><span class="code">${esc(p.code)}</span>
      ${p.description ? `<p class="ds">${esc(p.description)}</p>` : ""}
      ${(p.highlights || []).length ? `<ul class="hl">${p.highlights.map(h => { const i = h.indexOf(":"); return i > 0 ? `<li><b>${esc(h.slice(0, i))}</b><span>${esc(h.slice(i + 1).trim())}</span></li>` : `<li><span>${esc(h)}</span></li>`; }).join("")}</ul>` : ""}
      <dl class="specs">${specs(p).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      ${p.source === "web" ? '<p class="ill">صورة توضيحية من الإنترنت تعرض فكرة التصميم. ننفّذه لك بالتنسيق مع المعرض.</p>' : ""}
      <div class="ctab"><button class="btn wide" data-pick type="button">${I.wa}أرسل التصميم على واتساب</button><small>نرد عليك ونتفق على المقاس والقماش واللون.</small></div>
      ${F.fabs.length ? fabSection(F) : ""}
    </div>
    ${imgs.length > 1 || (nv && imgs.length) ? `<section class="more"><h2>صور التصميم</h2><div class="stack">${imgs.slice(nv ? 0 : 1).map((im, i) => `<div class="im" data-z="${i + (nv ? 0 : 1)}">${pic(im.url, 1600, `${p.name} — صورة ${i + (nv ? 1 : 2)}`, "(max-width:900px) 100vw, 620px")}</div>`).join("")}</div></section>` : ""}
    ${rel.length ? `<section class="rel"><div class="wrap head" style="padding:0 var(--pad)"><div><h2>من نفس النوع</h2></div><a class="tl" href="#/c/${esc(cat.slug)}">عرض الكل</a></div><div class="strip">${rel.map(x => card(x, true)).join("")}</div></section>` : ""}
  </div>`;
  $("#abarB").innerHTML = `${I.wa}أرسل التصميم على واتساب`;
  // gallery
  const slides = $("#slides"), first = slides.querySelector(".slide > img, .slide > video");
  const setAr = (w, h, lo) => { if (!w) return; const ar = Math.min(3 / 2, Math.max(lo, w / h)); slides.querySelectorAll(".slide").forEach(s => s.style.setProperty("--ar", ar)); };
  if (first && first.tagName === "VIDEO") { const f = () => setAr(first.videoWidth, first.videoHeight, 9 / 16); first.readyState >= 1 ? f() : first.addEventListener("loadedmetadata", f, { once: true }); }
  else if (first) { const f = () => setAr(first.naturalWidth, first.naturalHeight, 4 / 5); first.complete ? f() : first.addEventListener("load", f, { once: true }); }
  // play only the video that is on screen
  const vids2 = [...slides.querySelectorAll("video")];
  if (vids2.length && "IntersectionObserver" in window) { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && e.intersectionRatio > .6) e.target.play().catch(() => {}); else e.target.pause(); }), { threshold: [0, .6, 1] }); vids2.forEach(v => io.observe(v)); }
  const cur = () => Math.round(Math.abs(slides.scrollLeft) / slides.clientWidth);
  const go = i => { const n = slides.children.length; if (!n) return; i = (i + n) % n; slides.scrollTo({ left: -i * slides.clientWidth * (getComputedStyle(slides).direction === "rtl" ? 1 : -1), behavior: "smooth" }); };
  if ($("#gp")) { $("#gp").onclick = () => go(cur() - 1); $("#gn").onclick = () => go(cur() + 1); }
  let st; slides.addEventListener("scroll", () => { clearTimeout(st); st = setTimeout(() => { const i = cur(); if (i !== V.idx) { V.idx = i; const c = $("#cnt"); if (c) c.textContent = `${i + 1} / ${media.length}`; const z = $("#zh"); if (z) z.hidden = i < nv; if (V.fabric) apply(V.fabric, true); } }, 60); }, { passive: true });
  slides.onclick = e => { if (e.target.closest("video")) return; const i = cur(); if (i >= nv) openLb(imgs, i - nv); };
  if ($("#zh")) $("#zh").onclick = () => openLb(imgs, Math.max(0, cur() - nv));
  app.querySelectorAll("[data-z]").forEach(d => d.onclick = () => openLb(imgs, +d.dataset.z));
  app.querySelectorAll("[data-pick]").forEach(b => b.onclick = pick);
  bindFabs();
  const kh = e => { if (!document.body.contains(slides)) return removeEventListener("keydown", kh); if ($("#lb").classList.contains("open")) return; if (e.key === "ArrowLeft") go(cur() + 1); if (e.key === "ArrowRight") go(cur() - 1); };
  addEventListener("keydown", kh);
  const fid = r.q.get("f"); if (FABRIC_ON && fid && fabById(fid)) apply(fabById(fid));
}
$("#abarB").onclick = () => pick();

/* fabrics offered for this design */
let fCol = null;
function fabSection(F) {
  if (!fCol || !F.cols.some(c => c.id === fCol)) fCol = F.cols[0] && F.cols[0].id;
  const list = F.fabs.filter(f => f.collection_id === fCol);
  return `<section class="fabs" id="fabs"><h2>الأقمشة المتاحة</h2><p>اضغط على أي قماش لتشوفه أكبر.</p>
    ${F.cols.length > 1 ? `<div class="fcols">${F.cols.map(c => `<button type="button" data-fc="${c.id}" class="${c.id === fCol ? "on" : ""}">${esc(c.name)}</button>`).join("")}</div>` : ""}
    <div class="swg">${list.map(f => `<button type="button" data-fb="${esc(f.id)}"><span class="sw" style="${swStyle(f)}"></span><b>${esc(f.code)}</b>${f.name ? `<small>${esc(f.name)}</small>` : ""}</button>`).join("")}</div></section>`;
}
function bindFabs() {
  const box = $("#fabs"); if (!box) return;
  box.onclick = e => {
    const c = e.target.closest("[data-fc]"); if (c) { fCol = +c.dataset.fc; box.outerHTML = fabSection(V.F); bindFabs(); return; }
    const b = e.target.closest("[data-fb]"); if (!b) return;
    const f = fabById(b.dataset.fb); if (!f) return;
    $("#fpB").innerHTML = `<div class="sw" style="${swStyle(f)}"></div><h3 dir="ltr" style="text-align:right">${esc(f.code)}</h3><p>${esc(f.name || "")}${colOf(f) ? " — " + esc(colOf(f).name) : ""}</p>
      <a class="btn wide" href="${esc(waLink(`السلام عليكم، أبي التصميم ${V.p.name} (رقم ${V.p.code}) بقماش ${f.code}${f.name ? " — " + f.name : ""}.\n${baseUrl()}#/p/${encodeURIComponent(V.p.code)}`))}" target="_blank" rel="noopener">${I.wa}أبي التصميم بهذا القماش</a>`;
    $("#fp").classList.add("open");
  };
}
$("#fp").onclick = e => { if (e.target.id === "fp") $("#fp").classList.remove("open"); };

/* ---------- lightbox with tap-to-zoom ---------- */
function openLb(imgs, i) {
  if (!imgs.length) return;
  const lb = $("#lb"), ls = $("#lbS");
  ls.innerHTML = imgs.map((im, k) => `<div class="lz" data-k="${k}"><img src="${esc(C.img(im.url, 2400))}" alt="صورة ${k + 1}" ${k === i ? "" : 'loading="lazy"'}></div>`).join("");
  lb.classList.add("open"); document.documentElement.style.overflow = "hidden";
  const w = ls.clientWidth; ls.scrollLeft = (getComputedStyle(ls).direction === "rtl" ? -1 : 1) * i * w;
  const n = () => $("#lbN").textContent = `${Math.round(Math.abs(ls.scrollLeft) / ls.clientWidth) + 1} / ${imgs.length}`; n();
  ls.onscroll = () => { n(); ls.querySelectorAll(".lz.z").forEach(z => { if (Math.abs(z.getBoundingClientRect().left) > 20) z.classList.remove("z"); }); };
  ls.onclick = e => {
    const img = e.target.closest(".lz img"); if (!img) return;
    const z = img.parentElement, r = img.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    if (z.classList.toggle("z")) requestAnimationFrame(() => { z.scrollLeft = img.offsetWidth * fx - z.clientWidth / 2; z.scrollTop = img.offsetHeight * fy - z.clientHeight / 2; });
  };
  $("#lbX").focus();
}
function closeLb() { const lb = $("#lb"); if (lb.classList.contains("open")) { lb.classList.remove("open"); document.documentElement.style.overflow = ""; $("#lbS").innerHTML = ""; } }
$("#lbX").onclick = closeLb;
addEventListener("keydown", e => {
  if (e.key === "Escape") { closeLb(); $("#fp").classList.remove("open"); }
  const lb = $("#lb"); if (!lb.classList.contains("open")) return;
  const ls = $("#lbS"), w = ls.clientWidth;
  if (e.key === "ArrowLeft") ls.scrollBy({ left: -w, behavior: "smooth" });
  if (e.key === "ArrowRight") ls.scrollBy({ left: w, behavior: "smooth" });
});

/* ---------- fabric try-on (inactive until FABRIC_ON) ---------- */
function curImg() { return V.p.images[V.idx] || {}; }
async function getScene(i) {
  const im = V.p.images[i]; if (!im || !im.mask) return null;
  if (!V.scenes[i]) V.scenes[i] = R.scene(C.img(im.url, 1600), im.mask).catch(e => { console.error(e); return null; });
  return V.scenes[i];
}
async function apply(f, silent) {
  if (!FABRIC_ON || !f || !V) return;
  V.fabric = f;
  const i = V.idx, slide = document.querySelector(`.slide[data-i="${i}"]`);
  if (!slide || !curImg().mask) return;
  const sc = await getScene(i);
  if (!sc) { if (!silent) C.toast("تعذّر تجهيز الصورة لتغيير القماش", true); return; }
  if (V.fabric !== f || V.idx !== i) return;
  const cv = slide.querySelector("canvas"); cv.width = sc.w; cv.height = sc.h;
  cv.getContext("2d").putImageData(R.render(sc, f.color), 0, 0);
  slide.classList.add("colored");
}

/* ---------- send on WhatsApp ---------- */
function snapshot() {
  const slide = document.querySelector(`.slide[data-i="${V.idx}"]`); if (!slide) return null;
  const src = slide.classList.contains("colored") ? slide.querySelector("canvas") : slide.querySelector("img"); if (!src) return null;
  const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight; if (!w0) return null;
  const s = Math.min(1, 1000 / (src.naturalWidth || w0)), cv = document.createElement("canvas"); cv.width = Math.round((src.naturalWidth || w0) * s); cv.height = Math.round((src.naturalHeight || h0) * s);
  try { cv.getContext("2d").drawImage(src, 0, 0, cv.width, cv.height); return cv.toDataURL("image/jpeg", 0.8); } catch (e) { return null; }
}
function pick() {
  if (!V) return;
  const img = snapshot();
  const text = [`السلام عليكم، أبي هذا التصميم من أرجوان هوم:`, `${V.p.name} — رقم ${V.p.code}`, `${baseUrl()}#/p/${encodeURIComponent(V.p.code)}`].join("\n");
  (async () => {
    try {
      if (img && navigator.canShare && matchMedia("(pointer:coarse)").matches) {
        const file = new File([dataURLtoBlob(img)], `ARJWAN-${V.p.code}.jpg`, { type: "image/jpeg" });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
      }
    } catch (e) { if (e && e.name === "AbortError") return; }
    location.href = waLink(text);
  })();
}

load();
}
