// Highlights in a study's message and study read: select text, pick a colour, add a note if
// you like. They are kept with the reader's notes (this browser, and their Google Drive when
// signed in), so they come back on every device.
//
// A highlight is remembered by its words, not by its place in the page: the text itself, a
// little of what comes before and after it, and where it was. If the message is edited later,
// the highlight finds its words again; if the words are gone, it is kept but not shown.
(() => {
  const { data, on } = window.BibleStudy;
  const t = window.BiblePrefs.t;
  const pane = document.querySelector(".study-pane");
  if (!pane) return;
  const page = pane.dataset.key;
  const COLORS = [
    ["yellow", "Yellow", "노랑"],
    ["green", "Green", "초록"],
    ["blue", "Blue", "파랑"],
    ["pink", "Pink", "분홍"],
  ];
  const CTX = 40;   // characters of context kept on each side

  // ---- Where highlights can go -------------------------------------------------
  // Each reading tab is one place, or two (English and Korean) when it has both.
  const places = new Map();   // id -> element
  for (const [tab, name] of [["tab-message", "message"], ["tab-read", "read"]]) {
    const art = document.getElementById(tab);
    if (!art) continue;
    const en = art.querySelector(":scope > .lang-en"), ko = art.querySelector(":scope > .lang-ko");
    if (en && ko) { places.set(name + "-en", en); places.set(name + "-ko", ko); }
    else places.set(name, art);
  }
  if (!places.size) return;
  const placeOf = (node) => {
    for (const [id, el] of places) if (el.contains(node)) return id;
    return null;
  };

  // ---- Text positions ------------------------------------------------------------

  const textNodes = (root) => {
    const out = [];
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) out.push(w.currentNode);
    return out;
  };
  // The offset of a range boundary in the place's text.
  function offset(root, node, off) {
    const r = document.createRange();
    r.setStart(root, 0);
    r.setEnd(node, off);
    return r.toString().length;
  }

  // Find the words again: every place they occur, scored by the context around them and by
  // how near they are to where they were.
  function locate(root, m) {
    const text = root.textContent;
    let best = null;
    for (let i = text.indexOf(m.q); i >= 0; i = text.indexOf(m.q, i + 1)) {
      let score = 0;
      const pre = text.slice(Math.max(0, i - CTX), i), suf = text.slice(i + m.q.length, i + m.q.length + CTX);
      for (let k = 1; k <= Math.min(pre.length, m.pre.length) && pre[pre.length - k] === m.pre[m.pre.length - k]; k++) score++;
      for (let k = 0; k < Math.min(suf.length, m.suf.length) && suf[k] === m.suf[k]; k++) score++;
      score -= Math.abs(i - (m.s || 0)) / 2000;
      if (!best || score > best.score) best = { i, score };
    }
    return best && best.i;
  }

  // Wrap characters [s, e) of the place in <mark>s (one per text node it crosses).
  function wrap(root, s, e, m) {
    let pos = 0;
    for (const node of textNodes(root)) {
      const len = node.data.length;
      const a = Math.max(s, pos), b = Math.min(e, pos + len);
      pos += len;
      if (a >= b) { if (pos >= e) break; continue; }
      let piece = node;
      if (a - (pos - len) > 0) piece = piece.splitText(a - (pos - len));
      if (b - a < piece.data.length) piece.splitText(b - a);
      if (!piece.data.trim()) continue;   // the gap between two paragraphs
      const mk = document.createElement("mark");
      mk.className = "hl hl-" + (m.col || "yellow") + (m.n ? " has-note" : "");
      mk.dataset.id = m.id;
      if (m.n) mk.title = m.n;
      piece.replaceWith(mk);
      mk.appendChild(piece);
      if (pos >= e) break;
    }
  }

  function clearAll() {
    for (const root of places.values()) {
      const marks = root.querySelectorAll("mark.hl");
      if (!marks.length) continue;
      for (const mk of marks) mk.replaceWith(...mk.childNodes);
      root.normalize();
    }
  }

  let shown = [];   // the highlights found on the page, in reading order
  function render() {
    clearAll();
    shown = [];
    for (const m of data.marks(page)) {
      const root = places.get(m.c);
      if (!root || !m.q) continue;
      const i = locate(root, m);
      if (i == null) continue;
      wrap(root, i, i + m.q.length, m);
      shown.push({ ...m, at: i });
    }
    const order = [...places.keys()];
    shown.sort((a, b) => order.indexOf(a.c) - order.indexOf(b.c) || a.at - b.at);
  }

  // ---- The little toolbar ------------------------------------------------------

  const bar = document.createElement("div");
  bar.className = "hl-bar";
  bar.hidden = true;
  bar.setAttribute("role", "toolbar");
  bar.innerHTML =
    `<div class="hl-row">${COLORS.map(([c, en, ko]) => `<button type="button" class="hl-swatch hl-${c}" data-col="${c}" aria-label="${en}" data-ko-aria-label="${ko}" title="${en}" data-ko-title="${ko}"></button>`).join("")}` +
    `<span class="hl-sep"></span>` +
    `<button type="button" class="hl-act" data-act="note"><span class="ui-en">Note</span><span class="ui-ko">메모</span></button>` +
    `<button type="button" class="hl-act" data-act="remove"><span class="ui-en">Remove</span><span class="ui-ko">지우기</span></button></div>` +
    `<div class="hl-note" hidden><textarea rows="3" placeholder="A note on these words…" data-ko-placeholder="이 구절에 대한 메모…" aria-label="Note on the highlight" data-ko-aria-label="밑줄 친 곳에 대한 메모"></textarea></div>`;
  document.body.appendChild(bar);
  window.BiblePrefs.localize?.(bar);
  const noteBox = bar.querySelector(".hl-note");
  const noteArea = noteBox.querySelector("textarea");

  let pending = null;   // a new selection: { c, q, pre, suf, s }
  let editing = null;   // the id of the highlight being changed
  let anchor = null;    // the box of the words the bar belongs to

  function place(rect = anchor) {
    anchor = rect;
    bar.hidden = false;
    const w = bar.offsetWidth, h = bar.offsetHeight;
    let top = rect.top - h - 10;
    if (top < 64) top = rect.bottom + 10;
    const x = Math.min(window.innerWidth - w - 8, Math.max(8, rect.left + rect.width / 2 - w / 2));
    bar.style.left = x + "px";
    bar.style.top = Math.min(window.innerHeight - h - 8, top) + "px";
  }
  function close() {
    if (editing) saveNote();
    bar.hidden = true;
    noteBox.hidden = true;
    pending = editing = null;
    bar.classList.remove("editing");
  }
  function openFor(rect, mode) {
    bar.classList.toggle("editing", mode === "edit");
    noteBox.hidden = true;
    for (const b of bar.querySelectorAll(".hl-swatch")) b.setAttribute("aria-pressed", mode === "edit" && current()?.col === b.dataset.col);
    place(rect);
  }
  const current = () => data.marks(page).find((m) => m.id === editing);

  function fromSelection() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const r = sel.getRangeAt(0);
    const c = placeOf(r.commonAncestorContainer);
    if (!c) return null;
    const root = places.get(c);
    const s = offset(root, r.startContainer, r.startOffset);
    const e = offset(root, r.endContainer, r.endOffset);
    const text = root.textContent;
    // Whole words: a selection that starts or ends inside a word takes all of it; spaces at
    // the ends are left out.
    let a = s, b = e;
    const word = (ch) => !!ch && /[\p{L}\p{N}'’]/u.test(ch);
    while (a > 0 && word(text[a - 1]) && word(text[a])) a--;
    while (b < text.length && word(text[b]) && word(text[b - 1])) b++;
    while (a < b && /\s/.test(text[a])) a++;
    while (b > a && /\s/.test(text[b - 1])) b--;
    if (b - a < 2) return null;
    return { sel: { c, q: text.slice(a, b), pre: text.slice(Math.max(0, a - CTX), a), suf: text.slice(b, b + CTX), s: a }, rect: r.getBoundingClientRect() };
  }

  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function choose(col) {
    if (pending) {
      const id = newId();
      data.setMark(page, id, { ...pending, col });
      window.getSelection()?.removeAllRanges();
      close();
    } else if (editing) {
      const m = current();
      if (m) { const { id, ...v } = m; data.setMark(page, id, { ...v, col }); }
      close();
    }
  }
  function saveNote() {
    const m = current();
    if (!m || noteBox.hidden) return;
    const n = noteArea.value.trim();
    if ((m.n || "") === n) return;
    const { id, ...v } = m;
    data.setMark(page, id, { ...v, n });
  }

  bar.addEventListener("pointerdown", (e) => { if (!e.target.closest("textarea")) e.preventDefault(); });   // keep the selection
  bar.addEventListener("click", (e) => {
    const sw = e.target.closest(".hl-swatch");
    if (sw) return choose(sw.dataset.col);
    const act = e.target.closest(".hl-act")?.dataset.act;
    if (act === "remove" && editing) { const id = editing; editing = null; data.setMark(page, id, null); close(); }
    if (act === "note") {
      if (pending) {   // highlight first, then write the note
        const id = newId();
        data.setMark(page, id, { ...pending, col: "yellow" });
        window.getSelection()?.removeAllRanges();
        pending = null;
        editing = id;
        bar.classList.add("editing");
      }
      noteBox.hidden = false;
      noteArea.value = current()?.n || "";
      place();
      noteArea.focus();
    }
  });
  noteArea.addEventListener("keydown", (e) => {
    if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); close(); }
  });

  // A selection made in a reading tab offers the colours.
  function check() {
    const got = fromSelection();
    if (!got) return;
    editing = null;
    pending = got.sel;
    openFor(got.rect, "new");
  }
  document.addEventListener("pointerup", (e) => {
    if (bar.contains(e.target)) return;
    setTimeout(() => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) return check();
      // A click on a highlight opens it.
      const mk = e.target.closest?.("mark.hl");
      if (mk && !e.target.closest("a")) {
        if (editing) saveNote();
        pending = null;
        editing = mk.dataset.id;
        const rects = [...pane.querySelectorAll(`mark.hl[data-id="${CSS.escape(editing)}"]`)].map((x) => x.getBoundingClientRect());
        const top = Math.min(...rects.map((r) => r.top)), bottom = Math.max(...rects.map((r) => r.bottom));
        const first = rects.find((r) => r.top === top) || mk.getBoundingClientRect();
        openFor({ top, bottom, left: first.left, width: first.width }, "edit");
        if (current()?.n) { noteBox.hidden = false; noteArea.value = current().n; place(); }
        return;
      }
      if (!bar.hidden) close();
    }, 0);
  });
  document.addEventListener("keyup", (e) => { if (e.shiftKey && !bar.contains(e.target)) check(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !bar.hidden) close(); });
  pane.addEventListener("scroll", () => { if (!bar.hidden && document.activeElement !== noteArea) close(); }, { passive: true });
  window.addEventListener("resize", () => { if (!bar.hidden) close(); });
  // Changing tabs hides the bar.
  for (const tab of document.querySelectorAll("[role=tab]")) tab.addEventListener("click", () => { if (!bar.hidden) close(); });

  render();
  on("change", (e) => { if (e.kind === "marks" || e.kind === "all") render(); });

  // For the Markdown copy of the notes: the highlighted words, in reading order, with notes.
  window.BibleMarks = {
    markdown() {
      return shown
        .map((m) => "> " + m.q.replace(/\s*\n\s*/g, " ") + "\n" + (m.n ? "\n" + m.n + "\n" : ""))
        .join("\n");
    },
  };
})();
