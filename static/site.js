// Listing pages: "continue where you left off", progress on each study, and search.
(() => {
  const { data, on } = window.BibleStudy;
  const t = window.BiblePrefs.t;

  // ---- Continue ------------------------------------------------------------

  function renderContinue() {
    const cont = document.getElementById("continue");
    const last = data.last();
    if (!cont || !last || !last.url) return;
    cont.href = last.url;
    cont.querySelector(".continue-title").textContent = t(last.title, last.titleKo || last.title);
    cont.querySelector(".continue-meta").textContent = t(last.meta, last.metaKo || last.meta);
    const li = last.key && document.querySelector(`.studies li[data-key="${CSS.escape(last.key)}"]`);
    const total = li ? Number(li.dataset.questions) || 0 : 0;
    const answered = last.key ? Object.keys(data.notes(last.key)).length : 0;
    const prog = cont.querySelector(".continue-progress");
    prog.innerHTML = total ? `<span class="bar"><span style="width:${Math.min(100, (answered / total) * 100)}%"></span></span>${t(`${answered} of ${total} answered`, `${total}개 중 ${answered}개 답함`)}` : "";
    cont.hidden = false;
  }

  // ---- Progress on each study and series --------------------------------------

  const RING = 2 * Math.PI * 9;
  function renderProgress() {
    for (const li of document.querySelectorAll(".studies li[data-key]")) {
      const key = li.dataset.key;
      const total = Number(li.dataset.questions) || 0;
      const answered = Math.min(total, Object.keys(data.notes(key)).length);
      const done = data.done(key);
      li.classList.toggle("has-notes", answered > 0);
      li.classList.toggle("is-done", done);
      const mark = li.querySelector(".mark");
      const label = done ? t("Complete", "완료") : answered ? t(`${answered} of ${total} questions answered`, `${total}개 질문 중 ${answered}개 답함`) : t("Not started", "시작 전");
      mark.title = label;
      mark.setAttribute("aria-label", label);
      mark.innerHTML = done
        ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" class="fill"/><path d="M7.5 12.5l3 3 6-6.5" class="tick"/></svg>'
        : `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" class="track"/><circle cx="12" cy="12" r="9" class="arc" stroke-dasharray="${total ? (answered / total) * RING : 0} ${RING}" transform="rotate(-90 12 12)"/></svg>`;
    }
    for (const card of document.querySelectorAll("[data-series]")) {
      const items = [...card.querySelectorAll(".studies li[data-key]")];
      const done = items.filter((li) => li.classList.contains("is-done")).length;
      const started = items.filter((li) => li.classList.contains("has-notes")).length;
      const el = card.querySelector(".series-progress");
      if (!el) continue;
      el.hidden = !(done || started);
      el.querySelector(".bar > span").style.width = (items.length ? (done / items.length) * 100 : 0) + "%";
      el.querySelector(".label").textContent = t(`${done} of ${items.length} complete`, `${items.length}과 중 ${done}과 완료`) + (started > done ? t(` · ${started - done} in progress`, ` · ${started - done}과 진행 중`) : "");
    }
  }

  renderContinue();
  renderProgress();
  on("change", () => { renderContinue(); renderProgress(); });
  document.addEventListener("uichange", () => { renderContinue(); renderProgress(); });


  // ---- The library ---------------------------------------------------------
  //
  // Layout: every volume has a base thickness (data-w, from its chapters). Both bays share
  // one scale, so the bays get widths in proportion to what they hold; each bay takes the
  // number of shelves that gives the books their best proportion, and every shelf is
  // justified so it is packed wall to wall.
  //
  // Motion: a volume you reach for eases a little up and toward you, on a critically
  // damped spring (no overshoot, no bounce) stepped every frame at the display's refresh
  // rate. The spring can be interrupted at any point, so sweeping across the shelf stays fluid.
  // The movement is small and only follows the reader's hand, so it stays on with "reduce
  // motion"; the drifting dust (ambient motion) is what that setting turns off.

  const ROMAN = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  const roman = (n) => ROMAN.reduce((out, [v, r]) => { while (n >= v) { out += r; n -= v; } return out; }, "");

  const bookcase = document.getElementById("bookcase");
  const tip = document.getElementById("book-tip");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");

  function layoutLibrary() {
    release();
    const bays = [...bookcase.querySelectorAll(".bay")];
    const info = bays.map((bay) => {
      const shelves = bay.querySelector(".shelves");
      const slots = [...shelves.querySelectorAll(".slot")];
      return { shelves, slots, base: slots.map((s) => Number(s.dataset.w) || 30) };
    });
    const stacked = window.innerWidth < 900;
    if (!stacked) {
      bookcase.style.setProperty("--ot", info[0].base.reduce((a, w) => a + w, 0) + "fr");
      bookcase.style.setProperty("--nt", info[1].base.reduce((a, w) => a + w, 0) + "fr");
    }
    for (const b of info) {
      b.shelves.classList.remove("laid");
      b.shelves.replaceChildren(...b.slots);
    }
    const geometry = (rowh) => {
      const plank = Math.max(14, Math.min(26, rowh * 0.065));
      return { rowh, plank, bh: (rowh - plank) * 0.84 };
    };
    let shared = null;
    for (const b of info) {
      const W = b.shelves.clientWidth - 20 - b.slots.length;
      const H = stacked ? Math.min(300, window.innerHeight * 0.42) : b.shelves.clientHeight;
      const sum = b.base.reduce((a, w) => a + w, 0);
      let best = null;
      for (let R = 1; R <= 6; R++) {
        const g = geometry(stacked ? H : H / R);
        const ratio = (R * W * 0.985) / sum / (g.bh / 200);
        const score = Math.abs(Math.log(ratio / 1.1)) + (ratio < 0.62 ? 5 : 0);
        if (!best || score < best.score) best = { R, ...g, score };
        if (stacked && ratio < 1.9 && ratio > 0.9) { best = { R, ...g, score }; break; }
      }
      b.fit = { ...best, W };
      if (!stacked && (!shared || b.base.length > shared.n)) shared = { R: best.R, n: b.base.length };
    }
    for (const b of info) {
      if (!stacked && shared && b.fit.R !== shared.R) b.fit = { R: shared.R, ...geometry(b.shelves.clientHeight / shared.R), W: b.fit.W };
      const { R, rowh, plank, bh, W } = b.fit;
      const fs = Math.max(9, Math.min(16, bh * 0.058));
      const st = b.shelves.style;
      st.setProperty("--rowh", rowh + "px");
      st.setProperty("--plank", plank + "px");
      st.setProperty("--bh", bh + "px");
      st.setProperty("--depth", bh * 0.66 + "px");
      st.setProperty("--fs", fs + "px");
      const total = b.base.reduce((a, w) => a + w, 0);
      const rows = Array.from({ length: R }, () => []);
      let acc = 0;
      b.slots.forEach((slot, i) => {
        rows[Math.min(R - 1, Math.floor(((acc + b.base[i] / 2) / total) * R))].push(i);
        acc += b.base[i];
      });
      const frag = document.createDocumentFragment();
      for (const idx of rows) {
        if (!idx.length) continue;
        const row = document.createElement("div");
        row.className = "row";
        const rowSum = idx.reduce((a, i) => a + b.base[i], 0);
        const k = Math.min(W / rowSum, (bh / 200) * 2.1);
        for (const i of idx) {
          const book = b.slots[i].querySelector(".book");
          const bw = Math.max(14, b.base[i] * k);
          book.style.setProperty("--bw", bw.toFixed(2) + "px");
          row.appendChild(b.slots[i]);
        }
        frag.appendChild(row);
      }
      b.shelves.replaceChildren(frag);
      b.shelves.classList.add("laid");
    }
    sizeMotes();
    bookcase.classList.add("ready");
  }

  // -- springs --

  const spring = (k, c) => ({ x: 0, v: 0, t: 0, k, c });
  function step(s, dt) {
    const n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      s.v += (s.k * (s.t - s.x) - s.c * s.v) * h;
      s.x += s.v * h;
    }
    if (Math.abs(s.t - s.x) < 4e-4 && Math.abs(s.v) < 4e-3) { s.x = s.t; s.v = 0; }
  }
  const atRest = (s) => s.x === s.t && s.v === 0;
  // Critically damped (c = 2√k): no overshoot. A volume comes out briskly and goes back a
  // little quicker still, so sweeping along a shelf leaves no trailing wave.
  const OUT = { k: 220, c: 2 * Math.sqrt(220) };
  const BACK = { k: 420, c: 2 * Math.sqrt(420) };

  const states = new Map();   // volume -> its springs, while it is moving
  let current = null;

  function stateOf(book) {
    let s = states.get(book);
    if (!s) {
      s = {
        p: spring(OUT.k, OUT.c), // 0 on the shelf, 1 drawn forward
        h: book.offsetHeight,
        drop: book.parentElement.querySelector(".drop"),
        sheen: null,
      };
      states.set(book, s);
    }
    return s;
  }
  // A volume on the shelf is just its spine; while it is out, a soft glint passes over it.
  function dress(book, s) {
    if (s.sheen) return;
    const sheen = document.createElement("span");
    sheen.className = "sheen";
    sheen.appendChild(document.createElement("i"));
    book.appendChild(sheen);
    s.sheen = sheen;
  }
  function undress(book, s) {
    if (s.sheen) s.sheen.remove();
    s.sheen = null;
    book.style.transform = "";
    if (s.drop) s.drop.style.opacity = "";
    book.parentElement.classList.remove("active");
  }

  function activate(book) {
    if (current === book) return;
    release();
    current = book;
    const s = stateOf(book);
    s.p.t = 1;
    Object.assign(s.p, OUT);
    dress(book, s);
    book.parentElement.classList.add("active");
    showTip(book);
    kick();
  }
  function release() {
    if (!current) return;
    const s = stateOf(current);
    s.p.t = 0;
    Object.assign(s.p, BACK);
    current = null;
    hideTip();
    kick();
  }
  function render(book, s) {
    const p = s.p.x;
    const lift = Math.min(18, s.h * 0.03) * p;   // a little up…
    const near = 1 + 0.03 * p;                    // …and toward you
    book.style.transform = `translate3d(0,${(-lift).toFixed(2)}px,0) scale(${near.toFixed(4)})`;
    if (s.drop) s.drop.style.opacity = (p * 0.7).toFixed(3);
    if (s.sheen) {
      s.sheen.style.opacity = (p * 0.85).toFixed(3);
      s.sheen.firstChild.style.transform = `translate3d(${((1 - p) * 34 - 6).toFixed(2)}%,0,0)`;
    }
  }

  // -- light: dust in the beams of the picture lights, warmth near the cursor --

  const canvas = bookcase && bookcase.querySelector(".motes");
  const ctx = canvas && canvas.getContext("2d");
  const glowEl = bookcase && bookcase.querySelector(".glow");
  let W = 0, H = 0, dpr = 1, motes = [], cones = [], sprite = null;
  const drawn = [];
  const glow = { x: 0, y: 0, tx: 0, ty: 0, on: false };
  let visible = true;

  function sizeMotes() {
    if (!ctx) return;
    const r = bookcase.getBoundingClientRect();
    dpr = 1;   // the dust is soft sprites; full-resolution would only cost fill rate
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    cones = [...bookcase.querySelectorAll(".bay")].map((bay) => {
      const b = bay.getBoundingClientRect();
      const f = bay.querySelector(".fixture").getBoundingClientRect();
      return { cx: f.left + f.width / 2 - r.left, top: f.bottom - r.top, half: b.width * 0.5, h: b.bottom - f.bottom };
    });
    const n = Math.min(150, Math.round((W * H) / 12000));
    while (motes.length < n) {
      motes.push({ x: Math.random() * W, y: Math.random() * H, r: 0.5 + Math.random() ** 2 * 1.9, vx: (Math.random() - 0.5) * 7, vy: (Math.random() - 0.5) * 5, ph: Math.random() * 6.283, tw: 0.4 + Math.random() * 1.2 });
    }
    motes.length = n;
    if (!sprite) {
      sprite = document.createElement("canvas");
      sprite.width = sprite.height = 32;
      const g = sprite.getContext("2d");
      const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, "rgba(255,244,220,1)");
      grad.addColorStop(0.35, "rgba(255,220,160,.45)");
      grad.addColorStop(1, "rgba(255,200,120,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 32, 32);
    }
  }
  function lightAt(x, y) {
    let best = 0;
    for (const c of cones) {
      const t = (y - c.top) / c.h;
      if (t < 0 || t > 1) continue;
      const dx = (x - c.cx) / (c.half * (0.3 + 0.7 * t));
      if (Math.abs(dx) >= 1) continue;
      best = Math.max(best, (1 - dx * dx) * Math.pow(1 - t, 1.3));
    }
    return best;
  }
  function drawMotes(dt, t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Clear only where dust was drawn last frame, not the whole canvas.
    for (const r of drawn) ctx.clearRect(r[0], r[1], r[2], r[2]);
    drawn.length = 0;
    ctx.globalCompositeOperation = "lighter";
    for (const m of motes) {
      m.x += (m.vx + Math.sin(t * 0.37 + m.ph) * 5) * dt;
      m.y += (m.vy + Math.cos(t * 0.29 + m.ph * 1.3) * 4) * dt;
      if (m.x < -10) m.x += W + 20; else if (m.x > W + 10) m.x -= W + 20;
      if (m.y < -10) m.y += H + 20; else if (m.y > H + 10) m.y -= H + 20;
      const I = lightAt(m.x, m.y);
      if (I < 0.02) continue;
      const tw = Math.sin(t * m.tw + m.ph);
      ctx.globalAlpha = Math.min(1, I * (0.35 + 0.65 * tw * tw));
      const size = m.r * 5;
      ctx.drawImage(sprite, m.x - size / 2, m.y - size / 2, size, size);
      drawn.push([Math.floor(m.x - size / 2) - 1, Math.floor(m.y - size / 2) - 1, Math.ceil(size) + 2]);
    }
    ctx.globalAlpha = 1;
  }

  // -- the frame loop: runs while anything moves, or while the dust is in view --

  let raf = 0, last = 0, dustAt = 0;
  const ambient = () => visible && !document.hidden && !still.matches && !!ctx && !bookcase.classList.contains("lite");

  // If this browser cannot keep up (many slow frames while something moves), drop the
  // ambient effects for the rest of the visit; the volumes themselves keep their motion.
  const LITE_KEY = "bible-study:lite";
  let slow = 0, frames = 0;
  try { if (sessionStorage.getItem(LITE_KEY)) bookcase?.classList.add("lite"); } catch {}
  function watch(dt) {
    if (bookcase.classList.contains("lite") || document.hidden) return;
    frames++;
    if (dt > 0.034) slow++;
    if (frames >= 90) {
      if (slow / frames > 0.25) {
        bookcase.classList.add("lite");
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        try { sessionStorage.setItem(LITE_KEY, "1"); } catch {}
      }
      frames = slow = 0;
    }
  }
  function kick() {
    if (raf || !bookcase) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    const raw = (now - last) / 1000;
    const dt = Math.min(0.05, raw);
    last = now;
    let busy = false;
    if (states.size) watch(raw);

    for (const [book, s] of states) {
      step(s.p, dt);
      if (book !== current && s.p.t === 0 && atRest(s.p)) { undress(book, s); states.delete(book); }
      else { busy = true; render(book, s); }
    }

    if (glowEl && glow.on) {
      const a = 1 - Math.exp(-dt * 9);
      glow.x += (glow.tx - glow.x) * a;
      glow.y += (glow.ty - glow.y) * a;
      glowEl.style.transform = `translate3d(${glow.x.toFixed(1)}px,${glow.y.toFixed(1)}px,0)`;
      if (Math.abs(glow.tx - glow.x) + Math.abs(glow.ty - glow.y) > 0.3) busy = true;
    }
    // The dust drifts slowly, so 30 frames a second is plenty for it.
    if (ambient()) { if (now - dustAt > 31) { drawMotes(Math.min(0.1, (now - dustAt) / 1000), now / 1000); dustAt = now; } busy = true; }
    if (busy) raf = requestAnimationFrame(frame);
  }

  // -- the library card for the volume in your hand --

  function showTip(book) {
    if (!tip) return;
    const bound = book.classList.contains("bound");
    tip.innerHTML = `<span class="tip-vol"></span><strong></strong><span class="meta-line"></span><span class="status${bound ? " open" : ""}"></span>`;
    const ko = document.documentElement.dataset.ui === "ko";
    tip.querySelector(".tip-vol").textContent = ko ? `제${book.dataset.vol}권` : "Volume " + roman(Number(book.dataset.vol));
    tip.querySelector("strong").textContent = ko ? book.dataset.nameKo : book.dataset.name;
    tip.querySelector(".meta-line").textContent = ko ? book.dataset.metaKo : book.dataset.meta;
    tip.querySelector(".status").textContent = bound
      ? (ko ? book.dataset.studiesKo + " · 책 펴기 →" : book.dataset.studies + " · open the volume →")
      : t("No studies yet", "아직 공부가 없습니다");
    tip.hidden = false;
    const r = book.parentElement.getBoundingClientRect();
    const h = book.offsetHeight;
    const half = tip.offsetWidth / 2 + 8;
    const x = Math.min(window.innerWidth - half, Math.max(half, r.left + r.width / 2));
    let top = r.bottom - h * 1.07 - tip.offsetHeight - 14;
    if (top < 60) top = r.bottom + 26;
    tip.style.left = x + window.scrollX + "px";
    tip.style.top = top + window.scrollY + "px";
    tip.classList.remove("show");
    void tip.offsetWidth;
    tip.classList.add("show");
  }
  function hideTip() { if (tip) tip.classList.remove("show"); }

  if (bookcase) {
    for (const book of bookcase.querySelectorAll(".book")) book.querySelector(".vol").textContent = roman(Number(book.dataset.vol));
    const go = () => requestAnimationFrame(() => { layoutLibrary(); kick(); });
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(go);
    go();
    let t;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(layoutLibrary, 80); });

    // The case's position, measured once per entry/scroll/resize rather than on every move.
    let rect = null;
    const forget = () => { rect = null; };
    window.addEventListener("scroll", forget, { passive: true });
    window.addEventListener("resize", forget);
    bookcase.addEventListener("pointerenter", forget);
    bookcase.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      const r = rect || (rect = bookcase.getBoundingClientRect());
      glow.tx = e.clientX - r.left;
      glow.ty = e.clientY - r.top;
      if (!glow.on) { glow.on = true; glow.x = glow.tx; glow.y = glow.ty; bookcase.classList.add("lit"); }
      const slot = e.target.closest(".slot");
      if (slot) activate(slot.querySelector(".book"));
      else if (!e.target.closest(".row")) release();   // the gaps between volumes keep the one you hold
      kick();
    });
    bookcase.addEventListener("pointerleave", () => { release(); glow.on = false; bookcase.classList.remove("lit"); });
    for (const book of bookcase.querySelectorAll(".book")) {
      book.addEventListener("focus", () => activate(book));
      book.addEventListener("blur", () => { if (current === book) release(); });
      // Touch: a tap on a volume without studies takes it out to show its name.
      if (!book.classList.contains("bound")) book.addEventListener("click", () => activate(book));
    }
    document.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" && !e.target.closest(".book")) release(); });
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) kick(); }).observe(bookcase);
    document.addEventListener("visibilitychange", kick);
  }

  // ---- Search --------------------------------------------------------------

  const input = document.getElementById("search");
  const results = document.getElementById("search-results");
  if (!input) return;

  let index = null;
  async function loadIndex() {
    if (index) return index;
    const res = await fetch(document.querySelector(".brand").href + "search_index.en.json");
    // Only study pages: they live three folders deep (book/series/study).
    index = (await res.json())
      .map((d) => ({ ...d, path: new URL(d.url).pathname }))
      .filter((d) => d.path.split("/").filter(Boolean).length === 3);
    for (const d of index) d.hay = (d.title + " " + d.body).toLowerCase();
    return index;
  }

  const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function snippet(body, word) {
    const i = body.toLowerCase().indexOf(word);
    if (i < 0) return escape(body.slice(0, 140)) + "…";
    const start = Math.max(0, i - 60);
    const text = body.slice(start, i + 100);
    const at = i - start;
    return (start ? "…" : "") + escape(text.slice(0, at)) + "<mark>" + escape(text.slice(at, at + word.length)) + "</mark>" + escape(text.slice(at + word.length)) + "…";
  }

  // Your own notes are searched too.
  function noteHits(words) {
    const hits = [];
    for (const [key, qs] of Object.entries(data.allNotes())) {
      for (const [q, leaf] of Object.entries(qs)) {
        const text = leaf.v || "";
        const hay = text.toLowerCase();
        if (text.trim() && words.every((w) => hay.includes(w))) hits.push({ key, q, text });
      }
    }
    return hits;
  }

  async function search() {
    const words = input.value.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    if (!words.length) { results.innerHTML = ""; return; }
    const docs = await loadIndex();
    const hits = docs
      .filter((d) => words.every((w) => d.hay.includes(w)))
      .map((d) => ({ d, score: words.reduce((s, w) => s + (d.title.toLowerCase().includes(w) ? 10 : 0) + d.hay.split(w).length - 1, 0) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
    const byKey = new Map(docs.map((d) => [d.path.replace(/^\/|\/$/g, ""), d]));
    const mine = noteHits(words).slice(0, 8);
    let html = hits.map(({ d }) => '<li><a href="' + escape(d.path) + '"><span class="r-title">' + escape(d.title) + '</span><span class="r-snip">' + snippet(d.body, words[0]) + "</span></a></li>").join("");
    html += mine.map((h) => {
      const d = byKey.get(h.key);
      return '<li class="mine"><a href="' + escape(d ? d.path : "/" + h.key + "/") + '"><span class="r-title"><span class="r-tag">' + t("Your notes", "내 노트") + '</span>' + escape((d ? d.title : h.key) + " · " + h.q) + '</span><span class="r-snip">' + snippet(h.text, words[0]) + "</span></a></li>";
    }).join("");
    results.innerHTML = html || '<li class="none">' + t("Nothing found.", "찾은 것이 없습니다.") + '</li>';
  }

  let timer;
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(search, 150); });
})();
