{
const C = window.ARJ, sb = C.sb, esc = C.esc, $ = s => document.querySelector(s), FX = window.Fabric, WD = window.Wood;
const app = $("#app");
const S = { cats: [], prods: [], cols: [], fabs: [], links: [], settings: { whatsapp: "966546745618", tagline: "بيتك، بمقاسك وذوقك", show_unapproved: true }, loaded: false };
const RM = matchMedia("(prefers-reduced-motion: reduce)");

const I = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  arr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
  zoom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2M11 8v6M8 11h6"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.6-4.6"/></svg>',
  wa: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3Z"/></svg>'
};
const waNum = () => String(S.settings.whatsapp || "").replace(/\D/g, "");
const baseUrl = () => location.origin + location.pathname;
const waLink = (text, num) => `https://wa.me/${num ?? waNum()}?text=${encodeURIComponent(text)}`;
const byCode = code => S.prods.find(p => p.code === code);
const catOf = p => S.cats.find(c => c.id === p.category_id);
const imgsOf = p => (p && p.images || []).filter(i => !i.poster);
const firstImg = p => (p && p.images && p.images[0] && p.images[0].url) || "";
const fabById = id => S.fabs.find(f => f.id === id);
const colOf = f => S.cols.find(c => c.id === f.collection_id);
const nCount = n => n + " " + (n > 2 && n < 11 ? "تصاميم" : "تصميم");
function dataURLtoBlob(u) { const [h, d] = u.split(","); const bin = atob(d); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new Blob([a], { type: h.match(/:(.*?);/)[1] }); }
const pic = (u, w, alt, sizes, eager) => u ? `<img src="${esc(C.img(u, w))}" ${C.srcset(u) ? `srcset="${esc(C.srcset(u))}" sizes="${sizes || "100vw"}"` : ""} alt="${esc(alt || "")}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" onload="this.classList.add('ok')" onerror="this.classList.add('ok')">` : "";
const settleImgs = root => (root || document).querySelectorAll(".im img, .slide img").forEach(i => { if (i.complete && i.naturalWidth) i.classList.add("ok"); });
/* where the fabric sits in the photo (from the fabric mask), used for close-up crops */
const focus = (im, sec) => im && im.fc ? `${im.fc[0]}% ${im.fc[1]}%` : sec === "curtain" ? "35% 40%" : sec === "bedroom" ? "62% 45%" : "50% 66%";
const bgUrl = (u, w) => `url('${esc(C.img(u, w))}')`;

/* ---------- the three sections ---------- */
const SECS = {
  sofa: { name: "الكنب والجلسات", short: "الكنب", intro: "أطقم، زوايا، جلسات عائلية ومجالس. كل تصميم يُفصَّل على مقاس مساحتك وبالقماش اللي تختاره.", key: "sofa_cover_url", meta: ["مودرن وكلاسيك", "زوايا ومجالس", "أكثر من قماش ولون"] },
  bedroom: { name: "الخزائن وغرف النوم", short: "الخزائن", intro: "خزائن للسقف، غرف ملابس، وغرف نوم متكاملة بتشطيبات خشب وزجاج وإضاءة، على مقاس جدارك.", key: "bedroom_cover_url", meta: ["خزائن وغرف ملابس", "تشطيبات خشب وزجاج", "تقسيم داخلي حسب طلبك"] },
  curtain: { name: "الستائر", short: "الستائر", intro: "ستائر ويفي ومودرن وكلاسيك وشفافة، تُفصَّل على مقاس نوافذك وجدرانك.", key: "curtain_cover_url", meta: ["شفافة ومعتمة", "ويفي وكلاسيك", "مكتبة أقمشة"] }
};
const SEC_KEYS = Object.keys(SECS);
const secOfCat = c => (c && c.section) || "sofa";
const secOfProd = p => secOfCat(catOf(p));
const secProds = sec => S.prods.filter(p => secOfProd(p) === sec);
const secCats = sec => S.cats.filter(c => secOfCat(c) === sec && S.prods.some(p => p.category_id === c.id));
function secCover(sec) {
  if (S.settings[SECS[sec].key]) return S.settings[SECS[sec].key];
  const pref = { sofa: "AR-049", bedroom: "AH-169", curtain: "AH-205" }[sec];
  const list = secProds(sec);
  return firstImg(byCode(pref)) || firstImg(list.find(p => p.source === "own")) || firstImg(list[0]) || "";
}

/* colour families, read from the colour written on each design */
const FAM = [
  { k: "white", n: "أبيض وعاجي", hex: "#f2eee6", w: ["أبيض", "عاجي", "اوف وايت", "أوف وايت"] },
  { k: "cream", n: "كريمي وبيج", hex: "#d8c6a6", w: ["كريمي", "بيج", "رملي", "كتاني", "ذهبي"] },
  { k: "grey", n: "رمادي", hex: "#a09b95", w: ["رمادي", "فضي"] },
  { k: "brown", n: "بني وخشبي", hex: "#7b5b41", w: ["بني", "خشب", "عسلي", "جوزي", "شوكولا", "تربي", "تُربي", "برونزي"] },
  { k: "dark", n: "أسود وفحمي", hex: "#2e2c2b", w: ["أسود", "فحمي", "داكن", "غامق"] },
  { k: "blue", n: "كحلي وأزرق", hex: "#2f3a56", w: ["كحلي", "أزرق", "نيلي"] },
  { k: "green", n: "زيتي وأخضر", hex: "#6c6d49", w: ["زيتي", "أخضر", "زيتون", "فيروزي"] },
  { k: "red", n: "عنابي ووردي", hex: "#77303b", w: ["عنابي", "أحمر", "وردي", "أرجواني", "موف"] }
];
const famsOf = p => { const t = (p.tone || "") + " " + (p.name || ""); return FAM.filter(f => f.w.some(w => t.includes(w))).map(f => f.k); };

/* what the customer can choose on each design */
const OPT = {
  sofa: {
    colorsTitle: "جرّب لون القماش", colorsSub: "اختر لون ويتغيّر الكنب في الصورة، ونوع القماش يبقى مثل ما هو.",
    groups: [["فاتحة", [["أوف وايت", "#ECE8DF"], ["كريمي", "#E4D8C1"], ["بيج فاتح", "#D6C6AB"], ["بيج رملي", "#C1AB89"], ["جريج", "#A59D90"]]],
      ["رمادي وأسود", [["رمادي فاتح", "#C2C0BB"], ["رمادي متوسط", "#8E8B87"], ["رمادي فحمي", "#4A4846"], ["أسود", "#232221"]]],
      ["بنّي", [["كراميل", "#B27A44"], ["بني جملي", "#A3825A"], ["بني موكا", "#7A5C49"], ["بني شوكولاتة", "#4E3527"]]],
      ["أخضر وأزرق", [["أخضر سيج", "#9CA38A"], ["أخضر زيتوني", "#6A6A41"], ["أخضر داكن", "#2F4A3B"], ["أزرق رمادي", "#6D7E8E"], ["كحلي", "#253248"]]]],
    get colors() { return this.groups.flatMap(g => g[1]); },
    typesTitle: "نوع القماش", mats: [["original", "الأصلي"], ["linen", "كتان"], ["cotton", "قطن"], ["velvet", "مخمل"], ["boucle", "بوكليه"], ["chenille", "شنيل"], ["leather", "جلد"], ["suede", "شامواه"]]
  },
  curtain: {
    colorsTitle: "جرّب لون الستارة", colorsSub: "اختر لون ويتغيّر لون الستارة في الصورة.",
    colors: [["أبيض", "#f3f0e9"], ["كتاني", "#d7cab3"], ["رملي", "#c0a885"], ["رمادي", "#9b9792"], ["رمادي غامق", "#5c5956"], ["بني", "#6c513b"], ["كحلي", "#26324f"], ["زيتي", "#68684a"]],
    typesTitle: "نوع القماش", mats: [["original", "الأصلي"], ["linen", "كتان"], ["cotton", "قطن"], ["velvet", "مخمل معتم"], ["suede", "شامواه"]],
    extraTitle: "درجة الشفافية", extra: ["شفافة", "نصف شفافة", "معتمة", "بلاك أوت"]
  },
  bedroom: {
    colorsTitle: "التشطيب واللون", colorsSub: "اختر التشطيب اللي يناسب غرفتك، ونرسل لك عيّنته.",
    colors: [["أبيض مطفي", "#efece6"], ["كريمي", "#e2d6c1"], ["رمادي فاتح", "#bcb7b0"], ["خشب طبيعي", "#b38c62"], ["جوزي", "#6b4a32"], ["أسود مطفي", "#2b2a29"]],
    typesTitle: "نوع الأبواب", types: ["أبواب مفصلية", "أبواب سحاب", "زجاج بإطار", "بدون أبواب"]
  }
};

/* plain-language details per section */
function specs(p) {
  const sc = secOfProd(p), cat = catOf(p), t = (p.name || "") + " " + (p.description || "") + " " + (cat ? cat.name : "");
  if (sc === "curtain") {
    const sheer = /شفاف|شيفون|Sheer/i.test(t), black = /بلاك|معتم/.test(t);
    return [["النوع", cat ? cat.name : ""], ["اللون في الصورة", p.tone || ""], ["القماش", p.fabric || (sheer ? "شيفون خفيف" : "تختاره من مكتبة أقمشة الستائر")], ["الشفافية", sheer ? "شفافة، تُدخل الضوء وتحفظ الخصوصية في النهار" : black ? "معتمة، تحجب الضوء" : "نصف شفافة، ويمكن إضافة بطانة بلاك أوت"], ["المقاس", p.sizes || "تُفصَّل على مقاس النافذة أو الجدار"]].filter(r => r[1]);
  }
  if (sc === "bedroom") return [["النوع", cat ? cat.name : ""], ["اللون في الصورة", p.tone || ""], ["التشطيب", p.fabric || "خشب، مطفي أو لامع، حسب اختيارك"], ["التفاصيل", p.materials || ""], ["المقاس", p.sizes || "يُصمَّم على مقاس الجدار والغرفة"]].filter(r => r[1]);
  return [["النوع", cat ? cat.name : ""], ["اللون في الصورة", p.tone || ""], ["القماش", p.fabric || "تختاره من مكتبة الأقمشة في المعرض"], ["التفاصيل", p.materials || ""], ["المقاس", p.sizes || "يُفصَّل على مقاس مساحتك"]].filter(r => r[1]);
}

/* ---------- data ---------- */
async function load() {
  try { const c = sessionStorage.getItem("arj_data7"); if (c) { Object.assign(S, JSON.parse(c)); S.loaded = true; chrome(); render(); } } catch (e) {}
  const [c, p, s, fc, fb, pc] = await Promise.all([
    sb.from("categories").select("*").order("sort"),
    sb.from("products").select("id,code,name,category_id,description,fabric,sizes,materials,videos,highlights,is_new,featured,illustrative,source,approved,sort,images,tone,created_at").order("sort").order("created_at"),
    sb.from("settings").select("*"),
    sb.from("fabric_collections").select("*").order("sort"),
    sb.from("fabrics").select("id,collection_id,code,name,image_url,color,sort").order("sort"),
    sb.from("product_collections").select("*")
  ]);
  if (c.error || p.error) {
    if (!S.loaded) app.innerHTML = `<div class="empty"><h3>تعذّر تحميل المعرض</h3><p>تأكد من اتصال الإنترنت وحاول مرة ثانية.</p><button class="btn" onclick="location.reload()">حاول مرة ثانية</button></div>`;
    return;
  }
  (s.data || []).forEach(r => S.settings[r.key] = r.value);
  const showAll = S.settings.show_unapproved !== false && S.settings.show_unapproved !== "false";
  S.cats = c.data; S.prods = p.data.filter(x => showAll || x.source !== "web" || x.approved);
  S.cols = fc.data || []; S.fabs = fb.data || []; S.links = pc.data || [];
  S.loaded = true;
  try { sessionStorage.setItem("arj_data7", JSON.stringify({ cats: S.cats, prods: S.prods, cols: S.cols, fabs: S.fabs, links: S.links, settings: S.settings })); } catch (e) {}
  chrome(); render(true);
}
function chrome() {
  const l = waLink("السلام عليكم، أتواصل معكم من كتالوج أرجوان هوم.");
  ["#hdrWa", "#ftWa", "#ftWaB"].forEach(s => { const a = $(s); if (a) a.href = l; });
  $("#ftWa").textContent = "+" + waNum();
  if (S.settings.logo_url) $("#logoImg").innerHTML = `<img src="${esc(S.settings.logo_url)}" alt="">`;
}

/* ---------- router ---------- */
function parse() {
  const h = location.hash.replace(/^#\/?/, ""); const [path, qs] = h.split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] || "home", arg: parts[1], q: new URLSearchParams(qs || "") };
}
let lastKey = "", curSec = "";
function render(refresh) {
  if (window.__unmini) { window.__unmini(); window.__unmini = null; }
  if (!S.loaded) return;
  let r = parse();
  // old links keep working
  if (r.name === "c") { const c = S.cats.find(x => x.slug === r.arg); history.replaceState(null, "", `#/s/${secOfCat(c)}${c ? "?cat=" + encodeURIComponent(c.slug) : ""}`); r = parse(); }
  if (r.name === "all") { history.replaceState(null, "", `#/s/${SECS[r.q.get("sec")] ? r.q.get("sec") : "sofa"}`); r = parse(); }
  const key = location.hash;
  if (refresh && (r.name === "p" || r.name === "s" || r.name === "find") && lastKey === key) return;
  if (lastKey && !refresh) try { sessionStorage.setItem("arj_sc_" + lastKey, scrollY); } catch (e) {}
  closeLb();
  const go = () => {
    curSec = r.name === "s" ? (SECS[r.arg] ? r.arg : "sofa") : r.name === "p" && byCode(r.arg) ? secOfProd(byCode(r.arg)) : "";
    document.body.classList.toggle("pp", r.name === "p");
    ({ home, s: section, p: product, find }[r.name] || home)(r); markNav(); settleImgs(app);
    if (key !== lastKey) { let y = 0; try { y = +sessionStorage.getItem("arj_sc_" + key) || 0; } catch (e) {} scrollTo(0, r.name === "p" ? 0 : y); }
    lastKey = key;
  };
  if (!refresh && lastKey && document.startViewTransition && !RM.matches) document.startViewTransition(go); else go();
}
addEventListener("hashchange", () => render());
function markNav() { document.querySelectorAll("#bnav a, .hnav a[data-s]").forEach(a => a.classList.toggle("on", a.dataset.s === curSec)); }
addEventListener("scroll", () => $("#hdr").classList.toggle("line", scrollY > 8), { passive: true });

/* ---------- cards ---------- */
// small card for strips
function sc(p) {
  return `<a class="sc" href="#/p/${encodeURIComponent(p.code)}"><div class="im">${pic(firstImg(p), 900, p.name, "(max-width:760px) 78vw, 420px")}${p.source === "web" ? '<span class="tag">صورة توضيحية</span>' : ""}</div>
    <div class="t"><h3>${esc(p.name)}</h3><span class="code">${esc(p.code)}</span></div></a>`;
}
// editorial card, shaped by its section
function pc(p, sec) {
  const im = imgsOf(p)[0] || (p.images || [])[0], u = im && im.url, cat = catOf(p);
  const fin = sec === "bedroom" ? FAM.filter(f => famsOf(p).includes(f.k)).slice(0, 3) : [];
  const lens = sec === "curtain" && u ? `<span class="lens" style="background-image:${bgUrl(u, 900)};background-position:${focus(im, sec)}" aria-hidden="true"></span>` : "";
  return `<a class="pc" href="#/p/${encodeURIComponent(p.code)}">
    <div class="im">${pic(u, 1400, p.name, "(max-width:900px) 100vw, 800px")}${p.source === "web" ? '<span class="tag">صورة توضيحية</span>' : ""}${(p.videos || []).length ? `<span class="tag vtag">${I.play}فيديو</span>` : (sec === "bedroom" ? imgsOf(p).some(i => i.wmask) : imgsOf(p).some(i => i.mask)) ? `<span class="tag vtag ctag"><i></i>${sec === "bedroom" ? "جرّب ألوان الخشب" : "جرّب الألوان"}</span>` : ""}${lens}</div>
    <div class="t"><div class="r1"><h3>${esc(p.name)}</h3><span class="code">${esc(p.code)}</span></div>
      ${p.description ? `<p class="ds">${esc(p.description)}</p>` : ""}
      ${fin.length ? `<div class="fin">${fin.map(f => `<i style="background:${f.hex}"></i>`).join("")}<span>${esc(p.tone || "")}</span></div>` : `<div class="mt">${cat ? `<span>${esc(cat.name)}</span>` : ""}${p.tone && sec !== "bedroom" ? `<span><b>${esc(p.tone)}</b></span>` : ""}</div>`}
    </div></a>`;
}

/* ---------- home ---------- */
function home() {
  const hero = S.settings.hero_url || secCover("sofa");
  const feat = (S.prods.filter(p => p.featured).length ? S.prods.filter(p => p.featured) : S.prods.filter(p => p.source === "own")).slice(0, 10);
  const room = sec => {
    const list = secProds(sec), cats = secCats(sec);
    return `<a class="room" href="#/s/${sec}"><div class="im">${pic(secCover(sec), 1600, SECS[sec].name, "(max-width:900px) 100vw, 800px")}</div>
      <div class="t"><h2>${SECS[sec].name}</h2><p>${SECS[sec].intro}</p>
        <div class="meta">${(cats.length ? cats.slice(0, 4).map(c => c.name) : SECS[sec].meta).map(m => `<span>${esc(m)}</span>`).join("")}</div>
        <span class="lnk">${list.length ? "تصفّح " + nCount(list.length) : "تعرّف على القسم"}${I.arr}</span></div></a>`;
  };
  // close-up tiles from real photos
  const matSrc = [
    ["أقمشة الكنب", "بوكليه، مخمل، كتان وشانيل", "sofa", ["AH-163", "AH-157", "AR-049"]],
    ["أقمشة الستائر", "شيفون، كتان، مخمل وبلاك أوت", "curtain", ["AH-211", "AH-200", "AH-197"]],
    ["الخشب والتشطيبات", "مطفي، لامع، وخشب طبيعي", "bedroom", ["AH-174", "AH-176", "AH-184"]],
    ["الزجاج والإضاءة", "أبواب زجاج بإطار وإضاءة مخفية", "bedroom", ["AH-185", "AH-177", "AH-173"]]
  ].map(([n, s, sec, codes]) => { const p = codes.map(byCode).find(Boolean); const im = p && imgsOf(p)[0]; return im ? `<a class="mat" href="#/p/${encodeURIComponent(p.code)}" style="background-image:${bgUrl(im.url, 1200)};background-position:${focus(im, sec)}"><span>${n}<small>${s}</small></span></a>` : ""; }).join("");
  app.innerHTML = `
  <section class="hero"><div class="im">${pic(hero, 2000, "", "100vw", true)}</div>
    <div class="cap"><h1>${esc(S.settings.tagline || "بيتك، بمقاسك وذوقك")}</h1>
      <p>كنب وجلسات، خزائن وغرف نوم، وستائر. اختر التصميم، ونفصّله لك بالمقاس والقماش واللون.</p>
      <a class="btn light" href="#rooms" id="toRooms">تصفّح التصاميم</a></div></section>
  <section class="intro"><h2>ثلاثة أقسام، وكل قطعة تُصنع لبيتك</h2><p>ما عندنا مقاس جاهز. تختار الشكل اللي يعجبك من هنا، وتجي المعرض تختار القماش أو التشطيب، ونفصّله على مقاس مساحتك.</p></section>
  <section class="rooms" id="rooms">${SEC_KEYS.map(room).join("")}</section>
  ${feat.length ? `<section class="feat"><div class="wrap shead"><div><h2>من تنفيذ المعرض</h2><p>تصاميم نفّذناها لعملائنا</p></div></div><div class="strip">${feat.map(sc).join("")}</div></section>` : ""}
  ${matSrc ? `<section class="mats"><div class="wrap"><div class="shead"><div><h2>الخامات والتشطيبات</h2><p>قرّب الصورة وشوف التفاصيل اللي تفرق</p></div></div><div class="mgrid">${matSrc}</div></div></section>` : ""}
  <section class="about" id="about"><div class="wrap"><div class="in">
    <div><h2>عن أرجوان هوم</h2><p class="lead">معرض يفصّل الكنب والمجالس، الخزائن وغرف النوم، والستائر. نشتغل معك من اختيار الشكل إلى التركيب في بيتك.</p></div>
    <ul class="facts">
      <li><b>تفصيل بالمقاس</b><span>كل قطعة تُصنع على مقاس مجلسك أو جدارك أو نافذتك.</span></li>
      <li><b>تختار القماش والتشطيب</b><span>مكتبة أقمشة وتشطيبات في المعرض تشوفها وتلمسها بنفسك.</span></li>
      <li><b>مودرن وكلاسيك</b><span>من الزوايا العصرية إلى المجالس العربية والستائر الكلاسيكية.</span></li>
      <li><b>نرد عليك على واتساب</b><span>أرسل التصميم اللي عجبك ونتفق على التفاصيل.</span></li>
    </ul></div></div></section>`;
  $("#toRooms").onclick = e => { e.preventDefault(); $("#rooms").scrollIntoView({ behavior: RM.matches ? "auto" : "smooth" }); };
}

/* ---------- section page: categories, search, colour ---------- */
const norm = s => String(s || "").toLowerCase().replace(/[ًٌٍَُِّْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
const matchQ = (p, q) => { if (!q) return true; const hay = norm([p.name, p.description, p.tone, p.code, (catOf(p) || {}).name, (p.highlights || []).join(" ")].join(" ")); return norm(q).split(/\s+/).filter(Boolean).every(w => hay.includes(w)); };
function section(r) {
  const sec = SECS[r.arg] ? r.arg : "sofa", all = secProds(sec), cats = secCats(sec);
  let cat = r.q.get("cat") || "", q = r.q.get("q") || "", col = r.q.get("c") || "";
  const famsHere = FAM.filter(f => all.some(p => famsOf(p).includes(f.k)));
  app.innerHTML = `
  <section class="shero"><div class="im">${pic(secCover(sec), 2000, "", "100vw", true)}</div><div class="cap"><h1>${SECS[sec].name}</h1><p>${SECS[sec].intro}</p></div></section>
  <div class="tools" id="tools">
    <nav class="cats" id="cats" aria-label="الأنواع"><a href="#" data-cat="">الكل<sup>${all.length}</sup></a>${cats.map(c => `<a href="#" data-cat="${esc(c.slug)}">${esc(c.name)}<sup>${S.prods.filter(p => p.category_id === c.id).length}</sup></a>`).join("")}</nav>
    <div class="frow"><label class="srch">${I.search}<input id="q" type="search" placeholder="ابحث بالاسم أو اللون أو الرقم" value="${esc(q)}" aria-label="ابحث في ${SECS[sec].name}"></label>
      ${famsHere.length > 1 ? `<button class="fbtn" id="fbtn" type="button" aria-expanded="false"><i></i>اللون</button>` : ""}</div>
    <div class="colors" id="colors">${famsHere.map(f => `<button type="button" data-c="${f.k}"><i style="background:${f.hex}"></i>${f.n}</button>`).join("")}</div>
  </div>
  <div class="rcount" id="rc"></div>
  <div class="ed ${sec}" id="res"></div>`;
  const draw = (scrollTop) => {
    const cc = S.cats.find(x => x.slug === cat);
    const list = all.filter(p => (!cc || p.category_id === cc.id) && (!col || famsOf(p).includes(col)) && matchQ(p, q));
    $("#res").innerHTML = list.length ? list.map(p => pc(p, sec)).join("") : `<div class="empty" style="grid-column:1/-1"><h3>ما لقينا تصميم بهذا البحث</h3><p>جرّب كلمة ثانية أو امسح الفلاتر.</p><button class="btn line" type="button" data-clear>امسح الفلاتر</button></div>`;
    settleImgs($("#res"));
    const filtered = cat || col || q;
    $("#rc").innerHTML = `<span>${nCount(list.length)}${cc ? " في " + esc(cc.name) : ""}</span>${filtered ? `<button type="button" data-clear>امسح الفلاتر</button>` : ""}`;
    app.querySelectorAll("[data-clear]").forEach(b => b.onclick = () => { cat = ""; col = ""; q = ""; $("#q").value = ""; sync(true); });
    document.querySelectorAll("#cats a").forEach(a => a.classList.toggle("on", a.dataset.cat === cat));
    document.querySelectorAll("#colors button").forEach(b => b.classList.toggle("on", b.dataset.c === col));
    const fb = $("#fbtn"); if (fb) fb.classList.toggle("on", !!col);
    const ps = new URLSearchParams(); if (cat) ps.set("cat", cat); if (q) ps.set("q", q); if (col) ps.set("c", col);
    const nh = `#/s/${sec}${ps.toString() ? "?" + ps : ""}`;
    if (location.hash !== nh) { history.replaceState(null, "", nh); lastKey = nh; }
    if (scrollTop) { const t = $("#tools").offsetTop - parseInt(getComputedStyle(document.documentElement).getPropertyValue("--hdr")); if (scrollY > t) scrollTo(0, t); }
  };
  const sync = st => { const t = () => draw(st); document.startViewTransition && !RM.matches ? document.startViewTransition(t) : t(); };
  document.querySelectorAll("#cats a").forEach(a => a.onclick = e => { e.preventDefault(); if (cat === a.dataset.cat) return; cat = a.dataset.cat; sync(true); a.scrollIntoView({ inline: "center", block: "nearest" }); });
  let qt; $("#q").oninput = e => { clearTimeout(qt); qt = setTimeout(() => { q = e.target.value.trim(); draw(false); }, 180); };
  const fb = $("#fbtn"); if (fb) fb.onclick = () => { const o = $("#colors").classList.toggle("open"); fb.setAttribute("aria-expanded", o); };
  document.querySelectorAll("#colors button").forEach(b => b.onclick = () => { col = col === b.dataset.c ? "" : b.dataset.c; sync(true); });
  if (col) $("#colors").classList.add("open");
  draw(false);
  const on = $("#cats a.on"); if (on) on.scrollIntoView({ inline: "center", block: "nearest" });
}

/* ---------- search across all sections ---------- */
function find(r) {
  let q = r.q.get("q") || "";
  app.innerHTML = `<div class="find"><h1>ابحث في التصاميم</h1>
    <label class="srch">${I.search}<input id="fq" type="search" placeholder="مثلاً: زاوية رمادية، دولاب زجاج، ستارة كحلي" value="${esc(q)}" aria-label="ابحث في كل التصاميم"></label>
    <div class="sug">${["زاوية", "مجلس", "بوكليه", "دولاب زجاج", "غرفة ملابس", "ويفي", "شيفون", "كحلي"].map(s => `<button type="button">${s}</button>`).join("")}</div></div>
    <div class="rcount" id="rc"></div><div class="ed sofa" id="res"></div>`;
  const draw = () => {
    const list = q ? S.prods.filter(p => matchQ(p, q)) : [];
    $("#res").innerHTML = q ? (list.length ? list.map(p => pc(p, secOfProd(p))).join("") : `<div class="empty" style="grid-column:1/-1"><h3>ما لقينا نتيجة</h3><p>جرّب كلمة أقصر، أو تصفّح الأقسام.</p></div>`) : "";
    $("#rc").innerHTML = q ? `<span>${nCount(list.length)}</span>` : "";
    settleImgs($("#res"));
    const nh = "#/find" + (q ? "?q=" + encodeURIComponent(q) : ""); if (location.hash !== nh) { history.replaceState(null, "", nh); lastKey = nh; }
  };
  let t; $("#fq").oninput = e => { clearTimeout(t); t = setTimeout(() => { q = e.target.value.trim(); draw(); }, 180); };
  app.querySelectorAll(".sug button").forEach(b => b.onclick = () => { q = b.textContent; $("#fq").value = q; draw(); });
  draw(); if (!q) setTimeout(() => $("#fq").focus(), 50);
}

/* ---------- product ---------- */
let V = null;
function fabricsFor(p) {
  const ids = S.links.filter(l => l.product_id === p.id).map(l => l.collection_id);
  const cols = ids.length ? S.cols.filter(c => ids.includes(c.id)) : S.cols;
  const fabs = S.fabs.filter(f => f.image_url && cols.some(c => c.id === f.collection_id));
  return { cols: cols.filter(c => fabs.some(f => f.collection_id === c.id)), fabs };
}
function product(r) {
  const p = byCode(r.arg);
  if (!p) { app.innerHTML = `<div class="empty"><h3>هذا التصميم غير موجود</h3><p>يمكن انحذف أو تغيّر رقمه.</p><a class="btn" href="#/">الرئيسية</a></div>`; return; }
  try { const k = "arj_v_" + p.id; if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, 1); sb.rpc("add_view", { pid: p.id }).then(() => {}); } } catch (e) {}
  const cat = catOf(p), imgs = imgsOf(p), vids = p.videos || [], sec = secOfProd(p), O = OPT[sec], F = fabricsFor(p);
  const media = [...vids.map(v => ({ v })), ...imgs.map(im => ({ im }))], nv = vids.length;
  const masked = sec === "bedroom" ? imgs.some(i => i.wmask) : imgs.some(i => i.mask);
  V = { p, sec, idx: 0, color: null, type: null, mat: "original", zone: "all", pieces: null, picking: false, scenes: {}, imgs, nv, F, masked, wood: null, finish: "satin", finSet: false, wgroups: null, cmp: false };
  const rel = S.prods.filter(x => x.category_id === p.category_id && x.code !== p.code).slice(0, 10);
  const main = imgs[0];
  const det = main ? [["", "200%"], ["", "340%"], ["", "340%"]] : [];
  const fpos = main ? focus(main, sec).split(" ").map(parseFloat) : [50, 50];
  const detPos = [[fpos[0], fpos[1]], [Math.max(8, fpos[0] - 22), Math.min(92, fpos[1] + 8)], [Math.min(92, fpos[0] + 22), Math.max(8, fpos[1] - 6)]];
  app.innerHTML = `<div class="pg">
    <div class="gcol">
      <div class="gal" id="stage">
        <div class="slides" id="slides">${media.map((m, i) => m.v ? `<div class="slide vid" data-i="${i}"><video src="${esc(m.v.url)}" ${m.v.poster ? `poster="${esc(m.v.poster)}"` : ""} muted loop playsinline controls preload="${i ? "metadata" : "auto"}" aria-label="فيديو ${esc(p.name)}"></video></div>`
          : `<div class="slide" data-i="${i}">${pic(m.im.url, 1800, `${p.name}، صورة ${i - nv + 1}`, "(max-width:900px) 100vw, 800px", !i)}<canvas></canvas></div>`).join("")}</div>
        ${media.length > 1 ? `<span class="cnt" id="cnt">1 / ${media.length}</span><button class="gnav p" id="gp" aria-label="السابقة">${I.prev}</button><button class="gnav n" id="gn" aria-label="التالية">${I.next}</button>` : ""}
        ${imgs.length ? `<button class="zoomhint" id="zh" aria-label="تكبير الصورة" ${nv ? "hidden" : ""}>${I.zoom}</button>` : ""}
      </div>
      ${media.length > 1 ? `<div class="thumbs" id="thumbs">${media.map((m, i) => `<button type="button" data-t="${i}" class="${i ? "" : "on"}" aria-label="صورة ${i + 1}">${m.v ? (m.v.poster ? `<img src="${esc(m.v.poster)}" alt="">` : "") : `<img src="${esc(C.img(m.im.url, 200))}" alt="" loading="lazy">`}</button>`).join("")}</div>` : ""}
    </div>
    <div class="info">
      <div class="crumb"><a href="#/s/${sec}">${SECS[sec].name}</a>${cat ? `${I.next}<a href="#/s/${sec}?cat=${encodeURIComponent(cat.slug)}">${esc(cat.name)}</a>` : ""}</div>
      <h1>${esc(p.name)}</h1><span class="code">${esc(p.code)}</span>
      ${p.description ? `<p class="ds">${esc(p.description)}</p>` : ""}
      ${(p.highlights || []).length ? `<ul class="hl">${p.highlights.map(h => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
      ${masked && sec === "bedroom" ? woodBlock(imgs) + `<div class="blk"><h2>${O.typesTitle}</h2><div class="chipr" id="types">${(O.types || []).map(t => `<button type="button">${esc(t)}</button>`).join("")}</div></div>` : masked ? `<div class="blk tryon"><h2>${O.colorsTitle}</h2><p class="sub">${O.colorsSub}</p>
        <div id="sws">${swGroups(O)}</div>
        <h3 class="mh">طبّق على</h3><div class="chipr" id="zones"><button type="button" data-z="all" class="on">كل القماش</button><button type="button" data-z="pick">قطعة أختارها من الصورة</button></div>
        <p class="cnote" id="cnote" aria-live="polite"></p>
        <button class="btn line wide" type="button" id="reset" hidden>رجّع الصورة الأصلية</button></div>`
      : `<div class="blk"><h2>${O.colorsTitle}</h2><p class="sub">${sec === "bedroom" ? `تغيير لون الخشب في الصورة غير متوفر لهذا التصميم${(imgs.find(i => i.wfxr) || {}).wfxr ? " (" + esc(imgs.find(i => i.wfxr).wfxr) + ")" : ""}. اختر التشطيب اللي يعجبك ويوصلنا مع طلبك.` : `تغيير اللون في الصورة غير متوفر لهذا التصميم${(imgs.find(i => i.fxr) || {}).fxr ? " (" + esc(imgs.find(i => i.fxr).fxr) + ")" : ""}. اختر اللون اللي يعجبك ويوصلنا مع طلبك.`}</p>
        <div class="sws" id="sws">${O.colors.map(([n, h]) => `<button class="sw" type="button" data-hex="${h}" data-n="${esc(n)}"><i style="background:${h}"></i>${esc(n)}</button>`).join("")}</div><p class="cnote" id="cnote" aria-live="polite"></p></div>
      <div class="blk"><h2>${O.typesTitle}</h2><div class="chipr" id="types">${(O.types || O.mats.slice(1).map(m => m[1])).map(t => `<button type="button">${esc(t)}</button>`).join("")}</div></div>`}
      ${O.extra ? `<div class="blk"><h2>${O.extraTitle}</h2><div class="chipr" id="extra">${O.extra.map(t => `<button type="button">${esc(t)}</button>`).join("")}</div></div>` : ""}
      <div class="blk"><h2>التفاصيل</h2><dl class="specs">${specs(p).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
        ${p.source === "web" ? '<p class="ill">صورة توضيحية تعرض فكرة التصميم، وننفّذه لك بالتنسيق مع المعرض.</p>' : ""}</div>
      <div class="ctab"><button class="btn wide" data-pick type="button">${I.wa}اطلب هذا التصميم على واتساب</button><small id="pickNote">نرد عليك ونتفق على المقاس والقماش واللون.</small></div>
      ${F.fabs.length ? fabSection(F) : ""}
    </div>
    ${main ? `<section class="det"><h2>${sec === "curtain" ? "قرب من نسيج القماش" : sec === "bedroom" ? "التفاصيل والتشطيب" : "تفاصيل مقرّبة"}</h2>
      <div class="dgrid">${det.map((d, i) => `<div class="d" data-z="0" role="img" aria-label="تفصيل مقرّب ${i + 1}" style="background-image:${bgUrl(main.url, 1800)};background-size:${d[1]};background-position:${detPos[i][0]}% ${detPos[i][1]}%"></div>`).join("")}</div></section>` : ""}
    ${imgs.length > 1 ? `<section class="more"><h2>صور التصميم</h2><div class="stack">${imgs.slice(1).map((im, i) => `<div class="im" data-z="${i + 1}">${pic(im.url, 1600, `${p.name}، صورة ${i + 2}`, "(max-width:900px) 100vw, 680px")}</div>`).join("")}</div></section>` : ""}
    ${rel.length ? `<section class="rel"><div class="shead"><h2>تصاميم مشابهة</h2>${cat ? `<a class="lnk" href="#/s/${sec}?cat=${encodeURIComponent(cat.slug)}">عرض الكل${I.arr}</a>` : ""}</div><div class="strip">${rel.map(sc).join("")}</div></section>` : ""}
  </div>`;
  $("#abarB").innerHTML = `${I.wa}اطلب هذا التصميم على واتساب`;
  if (masked) {
    const mini = document.createElement("button"); mini.id = "mini"; mini.type = "button"; mini.className = "mini"; mini.setAttribute("aria-label", "ارجع للصورة");
    mini.innerHTML = `<canvas></canvas>`; app.querySelector(".pg").appendChild(mini);
    mini.onclick = () => window.scrollTo({ top: 0, behavior: RM.matches ? "auto" : "smooth" });
    const stage = $("#stage"), ctl = app.querySelector(".tryon"), mq = matchMedia("(max-width:899px)");
    let raf = 0, shown = false;
    const sync = () => { raf = 0; if (!mini.isConnected) return;
      const hdr = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hdr")) || 64, ph = mini.offsetHeight || innerHeight * 0.36;
      const st = stage.getBoundingClientRect(), c = ctl.getBoundingClientRect();
      // the photo has scrolled away, and the colour block is on screen below the preview
      const on = mq.matches && st.bottom < hdr + ph * 0.85 && c.top < innerHeight - 40 && c.bottom > hdr + ph + 90;
      if (on !== shown) { shown = on; mini.classList.toggle("show", on); if (on) updMini(); } };
    const tick = () => { if (!raf) raf = requestAnimationFrame(sync); };
    addEventListener("scroll", tick, { passive: true }); addEventListener("resize", tick);
    window.__unmini = () => { removeEventListener("scroll", tick); removeEventListener("resize", tick); };
  }

  // gallery
  const slides = $("#slides"), first = slides.querySelector(".slide > img, .slide > video");
  const setAr = (w, h, lo) => { if (!w) return; const ar = Math.min(3 / 2, Math.max(lo, w / h)); slides.querySelectorAll(".slide").forEach(s => s.style.setProperty("--ar", ar)); };
  if (first && first.tagName === "VIDEO") { const f = () => setAr(first.videoWidth, first.videoHeight, 9 / 16); first.readyState >= 1 ? f() : first.addEventListener("loadedmetadata", f, { once: true }); }
  else if (first) { const f = () => setAr(first.naturalWidth, first.naturalHeight, 4 / 5); first.complete ? f() : first.addEventListener("load", f, { once: true }); }
  const vids2 = [...slides.querySelectorAll("video")];
  if (vids2.length && "IntersectionObserver" in window) { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting && e.intersectionRatio > .6) e.target.play().catch(() => {}); else e.target.pause(); }), { threshold: [0, .6, 1] }); vids2.forEach(v => io.observe(v)); }
  const cur = () => Math.round(Math.abs(slides.scrollLeft) / slides.clientWidth);
  const go = i => { const n = slides.children.length; if (!n) return; i = (i + n) % n; slides.scrollTo({ left: -i * slides.clientWidth * (getComputedStyle(slides).direction === "rtl" ? 1 : -1), behavior: RM.matches ? "auto" : "smooth" }); };
  if ($("#gp")) { $("#gp").onclick = () => go(cur() - 1); $("#gn").onclick = () => go(cur() + 1); }
  app.querySelectorAll("#thumbs [data-t]").forEach(b => b.onclick = () => go(+b.dataset.t));
  let st; slides.addEventListener("scroll", () => { clearTimeout(st); st = setTimeout(() => { const i = cur(); if (i !== V.idx) { V.idx = i; const c = $("#cnt"); if (c) c.textContent = `${i + 1} / ${media.length}`; const z = $("#zh"); if (z) z.hidden = i < nv; app.querySelectorAll("#thumbs [data-t]").forEach(b => b.classList.toggle("on", +b.dataset.t === i)); if (active()) applyFabric(true); } }, 60); }, { passive: true });
  slides.onclick = e => {
    if (e.target.closest("video")) return; const i = cur(); if (i < nv) return;
    if (V.picking) { pickPiece(e, slides.querySelector(`.slide[data-i="${i}"]`)); return; }
    openLb(imgs, i - nv);
  };
  if ($("#zh")) $("#zh").onclick = () => openLb(imgs, Math.max(0, cur() - nv));
  app.querySelectorAll("[data-z]").forEach(d => d.onclick = () => openLb(imgs, +d.dataset.z));
  app.querySelectorAll("[data-pick]").forEach(b => b.onclick = pick);

  // colour, material, zone
  const tryon = V.masked && sec !== "bedroom";
  if (V.masked && sec === "bedroom") bindWood(go);
  app.querySelectorAll("#sws .sw").forEach(b => b.onclick = () => {
    const same = V.color && V.color.hex === b.dataset.hex;
    V.color = same ? null : { hex: b.dataset.hex, n: b.dataset.n };
    app.querySelectorAll("#sws .sw").forEach(x => x.classList.toggle("on", !same && x === b));
    if (tryon) { if (V.idx < nv) go(nv); applyFabric(); } else note(V.color ? `اخترت: ${V.color.n}` : "");
    updPickNote();
  });
  app.querySelectorAll("#mats button").forEach(b => b.onclick = () => {
    V.mat = b.dataset.m; app.querySelectorAll("#mats button").forEach(x => x.classList.toggle("on", x === b));
    if (V.idx < nv) go(nv); applyFabric(); updPickNote();
  });
  app.querySelectorAll("#zones button").forEach(b => b.onclick = () => {
    const z = b.dataset.z; app.querySelectorAll("#zones button").forEach(x => x.classList.toggle("on", x === b));
    V.picking = z === "pick"; V.zone = z === "cushions" ? "cushions" : "all"; if (z !== "pick") V.pieces = null; else V.pieces = V.pieces || new Set();
    $("#stage").classList.toggle("picking", V.picking);
    if (V.picking) { if (V.idx < nv) go(nv); note("اضغط على القطعة اللي تبي تغيّرها في الصورة. تقدر تختار أكثر من قطعة."); window.scrollTo({ top: 0, behavior: RM.matches ? "auto" : "smooth" }); }
    applyFabric();
  });
  if ($("#reset")) $("#reset").onclick = resetFabric;
  app.querySelectorAll("#types button, #extra button").forEach(b => b.onclick = () => {
    const grp = b.parentElement.id, key = grp === "extra" ? "extra" : "type", same = V[key] === b.textContent; V[key] = same ? null : b.textContent;
    b.parentElement.querySelectorAll("button").forEach(x => x.classList.toggle("on", !same && x === b)); updPickNote();
  });
  bindFabs();
  const kh = e => { if (!document.body.contains(slides)) return removeEventListener("keydown", kh); if ($("#lb").classList.contains("open")) return; if (e.key === "ArrowLeft") go(cur() + 1); if (e.key === "ArrowRight") go(cur() - 1); };
  addEventListener("keydown", kh);
}
$("#abarB").onclick = () => pick();
const note = t => { const n = $("#cnote"); if (n) n.textContent = t || ""; };
const isW = () => V && V.sec === "bedroom";
const mkOf = im => im && (isW() ? im.wmask : im.mask);
const ENG = () => isW() ? WD : FX;
const ropts = () => isW() ? { wood: V.wood, finish: V.finish, groups: V.wgroups } : { hex: V.color && V.color.hex, mat: V.mat, zone: V.zone, pieces: V.picking ? V.pieces : null };
const active = () => V && (isW() ? !!(V.wood || V.finSet) : (V.color || V.mat !== "original"));
const matName = () => { const o = OPT[V.sec].mats; const m = o && o.find(x => x[0] === V.mat); return m && V.mat !== "original" ? m[1] : ""; };
function updPickNote() {
  const n = $("#pickNote"); if (!n) return;
  const parts = isW() ? [V.wood && "خشب " + WD.WOODS[V.wood].ar, (V.wood || V.finSet) && "تشطيب " + FINN[V.finish], V.wgroups && "على جزء من الخزانة", V.type].filter(Boolean) : [V.color && V.color.n, matName() || V.type, V.extra].filter(Boolean);
  n.textContent = parts.length ? "بنرسل اختيارك مع الطلب: " + parts.join("، ") : "نرد عليك ونتفق على المقاس والقماش واللون.";
  const r = $("#reset"); if (r) r.hidden = !active();
}
/* phones: the photo is above the controls, so show a small live copy of it while choosing */
function updMini() {
  const box = $("#mini"); if (!box || !V) return;
  const slide = document.querySelector(`.slide[data-i="${V.idx}"]`); if (!slide) return;
  const src = slide.classList.contains("colored") ? slide.querySelector("canvas") : slide.querySelector("img"); if (!src) return;
  const cv = box.querySelector("canvas"), w = src.width || src.naturalWidth, h = src.height || src.naturalHeight; if (!w) return;
  cv.width = Math.min(900, w); cv.height = Math.round(cv.width * h / w);
  box.style.setProperty("--mh", Math.min(innerHeight * 0.38, innerWidth * h / w) + "px");
  try { cv.getContext("2d").drawImage(src, 0, 0, cv.width, cv.height); } catch (e) {}
}
function resetFabric() {
  V.wood = null; V.finish = "satin"; V.finSet = false; V.wgroups = null; V.cmp = false;
  app.querySelectorAll("#wsw .wb").forEach(x => x.classList.remove("on")); app.querySelectorAll("#fins button").forEach(x => x.classList.toggle("on", x.dataset.f === "satin"));
  app.querySelectorAll("#wz button").forEach(x => x.classList.toggle("on", x.dataset.g === "all")); if ($("#cmp")) { $("#cmp").setAttribute("aria-pressed", "false"); $("#cmp").hidden = true; }
  V.color = null; V.mat = "original"; V.zone = "all"; V.pieces = null; V.picking = false;
  app.querySelectorAll("#sws .sw").forEach(x => x.classList.remove("on"));
  app.querySelectorAll("#mats button").forEach(x => x.classList.toggle("on", x.dataset.m === "original"));
  app.querySelectorAll("#zones button").forEach(x => x.classList.toggle("on", x.dataset.z === "all"));
  $("#stage").classList.remove("picking");
  document.querySelectorAll(".slide.colored").forEach(s => s.classList.remove("colored"));
  note(""); updPickNote(); updMini();
}

/* the fabric engine: one scene per photo (mask + light bands), then fast re-renders for every choice */
async function getScene(i) {
  const im = V.imgs[i]; if (!im || !mkOf(im)) return null;
  const maxW = matchMedia("(max-width:900px)").matches ? 900 : 1400;
  const cb = u => u + (u.includes("?") ? "&" : "?") + "cors=1"; // separate cache entry, so Safari never reuses a non-CORS copy
  if (!V.scenes[i]) V.scenes[i] = ENG().scene(cb(C.img(im.url, 1600)), cb(mkOf(im)), maxW).catch(e => { console.error(e); return null; });
  return V.scenes[i];
}
function slideCoords(e, slide) { // tap position -> 0..1 in the photo, taking object-fit: cover into account
  const img = slide.querySelector("img"), r = slide.getBoundingClientRect();
  const iw = img.naturalWidth, ih = img.naturalHeight, s = Math.max(r.width / iw, r.height / ih);
  const dw = iw * s, dh = ih * s, ox = (r.width - dw) / 2, oy = (r.height - dh) / 2;
  return [(e.clientX - r.left - ox) / dw, (e.clientY - r.top - oy) / dh];
}
async function pickPiece(e, slide) {
  const i = V.idx - V.nv, sc0 = await getScene(i); if (!sc0) return;
  const [fx, fy] = slideCoords(e, slide), l = FX.pieceAt(sc0, fx, fy);
  if (l < 0) { note("هذا المكان مو من القماش. اضغط على الكنب نفسه."); return; }
  V.pieces = V.pieces || new Set(); V.pieces.has(l) ? V.pieces.delete(l) : V.pieces.add(l);
  note(V.pieces.size ? `اخترت ${V.pieces.size === 1 ? "قطعة وحدة" : V.pieces.size + " قطع"}. اختر اللون أو القماش.` : "اضغط على القطعة اللي تبي تغيّرها.");
  if (!V.color && V.mat === "original" && V.pieces.size) { flashPiece(sc0, slide, l); return; }
  applyFabric(true);
}
function flashPiece(sc0, slide, l) { // show which piece was picked
  const cv = slide.querySelector("canvas"); cv.width = sc0.w; cv.height = sc0.h;
  cv.getContext("2d").putImageData(FX.render(sc0, { hex: "#b98aa6", mat: null, zone: "all", pieces: V.pieces }), 0, 0);
  slide.classList.add("colored"); clearTimeout(flashPiece.t); flashPiece.t = setTimeout(() => { if (!active()) slide.classList.remove("colored"); }, 900);
}
let renderTok = 0;
async function applyFabric(silent) {
  if (!V) return;
  const i = V.idx - V.nv, slide = document.querySelector(`.slide[data-i="${V.idx}"]`), tok = ++renderTok;
  document.querySelectorAll(".slide.colored").forEach(s => { if (s !== slide || !active()) s.classList.remove("colored"); });
  updPickNote();
  if (!active() || !slide || i < 0) { if (!V.picking) note(""); return; }
  if (!V.imgs[i] || !mkOf(V.imgs[i])) { note("المعاينة متوفرة على صور ثانية لهذا التصميم. اسحب للصورة اللي عليها المعاينة."); return; }
  if (!V.scenes[i] && !silent) note("نجهّز الصورة…");
  const sc0 = await getScene(i);
  if (tok !== renderTok) return;
  if (!sc0) { note("ما قدرنا نجهّز المعاينة على هذي الصورة."); return; }
  if (V.picking && (!V.pieces || !V.pieces.size)) { slide.classList.remove("colored"); return; }
  if (isW()) { if (V.wood) await WD.ready(V.wood); if (tok !== renderTok) return; updWz(sc0); }
  const cv = slide.querySelector("canvas"); cv.width = sc0.w; cv.height = sc0.h;
  cv.getContext("2d").putImageData(ENG().render(sc0, ropts()), 0, 0);
  if (!V.cmp) slide.classList.add("colored");
  updMini();
  if (isW()) { note([V.wood && `الخشب: ${WD.WOODS[V.wood].ar}`, `التشطيب: ${FINN[V.finish]}`].filter(Boolean).join("، ") + ". المعاينة تقريبية، والعيّنة الحقيقية تشوفها في المعرض."); const c = $("#cmp"); if (c) c.hidden = false; return; }
  if (!V.picking) note([V.color && `اللون: ${V.color.n}`, matName() && `القماش: ${matName()}`].filter(Boolean).join("، ") + ". المعاينة تقريبية، والعيّنة الحقيقية تشوفها في المعرض.");
}

const swBtn = ([n, h]) => `<button class="sw" type="button" data-hex="${h}" data-n="${esc(n)}" aria-label="${esc(n)}"><i style="background:${h}"></i>${esc(n)}</button>`;
const swGroups = O => O.groups ? O.groups.map(([g, cs]) => `<div class="cgrp"><h4>${esc(g)}</h4><div class="sws">${cs.map(swBtn).join("")}</div></div>`).join("") : `<div class="sws">${O.colors.map(swBtn).join("")}</div>`;

/* wood finishes for wardrobes */
const FINN = { matte: "مطفي", satin: "نصف لامع", gloss: "لامع" };
function woodBlock(imgs) {
  return `<div class="blk tryon wood"><h2>لون الخشب</h2><p class="sub">اختر الخشب ويتغيّر في الصورة مباشرة. المقابض والزجاج والمرايا والإضاءة تبقى مثل ما هي.</p>
    <div class="wsw" id="wsw">${Object.entries(WD.WOODS).map(([k, w]) => `<button type="button" class="wb" data-w="${k}" aria-label="${esc(w.ar)}"><span style="background-image:url('${WD.swatch(k)}')"></span><b>${esc(w.ar)}</b><small dir="ltr">${esc(w.en)}</small></button>`).join("")}</div>
    <h3 class="mh">التشطيب</h3><div class="chipr" id="fins">${Object.entries(FINN).map(([k, n]) => `<button type="button" data-f="${k}" class="${k === "satin" ? "on" : ""}">${n}</button>`).join("")}</div>
    <div id="wzw" hidden><h3 class="mh">طبّق على</h3><div class="chipr" id="wz"><button type="button" data-g="all" class="on">كل الخشب</button><button type="button" data-g="0">اللون الأساسي</button><button type="button" data-g="1">اللون الثاني</button></div></div>
    <p class="cnote" id="cnote" aria-live="polite"></p>
    <div class="wact"><button class="btn line" type="button" id="cmp" aria-pressed="false" hidden>قارن بالأصل</button><button class="btn line" type="button" id="reset" hidden>رجّع الأصل</button></div></div>`;
}
function updWz(sc) { const b = $("#wzw"); if (b) b.hidden = !(sc && sc.two); }
function bindWood(go) {
  const toPhoto = () => { if (V.idx < V.nv) go(V.nv); };
  app.querySelectorAll("#wsw .wb").forEach(b => b.onclick = () => {
    const same = V.wood === b.dataset.w; V.wood = same ? null : b.dataset.w;
    app.querySelectorAll("#wsw .wb").forEach(x => x.classList.toggle("on", !same && x === b));
    if (same && !V.finSet) resetFabric(); else { toPhoto(); applyFabric(); }
  });
  app.querySelectorAll("#fins button").forEach(b => b.onclick = () => {
    V.finish = b.dataset.f; V.finSet = true; app.querySelectorAll("#fins button").forEach(x => x.classList.toggle("on", x === b)); toPhoto(); applyFabric();
  });
  app.querySelectorAll("#wz button").forEach(b => b.onclick = () => {
    const g = b.dataset.g; V.wgroups = g === "all" ? null : new Set([+g]);
    app.querySelectorAll("#wz button").forEach(x => x.classList.toggle("on", x === b)); if (active()) applyFabric();
  });
  const c = $("#cmp"); if (c) c.onclick = () => {
    V.cmp = !V.cmp; c.setAttribute("aria-pressed", V.cmp); c.textContent = V.cmp ? "رجّع للمعاينة" : "قارن بالأصل";
    const slide = document.querySelector(`.slide[data-i="${V.idx}"]`); if (slide && active()) slide.classList.toggle("colored", !V.cmp);
    note(V.cmp ? "هذي الصورة الأصلية." : ""); if (!V.cmp) applyFabric(true); updMini();
  };
}

/* fabric library (shown only when real fabric photos exist) */
let fCol = null;
function fabSection(F) {
  if (!fCol || !F.cols.some(c => c.id === fCol)) fCol = F.cols[0] && F.cols[0].id;
  const list = F.fabs.filter(f => f.collection_id === fCol);
  return `<section class="blk fabs" id="fabs"><h2>مكتبة الأقمشة</h2><p class="sub">اضغط على القماش لتشوفه أكبر.</p>
    ${F.cols.length > 1 ? `<div class="fcols">${F.cols.map(c => `<button type="button" data-fc="${c.id}" class="${c.id === fCol ? "on" : ""}">${esc(c.name)}</button>`).join("")}</div>` : ""}
    <div class="swg">${list.map(f => `<button type="button" data-fb="${esc(f.id)}"><span class="sq" style="background-image:url('${esc(C.img(f.image_url, 400))}');background-color:${esc(f.color)}"></span><b dir="ltr">${esc(f.code)}</b>${f.name ? `<small>${esc(f.name)}</small>` : ""}</button>`).join("")}</div></section>`;
}
function bindFabs() {
  const box = $("#fabs"); if (!box) return;
  box.onclick = e => {
    const c = e.target.closest("[data-fc]"); if (c) { fCol = +c.dataset.fc; box.outerHTML = fabSection(V.F); bindFabs(); return; }
    const b = e.target.closest("[data-fb]"); if (!b) return;
    const f = fabById(b.dataset.fb); if (!f) return;
    $("#fpB").innerHTML = `<div class="sq" style="background-image:url('${esc(C.img(f.image_url, 1000))}')"></div><h3 dir="ltr" style="text-align:right">${esc(f.code)}</h3><p>${esc(f.name || "")}${colOf(f) ? "، " + esc(colOf(f).name) : ""}</p>
      <a class="btn wide" href="${esc(waLink(`السلام عليكم، أبي التصميم ${V.p.name} (رقم ${V.p.code}) بقماش ${f.code}${f.name ? " " + f.name : ""}.\n${baseUrl()}#/p/${encodeURIComponent(V.p.code)}`))}" target="_blank" rel="noopener">${I.wa}أبي التصميم بهذا القماش</a>`;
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

/* ---------- send on WhatsApp ---------- */
function snapshot() {
  const slide = document.querySelector(`.slide[data-i="${V.idx}"]`); if (!slide) return null;
  const src = slide.classList.contains("colored") ? slide.querySelector("canvas") : slide.querySelector("img"); if (!src) return null;
  const w0 = src.naturalWidth || src.width, h0 = src.naturalHeight || src.height; if (!w0) return null;
  const s = Math.min(1, 1000 / w0), cv = document.createElement("canvas"); cv.width = Math.round(w0 * s); cv.height = Math.round(h0 * s);
  try { cv.getContext("2d").drawImage(src, 0, 0, cv.width, cv.height); return cv.toDataURL("image/jpeg", 0.8); } catch (e) { return null; }
}
/* full-resolution final image: the preview is rendered small for speed; the image that is sent is rendered again at full size */
async function hqSnapshot() {
  const i = V.idx - V.nv, im = V.imgs[i]; if (!active() || !im || !mkOf(im)) return null;
  const cb = u => u + (u.includes("?") ? "&" : "?") + "cors=1";
  try {
    const sc = await ENG().scene(cb(C.img(im.url, 2400)), cb(mkOf(im)), 2400);
    if (isW() && V.wood) await WD.ready(V.wood);
    const cv = document.createElement("canvas"); cv.width = sc.w; cv.height = sc.h;
    cv.getContext("2d").putImageData(ENG().render(sc, ropts()), 0, 0);
    return cv.toDataURL("image/jpeg", 0.9);
  } catch (e) { console.error(e); return null; }
}
async function pick() {
  if (!V) return;
  if (active()) C.toast("نجهّز الصورة بدقة عالية…");
  const img = (active() && await hqSnapshot()) || snapshot();
  const extra = isW() ? [V.wood && `الخشب: ${WD.WOODS[V.wood].ar} (${WD.WOODS[V.wood].en})`, (V.wood || V.finSet) && `التشطيب: ${FINN[V.finish]}`, V.wgroups && "على جزء من الخزانة", V.type && `الأبواب: ${V.type}`].filter(Boolean) : [V.color && `${V.sec === "bedroom" ? "التشطيب" : "اللون"}: ${V.color.n}`, (matName() || V.type) && `${V.sec === "bedroom" ? "الأبواب" : "القماش"}: ${matName() || V.type}`, V.extra && `الشفافية: ${V.extra}`, V.picking && V.pieces && V.pieces.size && "على قطع محددة من الصورة"].filter(Boolean);
  const text = [`السلام عليكم، أبي هذا التصميم من أرجوان هوم:`, `${V.p.name}، رقم ${V.p.code}`, ...extra, `${baseUrl()}#/p/${encodeURIComponent(V.p.code)}`].join("\n");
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
