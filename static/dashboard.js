// The reader's dashboard: where they left off, what they have finished, the books they are
// in, and their latest notes. Everything comes from the reader's own data (this browser,
// synced with their Google Drive when signed in) and the list of studies (/toc/).
(() => {
  const root = document.getElementById("dashboard");
  if (!root) return;
  const { data, sync, on } = window.BibleStudy;
  const P = window.BiblePrefs;
  const t = P.t;
  const ko = () => document.documentElement.dataset.ui === "ko";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // ---- The list of studies, from the shared /toc/ file (kept in this browser) ----

  const TOC_KEY = "bible-study:toc";
  let studies = new Map();   // key -> { key, url, n, title, titleKo, psg, psgKo, book, order }
  let books = new Map();     // slug -> { slug, name, nameKo, url, keys: [] }

  function readToc(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const base = root.dataset.root.replace(/\/?$/, "/");
    studies = new Map();
    books = new Map();
    let order = 0;
    for (const det of doc.querySelectorAll("details[data-book]")) {
      const slug = det.dataset.book;
      const bk = det.querySelector(".bk");
      const book = { slug, name: bk.querySelector(".ui-en").textContent, nameKo: bk.querySelector(".ui-ko").textContent, url: base + slug + "/", keys: [] };
      books.set(slug, book);
      for (const li of det.querySelectorAll("li[data-key]")) {
        const a = li.querySelector("a");
        const ttl = li.querySelector(".ttl");
        const en = ttl.querySelector(".ui-en"), kk = ttl.querySelector(".ui-ko");
        studies.set(li.dataset.key, {
          key: li.dataset.key,
          url: a.getAttribute("href"),
          n: li.querySelector(".n").textContent.trim(),
          title: (en || ttl).textContent.trim(),
          titleKo: (kk || en || ttl).textContent.trim(),
          psg: li.querySelector(".psg .ui-en").textContent.trim(),
          psgKo: li.querySelector(".psg .ui-ko").textContent.trim(),
          book: slug,
          order: order++,
        });
        book.keys.push(li.dataset.key);
      }
    }
  }

  async function loadToc() {
    let kept = null;
    try { kept = localStorage.getItem(TOC_KEY); } catch {}
    if (kept) { readToc(kept); render(); }
    try {
      const r = await fetch(root.dataset.toc);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const html = (await r.text()).trim();
      if (html === kept) return;
      try { localStorage.setItem(TOC_KEY, html); } catch {}
      readToc(html);
      render();
    } catch (err) {
      console.warn("[bible-study] dashboard list:", err);
    }
  }

  // ---- Small helpers ----

  const DAY = 86400000;
  const dayOf = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
  function ago(ms) {
    const s = Math.max(0, (Date.now() - ms) / 1000);
    if (s < 60) return t("just now", "방금");
    if (s < 3600) { const m = Math.round(s / 60); return t(`${m} min ago`, `${m}분 전`); }
    if (s < 86400) { const h = Math.round(s / 3600); return t(`${h} hour${h > 1 ? "s" : ""} ago`, `${h}시간 전`); }
    const d = Math.round((dayOf(Date.now()) - dayOf(ms)) / DAY);
    if (d <= 1) return t("yesterday", "어제");
    if (d < 7) return t(`${d} days ago`, `${d}일 전`);
    return new Date(ms).toLocaleDateString(ko() ? "ko-KR" : "en-US", { month: "short", day: "numeric" });
  }
  const studyTitle = (s) => (ko() ? s.titleKo : s.title);
  const bookName = (b) => (ko() ? b.nameKo : b.name);
  const filled = (l) => l && typeof l.v === "string" && l.v.trim();

  // ---- What the reader has done ----

  function activity() {
    const notes = data.allNotes();
    const done = data.allDone ? data.allDone() : {};
    const pages = new Map();   // key -> { answers, last, done }
    const days = new Set();
    const recent = [];
    const pageOf = (page) => { let p = pages.get(page); if (!p) pages.set(page, (p = { answers: 0, notes: 0, last: 0, done: false })); return p; };
    for (const [page, qs] of Object.entries(notes)) {
      for (const [q, l] of Object.entries(qs || {})) {
        if (!filled(l)) continue;
        const p = pageOf(page);
        // Only "Question N" notes are answers; the study's own notes count as activity.
        if (/^Question \d+$/.test(q)) p.answers++; else p.notes++;
        p.last = Math.max(p.last, l.t || 0);
        if (l.t) { days.add(dayOf(l.t)); recent.push({ page, q, v: l.v, t: l.t }); }
      }
    }
    // Highlights (and the notes on them) are reading too.
    for (const [page, ms] of Object.entries(data.allMarks ? data.allMarks() : {})) {
      for (const l of Object.values(ms || {})) {
        if (!l?.v || !l.t) continue;
        const p = pageOf(page);
        p.notes++;
        p.last = Math.max(p.last, l.t);
        days.add(dayOf(l.t));
        if (l.v.n && l.v.n.trim()) recent.push({ page, q: "Highlight", v: l.v.n, quote: l.v.q, t: l.t });
      }
    }
    for (const [page, l] of Object.entries(done || {})) {
      if (!l?.v) continue;
      const p = pageOf(page);
      p.done = true;
      p.last = Math.max(p.last, l.t || 0);
      if (l.t) days.add(dayOf(l.t));
    }
    recent.sort((a, b) => b.t - a.t);
    return { pages, days, recent };
  }

  // ---- Drawing ----

  function renderHead() {
    const now = new Date();
    $("dash-date").textContent = now.toLocaleDateString(ko() ? "ko-KR" : "en-US", { weekday: "long", month: "long", day: "numeric" });
    const h = now.getHours();
    const acc = sync.account;
    const first = acc?.name ? acc.name.split(/\s+/)[0] : "";
    const en = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    const kk = h < 12 ? "좋은 아침입니다" : h < 18 ? "평안한 오후입니다" : "평안한 저녁입니다";
    $("dash-hello").textContent = first ? t(`${en}, ${first}`, `${first}님, ${kk}`) : t(en, kk);

    const line = $("dash-sync");
    if (acc) {
      line.innerHTML = esc(t("Your notes are saved in your Google Drive", "노트는 내 Google 드라이브에 저장됩니다")) +
        (acc.syncedAt ? ` · ${esc(t("synced", "동기화"))} ${esc(ago(acc.syncedAt))}` : "");
    } else {
      line.innerHTML = esc(t("Your notes are kept in this browser.", "노트는 이 브라우저에 보관됩니다.")) +
        (sync.configured ? ` <button type="button" class="link-btn" id="dash-signin">${esc(t("Sign in with Google", "Google로 로그인"))}</button> ${esc(t("to keep them on every device.", "하면 모든 기기에서 이어서 볼 수 있습니다."))}` : "");
      $("dash-signin")?.addEventListener("click", () => sync.signIn());
    }
  }

  function renderContinue(act) {
    const last = data.last();
    const card = $("dash-continue");
    const start = $("dash-start");
    if (!last || !last.url) { card.hidden = true; start.hidden = false; return; }
    start.hidden = true;
    card.hidden = false;
    card.href = last.url;
    const s = studies.get(last.key);
    card.querySelector(".dc-title").textContent = s ? studyTitle(s) : t(last.title, last.titleKo || last.title);
    card.querySelector(".dc-meta").textContent = t(last.meta, last.metaKo || last.meta);
    const p = act.pages.get(last.key);
    const answered = p ? p.answers : 0;
    const total = last.questions || 0;
    const prog = card.querySelector(".dc-progress");
    if (p?.done) {
      prog.querySelector(".bar > span").style.width = "100%";
      prog.querySelector(".dc-count").textContent = t("Complete", "완료");
    } else {
      prog.querySelector(".bar > span").style.width = total ? Math.min(100, (answered / total) * 100) + "%" : "0%";
      prog.querySelector(".dc-count").textContent = total
        ? t(`${Math.min(answered, total)} of ${total} questions answered`, `질문 ${total}개 중 ${Math.min(answered, total)}개 답함`)
        : answered ? t(`${answered} answered`, `${answered}개 답함`) : t("Not started", "시작 전");
    }
  }

  function renderStats(act) {
    let done = 0, open = 0, answers = 0;
    for (const p of act.pages.values()) {
      if (p.done) done++; else if (p.answers || p.notes) open++;
      answers += p.answers;
    }
    // The week runs Monday to Sunday.
    const today = dayOf(Date.now());
    const monday = today - ((new Date(today).getDay() + 6) % 7) * DAY;
    const week = $("dash-week");
    const names = ko() ? ["월", "화", "수", "목", "금", "토", "일"] : ["M", "T", "W", "T", "F", "S", "S"];
    let n = 0;
    week.innerHTML = names.map((d, i) => {
      const day = monday + i * DAY;
      const on = act.days.has(day);
      if (on) n++;
      return `<li class="${on ? "on" : ""}${day === today ? " today" : ""}${day > today ? " later" : ""}"><span></span>${d}</li>`;
    }).join("");
    const set = (k, v) => { root.querySelector(`[data-stat="${k}"]`).textContent = v.toLocaleString(); };
    set("done", done);
    set("open", open);
    set("answers", answers);
    root.querySelector('[data-stat="week"]').textContent = t(`${n} day${n === 1 ? "" : "s"}`, `${n}일`);
  }

  function renderBooks(act) {
    const list = $("dash-books");
    const rows = [];
    for (const b of books.values()) {
      let done = 0, open = 0, last = 0;
      for (const k of b.keys) {
        const p = act.pages.get(k);
        if (!p) continue;
        if (p.done) done++; else if (p.answers || p.notes) open++;
        last = Math.max(last, p.last);
      }
      if (done || open) rows.push({ b, done, open, last });
    }
    rows.sort((a, b) => b.last - a.last);
    $("dash-books-empty").hidden = rows.length > 0;
    list.innerHTML = rows.slice(0, 8).map(({ b, done, open, last }) => {
      const total = b.keys.length;
      const pct = total ? (done / total) * 100 : 0;
      const label = t(`${done} of ${total} complete`, `${total}과 중 ${done}과 완료`) + (open ? t(` · ${open} in progress`, ` · ${open}과 진행 중`) : "");
      return `<li><a href="${esc(b.url)}">
        <span class="db-name">${esc(bookName(b))}</span>
        <span class="db-when">${esc(last ? ago(last) : "")}</span>
        <span class="bar" role="img" aria-label="${esc(label)}"><span style="width:${pct.toFixed(1)}%"></span></span>
        <span class="db-count">${esc(label)}</span>
      </a></li>`;
    }).join("");
  }

  function renderNotes(act) {
    const list = $("dash-notes");
    const items = act.recent.filter((r) => studies.has(r.page) || !studies.size).slice(0, 5);
    $("dash-notes-empty").hidden = items.length > 0;
    list.innerHTML = items.map((r) => {
      const s = studies.get(r.page);
      const qn = (r.q.match(/^Question (\d+)$/) || [])[1];
      const where = s ? `${studyTitle(s)}` : r.page;
      const KIND = {
        Opening: [t("Before you begin", "시작하며"), "#note-opening"],
        Personal: [t("My notes", "내 노트"), "#note-personal"],
        Highlight: [t("Highlight", "밑줄"), ""],
      };
      const [label, anchor] = qn ? [t(`Question ${qn}`, `질문 ${qn}`), `#question-${qn}`] : KIND[r.q] || [r.q, ""];
      const href = s ? s.url + anchor : "#";
      const text = (r.quote ? `“${r.quote.trim().slice(0, 60)}${r.quote.length > 60 ? "…" : ""}” — ` : "") + r.v.trim().replace(/\s+/g, " ");
      return `<li><a href="${esc(href)}">
        <span class="dn-where"><span class="dn-study">${esc(where)}</span> · ${esc(label)}</span>
        <span class="dn-text">${esc(text.length > 170 ? text.slice(0, 168) + "…" : text)}</span>
        <span class="dn-when">${esc(ago(r.t))}</span>
      </a></li>`;
    }).join("");
  }

  function render() {
    const act = activity();
    renderHead();
    renderContinue(act);
    renderStats(act);
    renderBooks(act);
    renderNotes(act);
  }

  render();
  loadToc();
  on("change", render);
  on("status", () => {
    renderHead();
    // Signing in or out on the home page swaps the dashboard and the library; the bookcase
    // measures itself again once it is shown.
    window.dispatchEvent(new Event("resize"));
  });
  document.addEventListener("uichange", render);
  // Relative times ("5 min ago") stay current while the page is open.
  setInterval(() => { if (!document.hidden) render(); }, 60000);
})();
