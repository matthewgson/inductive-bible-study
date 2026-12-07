// Study page: Bible pane, clickable references, tabs, per-question notes and progress.
(() => {
  const { data, sync, on } = window.BibleStudy;
  const pane = document.querySelector(".study-pane");
  const split = document.getElementById("split");
  const frame = document.getElementById("bible-frame");
  const refInput = document.getElementById("bible-ref");
  const versionSelect = document.getElementById("bible-version");
  const openLink = document.getElementById("bible-open");
  const pageKey = pane.dataset.key;
  const head = document.querySelector(".study-head");
  // The text of an element in one language: the other language's spans left out.
  function textIn(el, lang) {
    if (!el) return "";
    const c = el.cloneNode(true);
    const drop = lang === "ko" ? ".ui-en, .lang-en" : ".ui-ko, .lang-ko";
    c.querySelectorAll(drop).forEach((x) => x.remove());
    return c.textContent.replace(/\s+/g, " ").trim();
  }
  const uiLang = () => document.documentElement.dataset.ui;
  const title = textIn(head.querySelector("h1"), "en");
  const titleKo = textIn(head.querySelector("h1"), "ko");
  const eyebrow = textIn(head.querySelector(".eyebrow"), "en");
  const passageEl = head.querySelector(".meta .ref");

  // Remembered for "Continue where you left off" on the home page.
  data.setLast({ url: location.pathname, key: pageKey, title, titleKo,
    questions: [...document.querySelectorAll("#tab-questions h2")].filter((h) => /^Question\b/.test(h.textContent.trim())).length,
    meta: eyebrow + " · " + textIn(passageEl, "en"), metaKo: textIn(head.querySelector(".eyebrow"), "ko") + " · " + textIn(passageEl, "ko") });

  // ---- Bible pane ----------------------------------------------------------
  //
  // English translations come from Bible Gateway; the Korean Bible Society's own translations
  // (개역개정, 새번역, …) from bskorea.or.kr, which shows one chapter at a time.

  const P = window.BiblePrefs;
  const t = P.t;
  const BOOKS = JSON.parse(document.getElementById("bible-books").textContent);
  const norm = (s) => s.toLowerCase().replace(/[\s.]/g, "");
  const ALIAS = { ge: "Genesis", gn: "Genesis", ex: "Exodus", dt: "Deuteronomy", jdg: "Judges", jg: "Judges", "1sm": "1 Samuel", "2sm": "2 Samuel",
    "1kgs": "1 Kings", "2kgs": "2 Kings", ezk: "Ezekiel", jnh: "Jonah", mt: "Matthew", mk: "Mark", mrk: "Mark", lk: "Luke", jn: "John", jhn: "John",
    php: "Philippians", phm: "Philemon", phlm: "Philemon", jas: "James", jm: "James", "1jn": "1 John", "2jn": "2 John", "3jn": "3 John",
    "1pt": "1 Peter", "2pt": "2 Peter", prv: "Proverbs", ss: "Song of Songs", sos: "Song of Songs", sg: "Song of Songs",
    songofsolomon: "Song of Songs", canticles: "Song of Songs", psalm: "Psalms", 요한일서: "1 John", 요한이서: "2 John", 요한삼서: "3 John", 아가서: "Song of Songs" };
  function findBook(name) {
    const n = norm(name);
    if (!n) return null;
    if (ALIAS[n]) return BOOKS.find((b) => b.n === ALIAS[n]);
    return BOOKS.find((b) => [b.n, b.a, b.k, b.ka].some((x) => norm(x) === n))
      || (n.length >= 2 && BOOKS.find((b) => norm(b.n).startsWith(n)))
      || null;
  }
  // "Genesis 12:1-13:18", "Ac 7:2-3", "창 12:1", "1 John 4" → { book, chap, verse, rest }
  function parseRef(ref) {
    const m = ref.trim().match(/^((?:[1-3]\s?)?[A-Za-z가-힣][A-Za-z가-힣.\s]*?)\s*(\d+)(?::(\d+))?(.*)$/);
    if (!m) return null;
    const book = findBook(m[1]);
    if (!book) return null;
    const tail = ref.trim().slice(m[1].length).trim();
    // One-chapter books are cited by verse alone: "Jude 3" is Jude 1:3.
    if (book.c === 1 && !m[3]) return { book, chap: 1, verse: Number(m[2]), tail };
    return { book, chap: Number(m[2]), verse: m[3] ? Number(m[3]) : 0, tail };
  }
  // The passage as the reader sees it: Korean book names in Korean.
  function display(ref) {
    const r = parseRef(ref);
    if (!r) return ref;
    return (document.documentElement.dataset.ui === "ko" ? r.book.k : r.book.n) + " " + r.tail;
  }

  const site = () => versionSelect.selectedOptions[0]?.dataset.site || "biblegateway";
  function urls(ref, version) {
    const r = parseRef(ref);
    if (site() === "bskorea") {
      if (!r) return null;
      const u = "https://www.bskorea.or.kr/bible/korbibReadpage.php?version=" + version + "&book=" + r.book.kc + "&chap=" + r.chap + "&sec=" + (r.verse || 1);
      return { frame: u + "#bible_content", open: u };
    }
    const q = r ? r.book.n + " " + r.tail : ref;
    const g = "https://www.biblegateway.com/passage/?search=" + encodeURIComponent(q) + "&version=" + version;
    return { frame: g + "&interface=print", open: g };
  }

  // Neither site understands half-verse marks like "7a" or "9상".
  const clean = (ref) => ref.replace(/(\d)(?:[a-c](?:[-,][a-c])?(?![a-z])|[상하])/g, "$1").trim();

  function showPassage(ref) {
    ref = clean(ref || refInput.value);
    if (!ref) return;
    refInput.value = display(ref);
    const u = urls(ref, versionSelect.value);
    if (!u) return;
    // The Korean Bible Society page has a search sidebar on its right; the pane trims it off.
    frame.parentElement.classList.toggle("bsk", site() === "bskorea");
    if (frame.src !== u.frame) frame.src = u.frame;
    openLink.href = u.open;
    openLink.title = site() === "bskorea" ? t("Open on the Korean Bible Society site", "대한성서공회 사이트에서 열기") : t("Open in Bible Gateway", "Bible Gateway에서 열기");
  }

  // The translation: the reader's choice, else 개역개정 in Korean and the first listed in English.
  const hasVersion = (v) => [...versionSelect.options].some((o) => o.value === v);
  const wantedVersion = (s) => {
    const v = s.version || (P.ui(s) === "ko" ? "GAE" : versionSelect.options[0].value);
    return hasVersion(v) ? v : versionSelect.options[0].value;
  };
  function applyLayout() {
    const s = data.settings();
    const v = wantedVersion(s);
    if (v !== versionSelect.value || !frame.getAttribute("src")) { versionSelect.value = v; showPassage(); }
    split.classList.toggle("bible-right", s.bibleSide === "right");
  }
  applyLayout();
  on("change", (e) => { if (e.kind === "settings" || e.kind === "all") { applyLayout(); syncQuick(); } });
  document.addEventListener("uichange", () => showPassage());

  versionSelect.addEventListener("change", () => {
    data.setSetting("version", versionSelect.value);
    showPassage();
  });
  document.getElementById("bible-form").addEventListener("submit", (e) => {
    e.preventDefault();
    showPassage();
  });
  document.getElementById("bible-swap").addEventListener("click", () => {
    data.setSetting("bibleSide", split.classList.contains("bible-right") ? "left" : "right");
  });

  // ---- Hymn: video and words in the Bible pane -----------------------------

  const bibleAside = frame.closest(".bible");
  const hymnFrame = document.getElementById("hymn-frame");
  let hymnShown = null;
  // In Korean the hymn is the 새찬송가 one: its number and title, and a 새찬송가 video.
  function showHymn(slug) {
    const tpl = document.getElementById("hymn-" + slug);
    if (!tpl) return false;
    hymnShown = slug;
    const ko = document.documentElement.dataset.ui === "ko" && tpl.dataset.koName;
    const name = document.getElementById("hymn-name");
    name.textContent = ko ? tpl.dataset.koName : tpl.dataset.title;
    name.lang = ko ? "ko" : "en";
    document.getElementById("hymn-open").href = tpl.dataset.url;
    document.getElementById("hymn-words").replaceChildren(tpl.content.cloneNode(true));
    const v = (ko && tpl.dataset.koVideo) || tpl.dataset.video;
    hymnFrame.parentElement.hidden = !v;
    const src = v ? "https://www.youtube-nocookie.com/embed/" + v + "?rel=0" : "about:blank";
    if (hymnFrame.src !== src) hymnFrame.src = src;
    bibleAside.classList.add("show-hymn");
    bibleAside.querySelector(".hymn-scroll").scrollTop = 0;
    return true;
  }
  function hideHymn() {
    hymnShown = null;
    bibleAside.classList.remove("show-hymn");
    hymnFrame.src = "about:blank"; // stops playback
  }
  // A language change while a hymn is open switches it to that language's hymn and video.
  document.addEventListener("uichange", () => { if (hymnShown) showHymn(hymnShown); });
  for (const chip of document.querySelectorAll(".hymn-chip")) {
    chip.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return; // let "open in new tab" work
      if (!showHymn(chip.dataset.hymn)) return;
      e.preventDefault();
      if (window.matchMedia("(max-width: 860px)").matches) split.scrollIntoView({ behavior: "smooth" });
    });
  }
  document.getElementById("hymn-back").addEventListener("click", hideHymn);
  // Opening a Bible reference returns the pane to the Bible.
  document.addEventListener("click", (e) => { if (e.target.closest("a.ref[data-ref]")) hideHymn(); }, true);
  document.getElementById("bible-form").addEventListener("submit", hideHymn);

  // Drag the edge of the Bible pane to resize it.
  const gutter = document.getElementById("gutter");
  gutter.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    gutter.setPointerCapture(e.pointerId);
    split.classList.add("dragging");
    const box = split.getBoundingClientRect();
    const right = split.classList.contains("bible-right");
    let pct = data.settings().bibleWidth;
    const move = (ev) => {
      const x = (ev.clientX - box.left) / box.width;
      pct = Math.round(Math.min(70, Math.max(25, (right ? 1 - x : x) * 100)));
      document.documentElement.style.setProperty("--bible-width", pct + "%");
    };
    const up = () => {
      split.classList.remove("dragging");
      gutter.removeEventListener("pointermove", move);
      gutter.removeEventListener("pointerup", up);
      data.setSetting("bibleWidth", pct);
    };
    gutter.addEventListener("pointermove", move);
    gutter.addEventListener("pointerup", up);
  });
  gutter.addEventListener("dblclick", () => data.setSetting("bibleWidth", window.BiblePrefs.DEFAULTS.bibleWidth));

  // ---- Quick text settings ("Aa") --------------------------------------------

  const quick = document.getElementById("quick");
  const quickBtn = document.getElementById("quick-btn");
  const LIMITS = { bibleSize: [70, 180, 10, "%"], studySize: [14, 28, 1, "px"], noteSize: [13, 24, 1, "px"] };

  function syncQuick() {
    const s = data.settings();
    for (const out of quick.querySelectorAll("output[data-k]")) out.textContent = s[out.dataset.k] + LIMITS[out.dataset.k][3];
    const theme = quick.querySelector("select[data-k=theme]");
    if (theme) theme.value = s.theme;
  }
  const themeSelect = quick.querySelector("select[data-k=theme]");
  for (const [k, th] of Object.entries(window.BiblePrefs.THEMES)) themeSelect.add(new Option(t(th.name, th.nameKo || th.name), k));
  themeSelect.addEventListener("change", () => data.setSetting("theme", themeSelect.value));
  syncQuick();

  quick.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-k]");
    if (!b) return;
    const [min, max, step] = LIMITS[b.dataset.k];
    const v = data.settings()[b.dataset.k] + step * Number(b.dataset.d);
    data.setSetting(b.dataset.k, Math.min(max, Math.max(min, v)));
    syncQuick();
  });
  quickBtn.addEventListener("click", () => {
    quick.hidden = !quick.hidden;
    quickBtn.setAttribute("aria-expanded", !quick.hidden);
  });
  document.addEventListener("click", (e) => {
    if (!quick.hidden && !quick.contains(e.target) && e.target !== quickBtn) { quick.hidden = true; quickBtn.setAttribute("aria-expanded", false); }
  });

  // ---- Clickable references ------------------------------------------------

  // The bold reference at the top of each quoted passage, e.g. "**1 Peter 1:1-2**".
  for (const strong of pane.querySelectorAll("blockquote > p:first-child > strong:only-child")) {
    if (!/\d:\d/.test(strong.textContent)) continue;
    const a = document.createElement("a");
    a.href = "#";
    a.className = "ref";
    a.dataset.ref = strong.textContent;
    strong.replaceWith(a);
    a.appendChild(strong);
  }

  // References written into the text, all made clickable:
  //   "(Jn 3:6; 2 Cor 5:17)", "(1:24-25)"      chapter and verse; a bare one is in the book studied
  //   "(2)", "(3b; Gal 3:8-9)", "(10-12)"       verses of the chapter being read (questions only)
  //   "verses 1-2", "v. 3", "vv. 5-7"            the same, written out
  //   "chapter 12", "chapters 3-4"               whole chapters
  //   "(수 24:2,3)", "(5절)", "3장 1절"          the Korean forms
  // The chapter being read comes from the nearest bare "chapter:verse" before it in the same
  // question, else the question's first one or its quoted Scripture passage, else the previous
  // question's, else the study's passage. Cross-references to other places don't move it.
  const KO = { 창: "Genesis", 출: "Exodus", 레: "Leviticus", 민: "Numbers", 신: "Deuteronomy", 수: "Joshua", 삿: "Judges", 룻: "Ruth",
    삼상: "1 Samuel", 삼하: "2 Samuel", 왕상: "1 Kings", 왕하: "2 Kings", 대상: "1 Chronicles", 대하: "2 Chronicles", 스: "Ezra", 느: "Nehemiah",
    에: "Esther", 욥: "Job", 시: "Psalms", 잠: "Proverbs", 전: "Ecclesiastes", 아: "Song of Songs", 사: "Isaiah", 렘: "Jeremiah", 애: "Lamentations",
    겔: "Ezekiel", 단: "Daniel", 호: "Hosea", 욜: "Joel", 암: "Amos", 옵: "Obadiah", 욘: "Jonah", 미: "Micah", 나: "Nahum", 합: "Habakkuk",
    습: "Zephaniah", 학: "Haggai", 슥: "Zechariah", 말: "Malachi", 마: "Matthew", 막: "Mark", 눅: "Luke", 요: "John", 행: "Acts", 롬: "Romans",
    고전: "1 Corinthians", 고후: "2 Corinthians", 갈: "Galatians", 엡: "Ephesians", 빌: "Philippians", 골: "Colossians", 살전: "1 Thessalonians",
    살후: "2 Thessalonians", 딤전: "1 Timothy", 딤후: "2 Timothy", 딛: "Titus", 몬: "Philemon", 히: "Hebrews", 약: "James", 벧전: "1 Peter",
    벧후: "2 Peter", 요일: "1 John", 요이: "2 John", 요삼: "3 John", 유: "Jude", 계: "Revelation" };
  const koBooks = Object.keys(KO).sort((x, y) => y.length - x.length).join("|");
  const notBooks = new Set(["See", "In", "At", "Cf", "Compare", "From", "And", "Verse", "Verses", "Chapter", "Chapters", "Read", "Key", "Also", "Then", "Or"]);
  const book = pane.dataset.book;
  const passage = refInput.defaultValue || "";
  const NUM = String.raw`\d{1,3}(?:[a-c](?:[-,][a-c])?|[상하])?`;   // 7, 7a, 1b-c, 9상
  const LIST = String.raw`${NUM}(?:\s?(?:[-–~]|,|and)\s?${NUM})*`;
  const CV = String.raw`\d{1,3}:\d{1,3}[ab]?(?:[-–]\d{1,3}[ab]?(?::\d{1,3}[ab]?)?)?(?:, ?\d{1,3}[ab]?(?:[-–]\d{1,3}[ab]?)?)*(?![\d:])`;
  const FULL = String.raw`(?:\b(?:[1-3] ?)?[A-Z][a-z]+\.? |(?<![가-힣])(?:${koBooks}) ?|\b)${CV}`;
  const fullRx = new RegExp(FULL, "g");
  const RX = new RegExp([
    String.raw`(?<full>${FULL})`,
    String.raw`(?<vv>\b(?:[Vv]erses?|[Vv]v?\.)\s?${LIST})`,
    String.raw`(?<ch>\b[Cc]hapters?\s\d{1,3}(?:\s?[-–]\s?\d{1,3})?\b)`,
    String.raw`(?<kch>\d{1,3}장\s?${LIST}\s?절)`,
    String.raw`(?<ko>${LIST}\s?절)`,
    String.raw`(?<par>(?<=\()${LIST}(?=[);]))`,
  ].join("|"), "g");
  const nums = (t) => t.replace(/\s*(?:and|,)\s*/g, ",").replace(/\s*[-–~]\s*/g, "-").replace(/\s+/g, "");
  const chapterOf = (r) => (r.match(/(\d+):\d/) || [])[1];
  // Split a reference into [book or null, "chapter:verse…"].
  function parts(r) {
    const ko = r.match(new RegExp(`^(${koBooks}) ?`));
    if (ko) return [KO[ko[1]], r.slice(ko[0].length)];
    const w = r.match(/^(?:[1-3] ?)?([A-Z][a-z]+)\.? /);
    if (w && !notBooks.has(w[1])) return [r.slice(0, w[0].length).trim(), r.slice(w[0].length)];
    return [null, w ? r.slice(w[0].length) : r];
  }
  const own = (b) => !b || (book && (b === book || book.startsWith(b.replace(/\.$/, ""))));

  function linkify(el, state, allowPar) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const texts = [];
    while (walker.nextNode()) {
      const n = walker.currentNode.parentElement;
      if (!n.closest("a, blockquote, sup, code")) texts.push(walker.currentNode);
    }
    for (const text of texts) {
      const src = text.data;
      let last = 0, lastBook = null, prevEnd = -1;
      const frag = document.createDocumentFragment();
      for (const m of src.matchAll(RX)) {
        const g = m.groups;
        let ref = null;
        if (g.full) {
          const [b, cv] = parts(g.full);
          if (b) { ref = b + " " + cv; lastBook = b; }   // a cross-reference: the chapter being read stays
          else if (lastBook && prevEnd >= 0 && /^\s*[;,]\s*$/.test(src.slice(prevEnd, m.index))) ref = lastBook + " " + cv;   // "Jn 3:6; 5:17"
          else { ref = (book ? book + " " : "") + cv; lastBook = null; const c = chapterOf(cv); if (c && inPassage(c)) state.ctx = c; }
        } else if (!book) {
          continue;
        } else if (g.vv) {
          if (state.ctx) ref = `${book} ${state.ctx}:${nums(g.vv.replace(/^\D+/, ""))}`;
        } else if (g.ch) {
          ref = `${book} ${nums(g.ch.replace(/^\D+/, ""))}`;
        } else if (g.kch) {
          const k = g.kch.match(/(\d+)장\s?(.*?)\s?절/);
          if (inPassage(k[1])) state.ctx = k[1];
          ref = `${book} ${k[1]}:${nums(k[2])}`;
        } else if (g.ko) {
          if (state.ctx) ref = `${book} ${state.ctx}:${nums(g.ko.replace(/\s?절$/, ""))}`;
        } else if (g.par) {
          if (allowPar && state.ctx) ref = `${book} ${state.ctx}:${nums(g.par)}`;
        }
        if (!ref) continue;
        frag.append(src.slice(last, m.index));
        const a = document.createElement("a");
        a.href = "#";
        a.className = "ref";
        a.dataset.ref = ref;
        a.title = ref;
        a.setAttribute("data-ko-title", display(ref));
        a.textContent = m[0];
        frag.append(a);
        last = prevEnd = m.index + m[0].length;
      }
      if (!last) continue;
      frag.append(src.slice(last));
      text.replaceWith(frag);
    }
  }

  const startChapter = chapterOf(passage) || "";
  // Only a chapter inside the study's passage becomes "the chapter being read"; "(11:27)" in a
  // study of Genesis 12-13 is an aside, and "verse 1" after it still means 12:1.
  const chapters = (passage.match(/(\d+):\d+/g) || []).map((c) => Number(c.split(":")[0]));
  const inPassage = (c) => !chapters.length || (Number(c) >= Math.min(...chapters) && Number(c) <= Math.max(...chapters));
  for (const art of pane.querySelectorAll(".prose")) {
    const allowPar = art.id !== "tab-message";   // in a message, "(1)" may just number a point
    const sections = [[]];
    for (const el of art.querySelectorAll("h2, h3, p, li")) {
      if (el.tagName === "H2" || (el.tagName === "H3" && !allowPar)) sections.push([]);
      else sections[sections.length - 1].push(el);
    }
    let carried = startChapter;
    for (const sec of sections) {
      // The Scripture passage quoted under the question, if any; else the chapter carried over;
      // else the first bare "chapter:verse" in the question.
      let quoted = null, ahead = null;
      for (const el of sec) {
        for (const m of el.textContent.matchAll(fullRx)) {
          const [b, cv] = parts(m[0]);
          const c = chapterOf(cv);
          if (!c) continue;
          if (el.closest("blockquote") && own(b) && !quoted) quoted = c;
          if (!b && !ahead && inPassage(c)) ahead = c;
        }
      }
      const first = quoted || (carried ? null : ahead);
      const state = { ctx: first || carried };
      for (const el of sec) if (!el.closest("blockquote") && !el.parentElement.closest("li")) linkify(el, state, allowPar);
      carried = state.ctx;
    }
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest("a.ref");
    if (!a) return;
    e.preventDefault();
    showPassage(a.dataset.ref);
    if (window.matchMedia("(max-width: 860px)").matches) split.scrollIntoView({ behavior: "smooth" });
  });

  // ---- Tabs ----------------------------------------------------------------

  const tabs = [...document.querySelectorAll("[role=tab]")];
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      for (const t of tabs) {
        const on = t === tab;
        t.setAttribute("aria-selected", on);
        document.getElementById("tab-" + t.dataset.tab).hidden = !on;
      }
      pane.scrollTop = 0;
    });
  }

  // ---- Notes ---------------------------------------------------------------

  // Questions regrouped since the reader wrote notes: move the notes onto the new questions.
  if (pane.dataset.qmap) {
    try { data.migrateNotes(pageKey, Number(pane.dataset.qver) || 2, JSON.parse(pane.dataset.qmap)); } catch (err) { console.warn("[bible-study] notes migration:", err); }
  }

  // A notes box: a lined textarea that saves itself (and syncs) as the reader writes.
  const where = () => (sync.account ? t("saved to your Google Drive", "Google 드라이브에 저장됨") : t("saved in this browser", "이 브라우저에 저장됨"));
  const boxes = [];
  function makeNote(key, { label, labelKo, hint, hintKo, aria, ariaKo, rows = 3, id, cls = "" }) {
    const box = document.createElement("div");
    box.className = "note" + (cls ? " " + cls : "");
    if (id) box.id = id;
    box.innerHTML = `<label><span class="note-title"><span class="ui-en"></span><span class="ui-ko"></span></span> · <span class="where"></span></label><textarea rows="${rows}"></textarea><span class="saved" aria-live="polite"></span>`;
    box.querySelector(".note-title .ui-en").textContent = label;
    box.querySelector(".note-title .ui-ko").textContent = labelKo;
    const area = box.querySelector("textarea");
    const saved = box.querySelector(".saved");
    area.placeholder = hint;
    area.setAttribute("data-ko-placeholder", hintKo);
    area.setAttribute("aria-label", aria);
    area.setAttribute("data-ko-aria-label", ariaKo);
    area.value = data.note(pageKey, key);
    const grow = () => { area.style.height = "auto"; area.style.height = area.scrollHeight + 2 + "px"; };
    let timer;
    area.addEventListener("input", () => {
      grow();
      clearTimeout(timer);
      timer = setTimeout(() => {
        data.setNote(pageKey, key, area.value);
        saved.textContent = t("Saved", "저장됨");
        setTimeout(() => (saved.textContent = ""), 1200);
        updateProgress();
      }, 400);
    });
    requestAnimationFrame(grow);
    const entry = { key, box, area, grow };
    boxes.push(entry);
    return entry;
  }

  // A notes box at the end of each "Question N" section.
  const questions = [];
  for (const h2 of document.querySelectorAll("#tab-questions h2")) {
    if (!/^Question\b/.test(h2.textContent.trim())) continue;
    let end = h2.nextElementSibling;
    while (end && end.tagName !== "H2" && end.tagName !== "HR") end = end.nextElementSibling;

    // The heading's English text ("Question 3") is the note's key, so it stays the same in Korean.
    const id = h2.textContent.trim();
    const qn = id.replace(/^Question\s*/, "");
    h2.innerHTML = `<span class="ui-en">${id}</span><span class="ui-ko">질문 ${qn}</span>`;
    const { box, area, grow } = makeNote(id, {
      label: "Your notes", labelKo: "내 노트",
      hint: "What do you observe? What does it mean? How will you respond?", hintKo: "무엇이 보입니까? 무슨 뜻입니까? 어떻게 응답하겠습니까?",
      aria: "Your notes for " + id, ariaKo: `질문 ${qn}에 대한 내 노트`,
    });
    h2.parentNode.insertBefore(box, end);
    // The question's text in each language, for the Markdown copy.
    const parts = [];
    for (let el = h2.nextElementSibling; el && el !== box; el = el.nextElementSibling) parts.push(el);
    const promptIn = (lang) => parts.map((el) => (el.matches(lang === "ko" ? ".lang-en" : ".lang-ko") ? "" : textIn(el, lang))).filter(Boolean).join("\n\n");
    questions.push({ id, qn, h2, prompt: promptIn("en"), promptKo: promptIn("ko"), area, grow });
  }

  // Notes that belong to the study as a whole, not to one question: one before the questions
  // (the introduction, background, a prayer, first impressions) and one under every tab.
  const GENERAL = {
    Opening: { en: "Before you begin", ko: "시작하며" },
    Personal: { en: "My notes on this study", ko: "이 공부에 대한 내 노트" },
  };
  const opening = makeNote("Opening", {
    label: GENERAL.Opening.en, labelKo: GENERAL.Opening.ko, rows: 2, id: "note-opening", cls: "note-general",
    hint: "Notes on the introduction or background, a prayer, your first impressions of the passage…",
    hintKo: "도입이나 배경에 대한 메모, 기도, 본문을 처음 읽은 느낌…",
    aria: "Notes before you begin the study", ariaKo: "공부를 시작하며 적는 노트",
  });
  const firstQ = questions[0]?.h2;
  const qArticle = document.getElementById("tab-questions");
  if (firstQ) firstQ.parentNode.insertBefore(opening.box, firstQ);
  else qArticle.prepend(opening.box);
  const personal = makeNote("Personal", {
    label: GENERAL.Personal.en, labelKo: GENERAL.Personal.ko, rows: 4, id: "note-personal", cls: "note-general note-personal",
    hint: "Anything else: what struck you, how you will live it out, prayer requests, thoughts from the message…",
    hintKo: "그 밖의 생각: 마음에 남은 것, 삶에 어떻게 적용할지, 기도 제목, 메시지를 읽고 든 생각…",
    aria: "Your own notes on this study", ariaKo: "이 공부에 대한 내 노트",
  });
  pane.insertBefore(personal.box, document.querySelector(".study-pane > .finish"));

  const setWhere = () => document.querySelectorAll(".note .where").forEach((el) => (el.textContent = where()));
  P.localize(pane);
  setWhere();
  on("status", setWhere);
  document.addEventListener("uichange", () => { setWhere(); updateProgress(); });

  // Notes changed on another device or in another tab.
  on("change", (e) => {
    if (!e.remote) return;
    for (const b of boxes) {
      const v = data.note(pageKey, b.key);
      if (document.activeElement !== b.area && b.area.value !== v) { b.area.value = v; b.grow(); }
    }
    updateProgress();
  });

  // A link to a note (from the dashboard) arrives before the boxes exist: go there now.
  if (location.hash.startsWith("#note-")) requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "center" }));

  // ---- Progress ------------------------------------------------------------

  const doneBtn = document.getElementById("done");
  const progressEl = document.getElementById("study-progress");
  function updateProgress() {
    const answered = questions.filter((q) => q.area.value.trim()).length;
    for (const q of questions) q.h2.classList.toggle("answered", !!q.area.value.trim());
    const done = data.done(pageKey);
    progressEl.innerHTML = questions.length
      ? `<span class="bar"><span style="width:${(answered / questions.length) * 100}%"></span></span>${t(`${answered} of ${questions.length} questions answered`, `${questions.length}개 질문 중 ${answered}개 답함`)}`
      : "";
    doneBtn.setAttribute("aria-pressed", done);
    doneBtn.querySelector("span").textContent = done ? t("Study complete", "공부 완료") : t("Mark this study complete", "이 공부를 완료로 표시");
  }
  doneBtn.addEventListener("click", () => { data.setDone(pageKey, !data.done(pageKey)); updateProgress(); });
  updateProgress();


  // ---- Book list (left sidebar) ----------------------------------------------

  const toc = document.getElementById("toc");
  const tocBody = document.getElementById("toc-body");
  const tocToggle = document.getElementById("toc-toggle");
  const root = document.documentElement;
  const narrow = window.matchMedia("(max-width: 860px)");
  const tocVisible = () => (narrow.matches ? root.classList.contains("toc-mobile-open") : !root.classList.contains("toc-closed"));
  const syncTocButton = () => tocToggle.setAttribute("aria-expanded", tocVisible());

  function setToc(open) {
    if (narrow.matches) {
      root.classList.toggle("toc-mobile-open", open);
      document.getElementById("toc-scrim").hidden = !open;
    } else {
      data.setSetting("tocOpen", open);
    }
    syncTocButton();
    if (open) revealCurrent();
  }
  tocToggle.addEventListener("click", () => setToc(!tocVisible()));
  document.getElementById("toc-close").addEventListener("click", () => setToc(false));
  document.getElementById("toc-scrim").addEventListener("click", () => setToc(false));
  narrow.addEventListener("change", syncTocButton);
  on("change", (e) => { if (e.kind === "settings" || e.kind === "all") syncTocButton(); });
  syncTocButton();
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && narrow.matches && tocVisible()) setToc(false);
    if ((e.key === "b" || e.key === "B") && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest("input, textarea, select, [contenteditable]")) setToc(!tocVisible());
  });

  // Keep the current study in view in the list.
  function revealCurrent() {
    const cur = toc.querySelector("a[aria-current=page]");
    if (!cur) return;
    const top = cur.offsetTop - tocBody.offsetTop - tocBody.clientHeight / 3;
    tocBody.scrollTop = Math.max(0, top);
  }
  requestAnimationFrame(revealCurrent);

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
    document.getElementById("toc-empty").hidden = shown > 0;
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
  // kept copy, then refreshed in the background if the site has changed.
  const TOC_KEY = "bible-study:toc";
  function fillToc(html) {
    tocBody.innerHTML = html;
    const book = tocBody.querySelector(`details[data-book="${CSS.escape(pageKey.split("/")[0])}"]`);
    if (book) book.open = true;
    tocBody.querySelector(`li[data-key="${CSS.escape(pageKey)}"] a`)?.setAttribute("aria-current", "page");
    P.localize(tocBody);
    markToc();
    revealCurrent();
    if (filter.value.trim()) filter.dispatchEvent(new Event("input"));
  }
  let tocKept = null;
  try { tocKept = localStorage.getItem(TOC_KEY); } catch {}
  if (tocKept) fillToc(tocKept);
  fetch(tocBody.dataset.src)
    .then((r) => (r.ok ? r.text() : Promise.reject(new Error("HTTP " + r.status))))
    .then((html) => {
      html = html.trim();
      if (html === tocKept) return;
      fillToc(html);
      try { localStorage.setItem(TOC_KEY, html); } catch {}
    })
    .catch((err) => console.warn("[bible-study] book list:", err));

  // ---- Markdown ------------------------------------------------------------

  // In the language the reader is using (the file name in Drive stays in English).
  function markdown() {
    const L = uiLang() === "ko" ? "ko" : "en";
    let md = "# " + (L === "ko" ? titleKo : title) + "\n\n";
    md += textIn(head.querySelector(".meta"), L) + "\n";
    md += "\n_" + textIn(head.querySelector(".eyebrow"), L) + "_\n";
    const by = head.querySelector(".byline");
    if (by) md += "\n" + textIn(by, L) + "\n";
    const general = (k) => {
      const v = data.note(pageKey, k).trim();
      return v ? "\n## " + GENERAL[k][L] + "\n\n" + v + "\n" : "";
    };
    md += general("Opening");
    for (const q of questions) {
      md += "\n## " + (L === "ko" ? "질문 " + q.qn : q.id) + "\n\n" + ((L === "ko" && q.promptKo) || q.prompt) + "\n\n";
      const v = data.note(pageKey, q.id).trim();
      md += v ? v + "\n" : (L === "ko" ? "_(노트 없음)_\n" : "_(no notes)_\n");
    }
    md += general("Personal");
    const hl = window.BibleMarks ? window.BibleMarks.markdown() : "";
    if (hl) md += "\n## " + (L === "ko" ? "밑줄 친 곳" : "Highlights") + "\n\n" + hl;
    return md;
  }
  const number = (pane.dataset.number || "").padStart(2, "0");
  sync.registerPage({ key: pageKey, filename: (pane.dataset.book || pane.dataset.seriesTitle ? (pane.dataset.book || pane.dataset.seriesTitle) + " – " : "") + number + " " + title + ".md", build: markdown });

  document.getElementById("export-notes").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([markdown()], { type: "text/markdown" }));
    a.download = pageKey.split("/").pop() + "-notes.md";
    a.click();
    URL.revokeObjectURL(a.href);
  });
})();
