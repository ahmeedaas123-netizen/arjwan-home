window.ARJ = {
  url: "https://tqicoqpasiknbwlylaxw.supabase.co",
  key: "sb_publishable_xH-Dawn_v-odCu_jxpGLFQ_1fHVH0nk",
  bucket: "products"
};
(function () {
  const C = window.ARJ;
  C.sb = window.supabase.createClient(C.url, C.key);
  C.esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Image URL with sizing for fast loading
  C.img = (u, w) => {
    if (!u) return "";
    if (u.startsWith("https://images.unsplash.com/")) return u.split("?")[0] + `?w=${w}&q=72&auto=format&fit=crop`;
    if (u.startsWith("https://images.pexels.com/")) return u.split("?")[0] + `?auto=compress&cs=tinysrgb&w=${w}`;
    return u;
  };
  C.srcset = u => u && (u.startsWith("https://images.unsplash.com/") || u.startsWith("https://images.pexels.com/")) ? [480, 800, 1200, 1800].map(w => `${C.img(u, w)} ${w}w`).join(", ") : "";
  C.store = {
    get(k, d) { try { const v = localStorage.getItem("arj_" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("arj_" + k, JSON.stringify(v)); } catch (e) {} }
  };
  C.toast = (msg, bad) => {
    let t = document.getElementById("toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.className = "show" + (bad ? " bad" : "");
    clearTimeout(t._h); t._h = setTimeout(() => t.className = "", 2600);
  };
  C.fmtDate = d => new Date(d).toLocaleString("ar-SA-u-nu-latn", { dateStyle: "medium", timeStyle: "short" });
})();
