// The book list: all 66 books, and each study by number and passage. On a study page it is
// a sidebar beside the study (open or closed, remembered); on every other page, and on narrow
// screens, it slides in over the page from the button at the top left (or the B key).
(() => {
  const toc = document.getElementById("toc");
  const tocBody = document.getElementById("toc-body");
  const toggle = document.getElementById("toc-toggle");
  if (!toc || !tocBody || !toggle) return;
  const { data, on } = window.BibleStudy;
  const P = window.BiblePrefs;
  const root = document.documentElement;
  const docked = !!document.querySelector(".study-layout");   // a study page
  const narrow = window.matchMedia("(max-width: 860px)");
  const drawer = () => !docked || narrow.matches;
  // The study being read, if any; else the last one studied, whose book opens in the list.
  const here = document.querySelector(".study-pane")?.dataset.key || "";
  const focusKey = () => here || data.last()?.key || "";

  const visible = () => (drawer() ? root.classList.contains("toc-mobile-open") : !root.classList.contains("toc-closed"));
  const syncButton = () => toggle.setAttribute("aria-expanded", visible());

  function setToc(open) {
    if (drawer()) {
      root.classList.toggle("toc-mobile-open", open);
      document.getElementById("toc-scrim").hidden = !open;
      if (open) { load(); setTimeout(() => document.getElementById("toc-filter")?.focus({ preventScroll: true }), 50); }
    } else {
      data.setSetting("tocOpen", open);
    }
    syncButton();
    if (open) revealCurrent();
  }
  toggle.addEventListener("click", () => setToc(!visible()));
  document.getElementById("toc-close").addEventListener("click", () => setToc(false));
  document.getElementById("toc-scrim").addEventListener("click", () => setToc(false));
  narrow.addEventListener("change", syncButton);
  on("change", (e) => { if (e.kind === "settings" || e.kind === "all") syncButton(); });
  syncButton();
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawer() && visible()) setToc(false);
    if ((e.key === "b" || e.key === "B") && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest("input, textarea, select, [contenteditable]")) setToc(!visible());
  });

  // Keep the current study in view in the list.
  function revealCurrent() {
    const cur = toc.querySelector("a[aria-current=page]") || toc.querySelector("li.is-last a");
    if (!cur) return;
    const top = cur.offsetTop - tocBody.offsetTop - tocBody.clientHeight / 3;
    tocBody.scrollTop = Math.max(0, top);
  }

  // Find a book by name or abbreviation.
  const filter = document.getElementById("toc-filter");
  filter.addEventListener("input", () => {
    const q = filter.value.trim().toLowerCase();
    toc.classList.toggle("toc-filtering", !!q);
    let shown = 0;
    for (const li of toc.querySelectorAll(".toc-book")) {
      const hit = !q || li.dataset.find.split(" ").some((w) => w.startsWith(q)) || li.dataset.find.includes(q);
      li.hidden = !hit;
      if (hit) shown++;
    }
    for (const sec of toc.querySelectorAll(".toc-testament")) sec.hidden = !sec.querySelector(".toc-book:not([hidden])");
    const empty = document.getElementById("toc-empty");
    if (empty) empty.hidden = shown > 0;
  });
  filter.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const first = toc.querySelector(".toc-book.has:not([hidden]) details");
    if (first) { first.open = true; first.querySelector("ol a")?.focus(); }
  });

  // Marks for studies with notes or completed.
  function markToc() {
    for (const li of toc.querySelectorAll("li[data-key]")) {
      const done = data.done(li.dataset.key);
      li.classList.toggle("is-done", done);
      li.classList.toggle("has-notes", !done && Object.keys(data.notes(li.dataset.key)).length > 0);
    }
  }
  on("change", markToc);

  // The list itself is one shared file (/toc/), kept in this browser: shown at once from the
  // kept copy, then refreshed in the background if the site has changed. Away from a study
  // page it is loaded the first time the list is opened.
  const TOC_KEY = "bible-study:toc";
  function fill(html) {
    tocBody.innerHTML = html;
    const key = focusKey();
    const book = key && tocBody.querySelector(`details[data-book="${CSS.escape(key.split("/")[0])}"]`);
    if (book) book.open = true;
    const li = key && tocBody.querySelector(`li[data-key="${CSS.escape(key)}"]`);
    if (li) {
      if (here) li.querySelector("a")?.setAttribute("aria-current", "page");
      else li.classList.add("is-last");
    }
    P.localize(tocBody);
    markToc();
    revealCurrent();
    if (filter.value.trim()) filter.dispatchEvent(new Event("input"));
  }
  let loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    let kept = null;
    try { kept = localStorage.getItem(TOC_KEY); } catch {}
    if (kept) fill(kept);
    fetch(tocBody.dataset.src)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error("HTTP " + r.status))))
      .then((html) => {
        html = html.trim();
        if (html === kept) return;
        fill(html);
        try { localStorage.setItem(TOC_KEY, html); } catch {}
      })
      .catch((err) => console.warn("[bible-study] book list:", err));
  }
  if (docked) { load(); requestAnimationFrame(revealCurrent); }
})();
