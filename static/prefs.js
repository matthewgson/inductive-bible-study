// Loaded in <head>, before the page paints: applies the reader's theme, fonts and sizes.
// The settings live in the same record as the notes ("bible-study:data"), so they sync too.
(() => {
  const THEMES = {
    auto: { name: "Match my device", blurb: "Parchment by day, Vespers by night", nameKo: "기기 설정 따르기", blurbKo: "낮에는 양피지, 밤에는 저녁 기도" },
    parchment: { name: "Parchment", dark: false, blurb: "Warm paper, black ink, red rubrics", nameKo: "양피지", blurbKo: "따뜻한 종이, 검은 잉크, 붉은 표제" },
    olive: { name: "Olive Grove", dark: false, blurb: "Sage and olive, quiet and green", nameKo: "올리브 동산", blurbKo: "세이지와 올리브, 고요한 초록" },
    galilee: { name: "Galilee", dark: false, blurb: "Morning light on the lake", nameKo: "갈릴리", blurbKo: "호수 위의 아침 햇살" },
    lamplight: { name: "Lamplight", dark: false, blurb: "Deep sepia, soft on the eyes at night", nameKo: "등불", blurbKo: "짙은 세피아, 밤에도 눈이 편안한" },
    plain: { name: "Clear Print", dark: false, blurb: "White page, highest contrast", nameKo: "또렷한 인쇄", blurbKo: "흰 종이, 가장 높은 대비" },
    vespers: { name: "Vespers", dark: true, blurb: "Candlelit dark, warm and low", nameKo: "저녁 기도", blurbKo: "촛불 밝힌 어둠, 따뜻하고 낮은 빛" },
    midnight: { name: "Night Watch", dark: true, blurb: "Deep blue night with gold", nameKo: "밤 파수", blurbKo: "깊푸른 밤과 금빛" },
  };

  const FONTS = {
    literata: { name: "Literata", css: '"Literata", "Iowan Old Style", Georgia, serif', g: "Literata:ital,opsz,wght@0,7..72,300..700;1,7..72,300..700" },
    ebgaramond: { name: "EB Garamond", css: '"EB Garamond", Garamond, "Iowan Old Style", Georgia, serif', g: "EB+Garamond:ital,wght@0,400..700;1,400..700" },
    cormorant: { name: "Cormorant Garamond", css: '"Cormorant Garamond", Garamond, Georgia, serif', g: "Cormorant+Garamond:ital,wght@0,400..700;1,400..700" },
    crimson: { name: "Crimson Pro", css: '"Crimson Pro", Georgia, serif', g: "Crimson+Pro:ital,wght@0,300..700;1,300..700" },
    sourceserif: { name: "Source Serif", css: '"Source Serif 4", Georgia, serif', g: "Source+Serif+4:ital,opsz,wght@0,8..60,300..700;1,8..60,300..700" },
    lora: { name: "Lora", css: '"Lora", Georgia, serif', g: "Lora:ital,wght@0,400..700;1,400..700" },
    inter: { name: "Inter (sans-serif)", css: '"Inter", -apple-system, "Segoe UI", system-ui, sans-serif', g: "Inter:ital,opsz,wght@0,14..32,300..700;1,14..32,300..700" },
    atkinson: { name: "Atkinson Hyperlegible", css: '"Atkinson Hyperlegible", system-ui, sans-serif', g: "Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400;1,700" },
  };
  // Loaded by base.html already.
  const PRELOADED = new Set(["literata", "ebgaramond"]);

  const DEFAULTS = {
    theme: "auto",
    textFont: "literata",    // study text and notes
    displayFont: "ebgaramond", // titles and headings
    studySize: 18,           // px
    noteSize: 16,            // px
    leading: 1.7,
    bibleSize: 100,          // % zoom of the Bible pane
    bibleSide: "left",
    bibleWidth: 44,          // % of the window
    version: "",             // "" = the site's default translation
    driveMarkdown: true,     // also keep a readable .md copy of each study in Drive
    tocOpen: true,           // the book list on the left of study pages
    studyLang: "",           // "" = automatic (Korean in Korea, English elsewhere), "en", "ko" or "both"
  };

  const KEY = "bible-study:data";
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

  function settings(doc = read()) {
    const s = { ...DEFAULTS };
    for (const [k, leaf] of Object.entries(doc.settings || {})) if (k in DEFAULTS && leaf && "v" in leaf) s[k] = leaf.v;
    // Settings saved by an older page (before the per-key format) are ignored safely.
    if (!THEMES[s.theme]) s.theme = DEFAULTS.theme;
    if (!FONTS[s.textFont]) s.textFont = DEFAULTS.textFont;
    if (!FONTS[s.displayFont]) s.displayFont = DEFAULTS.displayFont;
    if (!["", "en", "ko", "both"].includes(s.studyLang)) s.studyLang = DEFAULTS.studyLang;
    return s;
  }

  // The reader's region, for the automatic language. A static site can't see the visitor's IP,
  // and asking an outside service would hand it every visitor's address, so the device's time
  // zone stands in for "where the connection comes from": Korea Standard Time means Korea.
  function region() {
    let tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
    return tz === "Asia/Seoul" ? "ko" : "en";
  }
  // Study text language: en, ko or both.
  const lang = (s = settings()) => s.studyLang || region();
  // Menus, buttons and labels: Korean when the study text is Korean; in "both", by region.
  const ui = (s = settings()) => { const l = lang(s); return l === "both" ? region() : l; };
  // For text built in scripts: t("Saved", "저장됨").
  // A reader signed in to Google gets the dashboard as their home page (index.html).
  try { if (localStorage.getItem("bible-study:account")) document.documentElement.classList.add("signed-in"); } catch {}

  const t = (en, ko) => (document.documentElement.dataset.ui === "ko" ? ko : en);

  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const resolveTheme = (t) => (t === "auto" ? (darkQuery.matches ? "vespers" : "parchment") : t);

  const loaded = new Set(PRELOADED);
  function loadFonts(keys) {
    const want = keys.filter((k) => FONTS[k] && !loaded.has(k));
    if (!want.length) return;
    want.forEach((k) => loaded.add(k));
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?" + want.map((k) => "family=" + FONTS[k].g).join("&") + "&display=swap";
    document.head.appendChild(link);
  }

  let korean = false;
  function loadKorean() {
    if (korean) return;
    korean = true;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;500;600;700&family=Noto+Sans+KR:wght@400;500;700&display=swap";
    document.head.appendChild(link);
  }

  function apply(s = settings()) {
    const root = document.documentElement;
    const theme = resolveTheme(s.theme);
    root.dataset.theme = theme;
    root.classList.toggle("dark", !!THEMES[theme].dark);
    root.classList.toggle("toc-closed", !s.tocOpen);
    root.dataset.lang = lang(s);
    const u = ui(s);
    if (root.dataset.ui && root.dataset.ui !== u) document.dispatchEvent(new CustomEvent("uichange", { detail: u }));
    root.dataset.ui = u;
    root.lang = u;
    const set = (k, v) => root.style.setProperty(k, v);
    // The Latin faces have no Hangul; Korean text falls through to Noto Serif KR (or Noto
    // Sans KR after a sans-serif face), loaded only when Korean is shown.
    const hangul = (css) => css.replace(/(?:^|, )(sans-serif|serif)$/, (m, g) => `, "Noto ${g === "serif" ? "Serif" : "Sans"} KR", ${g}`);
    set("--text", hangul(FONTS[s.textFont].css));
    set("--display", hangul(FONTS[s.displayFont].css));
    if (lang(s) !== "en") loadKorean();
    set("--study-size", s.studySize + "px");
    set("--note-size", s.noteSize + "px");
    set("--leading", s.leading);
    set("--bible-zoom", s.bibleSize / 100);
    set("--bible-width", s.bibleWidth + "%");
    loadFonts([s.textFont, s.displayFont]);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(root).getPropertyValue("--surface").trim() || meta.content;
  }

  // Attributes can't be switched by CSS, so a template gives the Korean in data-ko-title,
  // data-ko-placeholder or data-ko-aria-label and this swaps them (keeping the English).
  const ATTRS = ["title", "placeholder", "aria-label", "content"];
  function localize(root = document) {
    const ko = document.documentElement.dataset.ui === "ko";
    for (const a of ATTRS) {
      for (const el of root.querySelectorAll(`[data-ko-${a}]`)) {
        if (!el.hasAttribute(`data-en-${a}`)) el.setAttribute(`data-en-${a}`, el.getAttribute(a) || "");
        el.setAttribute(a, el.getAttribute(ko ? `data-ko-${a}` : `data-en-${a}`));
      }
    }
    const tk = document.querySelector('meta[name="title-ko"]');
    if (tk) {
      if (!tk.dataset.en) tk.dataset.en = document.title;
      document.title = ko ? tk.content : tk.dataset.en;
    }
  }
  document.addEventListener("DOMContentLoaded", () => localize());
  document.addEventListener("uichange", () => localize());

  darkQuery.addEventListener("change", () => apply());
  window.BiblePrefs = { THEMES, FONTS, DEFAULTS, settings, apply, loadFonts, resolveTheme, region, lang, ui, t, localize };
  apply();
})();
