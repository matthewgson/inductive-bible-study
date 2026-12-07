// Every page: the reader's own data (notes, progress, settings), kept in this browser and,
// once they sign in with Google, synced to a file in a "Bible Study" folder in their own
// Google Drive. The site has no server: the browser talks to Google directly, and the
// drive.file permission only lets it see the files it created.
//
// Data format: every value is a leaf { v, t } (value, time it was changed), so two copies
// can be merged key by key, newest wins:
//   { schema: 1, owner, notes: { page: { question: {v,t} } }, done: { page: {v,t} },
//     settings: { name: {v,t} }, last: {v,t}, marks: { page: { id: {v,t} } } }
(() => {
  const P = window.BiblePrefs;
  const KEY = "bible-study:data";
  const ACCOUNT_KEY = "bible-study:account";
  const CLIENT_ID = document.querySelector('meta[name="google-client-id"]')?.content || "";
  // Only one permission is asked for: the files this site creates. The reader's name and
  // email come from Drive's "about" call, so no separate profile permission is needed
  // (and Google's consent screen shows a single, clear item).
  const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
  const SCOPES = DRIVE_SCOPE;
  const API = "https://www.googleapis.com/drive/v3/files";
  const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
  const FOLDER_NAME = "Inductive Notes";
  const DATA_NAME = "bible-study-notes.json";

  const now = () => Date.now();
  const listeners = {};
  const emit = (type, detail) => (listeners[type] || []).forEach((fn) => fn(detail));
  const on = (type, fn) => (listeners[type] ||= []).push(fn);

  // ---- Local data ----------------------------------------------------------

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
    del(k) { try { localStorage.removeItem(k); } catch {} },
    keys() { try { return Object.keys(localStorage); } catch { return []; } },
  };
  const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };

  function blank() { return { schema: 1, notes: {}, done: {}, settings: {} }; }

  function migrate(d) {
    if (d && d.schema === 1) return d;
    d = { ...blank(), ...(d || {}), schema: 1 };
    // Notes and preferences from the first version of the site, one localStorage key each.
    for (const k of ls.keys()) {
      const m = k.match(/^bible-study:notes:(.+):([^:]+)$/);
      if (m) {
        const text = ls.get(k) || "";
        if (text.trim()) ((d.notes[m[1]] ||= {})[m[2]] = { v: text, t: 1 });
        ls.del(k);
      }
    }
    const version = ls.get("bible-study:version");
    if (version) d.settings.version = { v: version, t: 1 };
    const side = ls.get("bible-study:side");
    if (side) d.settings.bibleSide = { v: side, t: 1 };
    const last = parse(ls.get("bible-study:last"));
    if (last) d.last = { v: last, t: 1 };
    ["bible-study:version", "bible-study:side", "bible-study:last"].forEach(ls.del);
    return d;
  }

  let doc = migrate(parse(ls.get(KEY)));
  const persist = () => ls.set(KEY, JSON.stringify(doc));
  persist();

  const isLeaf = (x) => x && typeof x === "object" && !Array.isArray(x) && "t" in x;
  function merge(a, b) {
    if (a === undefined) return b;
    if (b === undefined) return a;
    if (isLeaf(a) || isLeaf(b)) return (isLeaf(b) && (!isLeaf(a) || b.t > a.t)) ? b : a;
    if (typeof a !== "object" || typeof b !== "object" || !a || !b) return b ?? a;
    const out = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = merge(a[k], b[k]);
    return out;
  }

  function change(mutate, kind) {
    mutate(doc);
    persist();
    emit("change", { kind, remote: false });
    sync.dirty();
  }

  // Another tab changed the data.
  window.addEventListener("storage", (e) => {
    if (e.key === KEY && e.newValue) {
      doc = migrate(parse(e.newValue));
      P.apply(P.settings(doc));
      emit("change", { kind: "all", remote: true });
    } else if (e.key === ACCOUNT_KEY) {
      account = parse(e.newValue);
      renderAccount();
    }
  });

  const data = {
    note: (page, q) => doc.notes[page]?.[q]?.v || "",
    notes: (page) => Object.fromEntries(Object.entries(doc.notes[page] || {}).map(([q, l]) => [q, l.v]).filter(([, v]) => v.trim())),
    setNote(page, q, text) {
      if (data.note(page, q) === text) return;
      change((d) => { (d.notes[page] ||= {})[q] = { v: text, t: now() }; }, "notes");
    },
    allNotes: () => doc.notes,
    allDone: () => doc.done,
    // Highlights in a study's message or study read: { id: {v: {c, q, pre, suf, s, col, n} | null, t} }
    // (null once removed, so the removal syncs too).
    marks: (page) => Object.entries(doc.marks?.[page] || {}).filter(([, l]) => l.v).map(([id, l]) => ({ id, ...l.v })),
    setMark(page, id, v) {
      change((d) => { ((d.marks ||= {})[page] ||= {})[id] = { v: v || null, t: now() }; }, "marks");
    },
    allMarks: () => doc.marks || {},
    // When a study's questions are regrouped (front matter questions_version and question_map),
    // move the reader's notes once: new "Question i" gets the notes of the old questions it was
    // made from; notes of questions that were cut are kept, joined to the nearest new question.
    // doc.layout[page] records the version, so this runs once and syncs to other devices.
    migrateNotes(page, version, map) {
      if ((doc.layout?.[page]?.v || 1) >= version) return false;
      const old = data.notes(page);
      const next = {};
      if (Object.keys(old).length) {
        const used = new Set(map.flat().map(Number));
        map.forEach((olds, i) => {
          next["Question " + (i + 1)] = olds.map((n) => old["Question " + n]).filter((v) => v && v.trim()).join("\n\n");
        });
        // A cut question's note goes with the new question just before it (or the first one).
        for (const [q, v] of Object.entries(old)) {
          const n = Number((q.match(/^Question (\d+)$/) || [])[1]);
          if (!n || used.has(n)) continue;
          let at = 0;
          map.forEach((olds, i) => { if (Math.min(...olds) < n) at = i; });
          const k = "Question " + (at + 1);
          next[k] = [next[k], v].filter(Boolean).join("\n\n");
        }
      }
      change((d) => {
        const t = now();
        const notes = (d.notes[page] ||= {});
        for (const q of Object.keys(notes)) if (/^Question \d+$/.test(q) && !(q in next)) notes[q] = { v: "", t };
        for (const [q, v] of Object.entries(next)) notes[q] = { v, t };
        (d.layout ||= {})[page] = { v: version, t };
      }, "notes");
      return true;
    },
    done: (page) => !!doc.done[page]?.v,
    setDone: (page, v) => change((d) => { d.done[page] = { v: !!v, t: now() }; }, "done"),
    last: () => doc.last?.v || null,
    setLast(v) {
      // Not a real change worth a sync of its own; it rides along with the next one.
      doc.last = { v, t: now() };
      persist();
    },
    settings: () => P.settings(doc),
    setSetting(name, v) {
      change((d) => { d.settings[name] = { v, t: now() }; }, "settings");
      P.apply(P.settings(doc));
    },
    resetSettings() {
      change((d) => { for (const k of Object.keys(P.DEFAULTS)) d.settings[k] = { v: P.DEFAULTS[k], t: now() }; }, "settings");
      P.apply(P.settings(doc));
    },
    exportJSON: () => JSON.stringify(doc, null, 2),
    importJSON(text) {
      const incoming = migrate(JSON.parse(text));
      change((d) => { const m = merge(d, incoming); Object.assign(d, m); }, "all");
      P.apply(P.settings(doc));
    },
    clearLocal() {
      doc = blank();
      persist();
      emit("change", { kind: "all", remote: true });
      P.apply(P.settings(doc));
    },
  };

  // ---- Google Drive sync ---------------------------------------------------

  // { email, name, picture, token, expires, folderId, fileId, syncedAt, pending, md: { page: { id, hash } } }
  let account = parse(ls.get(ACCOUNT_KEY));
  const saveAccount = () => (account ? ls.set(ACCOUNT_KEY, JSON.stringify(account)) : ls.del(ACCOUNT_KEY));
  const tokenOk = () => account?.token && account.expires > now();

  let status = "local";   // local | syncing | synced | pending | reconnect | offline | error
  let statusText = "";
  function setStatus(s, text = "") {
    status = s;
    statusText = text;
    document.documentElement.classList.toggle("signed-in", !!account);
    emit("status", { status, text });
    renderAccount();
  }

  class AuthError extends Error {}

  async function api(url, opts = {}) {
    const res = await fetch(url, { ...opts, headers: { Authorization: "Bearer " + account.token, ...(opts.headers || {}) } });
    if (res.status === 401) throw new AuthError("Sign-in expired");
    if (!res.ok) {
      const err = new Error("Google Drive: " + res.status + " " + (await res.text()).slice(0, 200));
      err.status = res.status;
      throw err;
    }
    return res;
  }

  const q = (s) => encodeURIComponent(s);
  async function findByProp(key, value, extra = "") {
    const query = `appProperties has { key='${key}' and value='${value.replace(/'/g, "\\'")}' } and trashed=false` + extra;
    const res = await api(API + "?q=" + q(query) + "&spaces=drive&fields=files(id,name)&pageSize=5");
    return (await res.json()).files[0]?.id || null;
  }

  async function createFile(meta, body, mime) {
    const b = "bible" + Math.random().toString(36).slice(2);
    const payload =
      `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
      `--${b}\r\nContent-Type: ${mime}; charset=UTF-8\r\n\r\n${body}\r\n--${b}--`;
    const res = await api(UPLOAD + "?uploadType=multipart&fields=id", {
      method: "POST",
      headers: { "Content-Type": "multipart/related; boundary=" + b },
      body: payload,
    });
    return (await res.json()).id;
  }

  const updateFile = (id, body, mime) =>
    api(UPLOAD + "/" + id + "?uploadType=media&fields=id", { method: "PATCH", headers: { "Content-Type": mime + "; charset=UTF-8" }, body });

  async function ensureFolder() {
    if (!account.folderId) {
      let id = await findByProp("bibleStudy", "folder");
      if (!id) {
        const res = await api(API + "?fields=id", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder", appProperties: { bibleStudy: "folder" } }),
        });
        id = (await res.json()).id;
        account.folderName = FOLDER_NAME;
      }
      account.folderId = id;
      saveAccount();
    }
    // A folder made under an earlier name of the site is renamed once.
    if (account.folderName !== FOLDER_NAME) {
      try {
        await api(API + "/" + account.folderId + "?fields=id", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: FOLDER_NAME }) });
        account.folderName = FOLDER_NAME;
        saveAccount();
      } catch { /* the name is cosmetic; try again next time */ }
    }
    return account.folderId;
  }

  // Returns [fileId, text or null if just created].
  async function openDataFile() {
    if (account.fileId) {
      try {
        const res = await api(API + "/" + account.fileId + "?alt=media");
        return [account.fileId, await res.text()];
      } catch (e) {
        if (e.status !== 404) throw e;
        account.fileId = null; // deleted in Drive: find or make it again
      }
    }
    let id = await findByProp("bibleStudy", "data");
    if (id) {
      account.fileId = id;
      saveAccount();
      return openDataFile();
    }
    const folder = await ensureFolder();
    id = await createFile({ name: DATA_NAME, parents: [folder], appProperties: { bibleStudy: "data" }, description: "Your notes, progress and settings from INDUCTIVE: Bible Study; keep this file to keep your notes." }, "{}", "application/json");
    account.fileId = id;
    saveAccount();
    return [id, null];
  }

  let running = false, again = false, timer = null;

  async function syncNow() {
    if (!account) return setStatus("local");
    if (!tokenOk()) return setStatus("reconnect");
    if (!navigator.onLine) return setStatus("offline");
    if (running) { again = true; return; }
    running = true;
    setStatus("syncing");
    try {
      const [fileId, text] = await openDataFile();
      const remote = text ? migrate(parse(text)) : blank();
      const merged = merge(merge(doc, remote), { owner: account.email });
      const mergedText = JSON.stringify(merged);
      if (mergedText !== text) await updateFile(fileId, mergedText, "application/json");
      // The reader may have typed while we waited on the network: merge again.
      const before = JSON.stringify(doc);
      const latest = merge(doc, merged);
      if (JSON.stringify(latest) !== before) {
        doc = latest;
        persist();
        P.apply(P.settings(doc));
        emit("change", { kind: "all", remote: true });
      }
      account.pending = JSON.stringify(latest) !== mergedText;
      account.syncedAt = now();
      saveAccount();
      await writeMarkdown();
      setStatus(account.pending ? "pending" : "synced");
      if (account.pending) schedule(1500);
    } catch (e) {
      console.warn("[bible-study] sync failed:", e);
      if (e instanceof AuthError) { account.expires = 0; saveAccount(); setStatus("reconnect"); }
      else if (!navigator.onLine) setStatus("offline");
      else setStatus("error", e.message);
    } finally {
      running = false;
      if (again) { again = false; schedule(300); }
    }
  }

  function schedule(ms = 2500) {
    clearTimeout(timer);
    timer = setTimeout(syncNow, ms);
  }

  // ---- Readable Markdown copies ----------------------------------------------

  // A study page registers how to write its notes as Markdown; after each sync the file
  // "Inductive Notes/<Book> – <NN Title>.md" is updated in Drive when the notes changed.
  let pageDoc = null;
  const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); };

  async function writeMarkdown() {
    if (!pageDoc || !P.settings(doc).driveMarkdown) return;
    account.md ||= {};
    const entry = account.md[pageDoc.key] || {};
    // No notes yet: don't create a file, but do update one that exists (notes were cleared).
    if (!Object.keys(data.notes(pageDoc.key)).length && !data.marks(pageDoc.key).length && !entry.id) return;
    const md = pageDoc.build();
    const h = hash(md);
    if (entry.hash === h) return;
    try {
      let id = entry.id || (await findByProp("bibleStudyPage", pageDoc.key));
      if (id) {
        try { await updateFile(id, md, "text/markdown"); }
        catch (e) { if (e.status !== 404) throw e; id = null; }
      }
      if (!id) {
        const folder = await ensureFolder();
        id = await createFile({ name: pageDoc.filename, parents: [folder], mimeType: "text/markdown", appProperties: { bibleStudyPage: pageDoc.key } }, md, "text/markdown");
      }
      account.md[pageDoc.key] = { id, hash: h };
      saveAccount();
    } catch (e) {
      if (e instanceof AuthError) throw e;
      console.warn("[bible-study] markdown copy failed:", e);
    }
  }

  // ---- Google sign-in ------------------------------------------------------

  let tokenClient = null;
  let gisReady = null;

  function loadGis() {
    if (!CLIENT_ID) return Promise.resolve(false);
    return (gisReady ||= new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => {
        tokenClient = google.accounts.oauth2.initTokenClient({
          client_id: CLIENT_ID,
          scope: SCOPES,
          callback: onToken,
          error_callback: (err) => {
            // The reader closed the popup, or the browser blocked it.
            setStatus(account ? "reconnect" : "local", err.type === "popup_closed" ? "" : err.message || err.type);
          },
        });
        resolve(true);
      };
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    }));
  }

  async function onToken(resp) {
    if (resp.error) return setStatus(account ? "reconnect" : "local", resp.error_description || resp.error);
    if (!google.accounts.oauth2.hasGrantedAllScopes(resp, DRIVE_SCOPE)) {
      console.warn("[bible-study] granted scopes:", resp.scope);
      return setStatus(account ? "reconnect" : "local", T("Google Drive access wasn't allowed, so notes can't be saved there. Sign in again and allow access to the files this site creates.", "Google 드라이브 접근이 허용되지 않아 노트를 저장할 수 없습니다. 다시 로그인하여 이 사이트가 만드는 파일에 대한 접근을 허용하십시오."));
    }
    const token = resp.access_token;
    const expires = now() + (Number(resp.expires_in) || 3600) * 1000 - 60_000;
    let info = {};
    try {
      const r = await fetch("https://www.googleapis.com/drive/v3/about?fields=user", { headers: { Authorization: "Bearer " + token } });
      const u = (await r.json()).user || {};
      info = { email: u.emailAddress, name: u.displayName, picture: u.photoLink };
    } catch {}
    const email = info.email || account?.email || "";
    const fresh = !account || account.email !== email;
    if (fresh) {
      // This browser's notes belong to someone else: put them aside rather than mixing accounts.
      if (doc.owner && doc.owner !== email) {
        ls.set(KEY + "@" + doc.owner, JSON.stringify(doc));
        doc = blank();
        persist();
        emit("change", { kind: "all", remote: true });
      }
      account = { email };
    }
    Object.assign(account, { token, expires, name: info.name || account.name || email, picture: info.picture || account.picture || "" });
    saveAccount();
    syncNow();
  }

  const sync = {
    configured: !!CLIENT_ID,
    get account() { return account && { email: account.email, name: account.name, picture: account.picture, syncedAt: account.syncedAt, folderId: account.folderId }; },
    get status() { return { status, text: statusText }; },
    // Must be called from a click: Google opens a popup.
    signIn() {
      if (!tokenClient) { loadGis(); return setStatus("error", T("Google sign-in is still loading. Try again in a moment.", "Google 로그인을 아직 불러오는 중입니다. 잠시 후 다시 시도하십시오.")); }
      tokenClient.requestAccessToken(account ? { prompt: "", login_hint: account.email } : { prompt: "select_account" });
    },
    signOut({ forget = false } = {}) {
      if (account?.token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(account.token, () => {});
      account = null;
      saveAccount();
      if (forget) data.clearLocal();
      setStatus("local");
    },
    syncNow,
    dirty() {
      if (!account) return;
      account.pending = true;
      saveAccount();
      if (tokenOk()) { setStatus("pending"); schedule(); }
      else setStatus("reconnect");
    },
    registerPage(p) { pageDoc = p; },
    folderUrl: () => (account?.folderId ? "https://drive.google.com/drive/folders/" + account.folderId : "https://drive.google.com/drive/my-drive"),
  };

  // Try once more to save before the page goes away.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && account?.pending && tokenOk()) syncNow();
  });
  window.addEventListener("online", () => account && syncNow());

  // ---- Account menu in the top bar -----------------------------------------

  const T = (en, ko) => window.BiblePrefs.t(en, ko);
  const ago = (t) => {
    if (!t) return T("not yet", "아직 안 됨");
    const s = Math.round((now() - t) / 1000);
    if (s < 45) return T("just now", "방금");
    if (s < 3600) return Math.round(s / 60) + T(" min ago", "분 전");
    if (s < 86400) return Math.round(s / 3600) + T(" h ago", "시간 전");
    return new Date(t).toLocaleDateString(document.documentElement.lang || undefined);
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function statusLine() {
    switch (status) {
      case "syncing": return T("Saving to Google Drive…", "Google 드라이브에 저장하는 중…");
      case "synced": return T("Saved to Google Drive · ", "Google 드라이브에 저장됨 · ") + ago(account?.syncedAt);
      case "pending": return T("Changes waiting to be saved…", "저장을 기다리는 변경 사항이 있습니다…");
      case "reconnect": return statusText || T("Google sign-in has expired. Reconnect to keep saving to Drive; your notes are kept in this browser until then.", "Google 로그인이 만료되었습니다. 드라이브에 계속 저장하려면 다시 연결하십시오. 그때까지 노트는 이 브라우저에 보관됩니다.");
      case "offline": return T("Offline · notes are kept in this browser and will be saved to Drive when you reconnect.", "오프라인 · 노트는 이 브라우저에 보관되었다가 다시 연결되면 드라이브에 저장됩니다.");
      case "error": return T("Couldn't reach Google Drive: ", "Google 드라이브에 연결할 수 없습니다: ") + statusText;
      default: return statusText || T("Notes are saved in this browser only.", "노트는 이 브라우저에만 저장됩니다.");
    }
  }
  sync.statusLine = statusLine;
  sync.ago = ago;

  const GOOGLE_G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  sync.googleIcon = GOOGLE_G;

  const avatar = (a, cls = "avatar") =>
    a.picture
      ? `<img class="${cls}" src="${esc(a.picture)}" alt="" referrerpolicy="no-referrer">`
      : `<span class="${cls} initial">${esc((a.name || a.email || "?").trim()[0].toUpperCase())}</span>`;
  sync.avatar = avatar;

  const slot = document.getElementById("account");
  let menuOpen = false;

  function renderAccount() {
    if (!slot) return;
    if (!CLIENT_ID) { slot.innerHTML = ""; return; }
    if (!account) {
      slot.innerHTML = `<button type="button" class="signin" data-act="signin">${GOOGLE_G}<span>${T("Sign in", "로그인")}</span></button>`;
      return;
    }
    slot.innerHTML =
      `<button type="button" class="account-btn" data-act="menu" aria-expanded="${menuOpen}" aria-haspopup="true" title="${esc(statusLine())}">` +
      avatar(account) + `<span class="sync-dot" data-status="${status}"></span></button>` +
      `<div class="account-menu" ${menuOpen ? "" : "hidden"}>` +
      `<div class="who">${avatar(account, "avatar lg")}<div><strong>${esc(account.name)}</strong><span>${esc(account.email)}</span></div></div>` +
      `<p class="sync-line" data-status="${status}">${esc(statusLine())}</p>` +
      (status === "reconnect" ? `<button type="button" class="primary" data-act="signin">${T("Reconnect Google Drive", "Google 드라이브 다시 연결")}</button>` : `<button type="button" data-act="sync">${T("Sync now", "지금 동기화")}</button>`) +
      `<a href="${esc(sync.folderUrl())}" target="_blank" rel="noopener">${T("Open folder in Google Drive", "Google 드라이브에서 폴더 열기")} ↗</a>` +
      `<a href="${esc(document.querySelector(".brand")?.getAttribute("href") || "/")}settings/">${T("Settings", "설정")}</a>` +
      `<button type="button" data-act="signout">${T("Sign out", "로그아웃")}</button>` +
      `</div>`;
  }

  slot?.addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "signin") sync.signIn();
    else if (act === "menu") { menuOpen = !menuOpen; renderAccount(); }
    else if (act === "sync") syncNow();
    else if (act === "signout") { menuOpen = false; sync.signOut(); }
  });
  document.addEventListener("click", (e) => {
    // composedPath, not contains(): the menu re-renders on click, detaching e.target.
    if (menuOpen && !e.composedPath().includes(slot)) { menuOpen = false; renderAccount(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menuOpen) { menuOpen = false; renderAccount(); }
  });

  // ---- Start ----------------------------------------------------------------

  window.BibleStudy = { data, sync, on, merge };

  if (CLIENT_ID) loadGis();
  if (account) {
    if (tokenOk()) syncNow();
    else setStatus("reconnect");
  } else setStatus("local");
  // Keep "x min ago" fresh in an open menu.
  setInterval(() => menuOpen && status === "synced" && renderAccount(), 30_000);
  document.addEventListener("uichange", () => renderAccount());
})();
