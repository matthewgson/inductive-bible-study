// Settings page: theme, fonts and sizes, study page layout, Google account, and data tools.
(() => {
  const { data, sync, on } = window.BibleStudy;
  const P = window.BiblePrefs;
  const $ = (s) => document.querySelector(s);
  const t = P.t;
  const tn = (x) => t(x.name, x.nameKo || x.name);
  const tb = (x) => t(x.blurb, x.blurbKo || x.blurb);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // Show every font in its own face.
  P.loadFonts(Object.keys(P.FONTS));

  // ---- Choices -------------------------------------------------------------

  const themeSelect = $("#theme");
  const fillThemes = () => {
    const v = themeSelect.value;
    themeSelect.replaceChildren(...Object.entries(P.THEMES).map(([k, x]) => new Option(tn(x), k)));
    if (v) themeSelect.value = v;
  };
  fillThemes();
  for (const id of ["textFont", "displayFont"]) {
    for (const [k, f] of Object.entries(P.FONTS)) {
      const o = new Option(f.name, k);
      o.style.fontFamily = f.css;
      $("#" + id).add(o);
    }
  }

  // Theme cards: each one is painted in its own palette.
  const grid = $("#theme-grid");
  const fillGrid = () => { grid.innerHTML = Object.entries(P.THEMES).map(([k, th]) => {
    const swatch = (theme) =>
      `<span class="swatch" data-theme="${theme}"><span class="sw-title">Aa</span><span class="sw-line"></span><span class="sw-line short"></span><span class="sw-quote"></span><span class="sw-dot"></span></span>`;
    const art = k === "auto" ? `<span class="swatch-pair">${swatch("parchment")}${swatch("vespers")}</span>` : swatch(k);
    return `<button type="button" class="theme-card" role="radio" data-value="${k}">${art}<span class="theme-name">${esc(tn(th))}</span><span class="theme-blurb">${esc(tb(th))}</span></button>`;
  }).join(""); };
  fillGrid();
  grid.addEventListener("click", (e) => {
    const card = e.target.closest(".theme-card");
    if (card) data.setSetting("theme", card.dataset.value);
  });

  for (const el of document.querySelectorAll("[data-setting]")) {
    const ev = el.type === "range" ? "input" : "change";
    el.addEventListener(ev, () => {
      const v = el.type === "range" ? Number(el.value) : el.type === "checkbox" ? el.checked : el.value;
      data.setSetting(el.dataset.setting, v);
    });
  }
  for (const b of document.querySelectorAll("[data-side]")) b.addEventListener("click", () => data.setSetting("bibleSide", b.dataset.side));

  function render() {
    const s = data.settings();
    for (const el of document.querySelectorAll("[data-setting]")) {
      const v = s[el.dataset.setting];
      if (el.type === "checkbox") el.checked = !!v;
      else if (document.activeElement !== el || el.type !== "range") el.value = v;
      const out = document.querySelector(`output[for="${el.id}"]`);
      if (out) out.textContent = (el.dataset.setting === "leading" ? Number(v).toFixed(2) : v) + (el.dataset.unit || "");
    }
    $("#theme-blurb").textContent = tb(P.THEMES[s.theme]);
    // What "Automatic" means for this reader right now.
    const region = P.region();
    $("#lang-auto").textContent = "Automatic · 자동 (" + (region === "ko" ? "한국어 · 한국 시간대" : "English · outside Korea") + ")";
    for (const c of grid.children) c.setAttribute("aria-checked", c.dataset.value === s.theme);
    for (const b of document.querySelectorAll("[data-side]")) b.setAttribute("aria-checked", b.dataset.side === s.bibleSide);
    renderSummary();
  }

  // ---- Account -------------------------------------------------------------

  const panel = $("#account-panel");

  function renderAccount() {
    if (!sync.configured) {
      panel.innerHTML = `
        <div class="callout">
          <p><strong>${t("Google sign-in isn't set up for this site yet.", "이 사이트에는 아직 Google 로그인이 설정되지 않았습니다.")}</strong> ${t("Notes are saved in this browser only.", "노트는 이 브라우저에만 저장됩니다.")}</p>
          <p class="hint">${t("To turn it on, put an OAuth client ID in <code>config.toml</code> under <code>[extra] google_client_id</code> (see the README), then rebuild the site.", "켜려면 <code>config.toml</code>의 <code>[extra] google_client_id</code>에 OAuth 클라이언트 ID를 넣고(README 참고) 사이트를 다시 빌드하십시오.")}</p>
        </div>`;
      return;
    }
    const a = sync.account;
    const { status } = sync.status;
    if (!a) {
      panel.innerHTML = `
        <div class="signin-card">
          <div>
            <p class="big">${t("Keep your notes in your own Google Drive", "노트를 내 Google 드라이브에 보관하세요")}</p>
            <ul class="ticks">
              <li>${t("Your notes, progress and settings follow you to every device.", "노트와 진행 상황, 설정이 모든 기기에서 함께합니다.")}</li>
              <li>${t("They are stored in a <strong>Inductive Notes</strong> folder in <em>your</em> Drive, never on this site's server.", "<em>내</em> 드라이브의 <strong>Inductive Notes</strong> 폴더에 저장되며, 이 사이트의 서버에는 저장되지 않습니다.")}</li>
              <li>${t("The site can only see the files it creates, nothing else in your Drive.", "이 사이트는 자신이 만든 파일만 볼 수 있고, 드라이브의 다른 파일은 볼 수 없습니다.")}</li>
              <li><a href="${document.querySelector(".brand").getAttribute("href")}privacy/">${t("Privacy policy", "개인정보 처리방침")}</a></li>
            </ul>
          </div>
          <button type="button" class="google-btn" data-act="signin">${sync.googleIcon}<span>${t("Sign in with Google", "Google로 로그인")}</span></button>
        </div>
        <p class="sync-line" data-status="${status}">${esc(sync.statusLine())}</p>`;
      return;
    }
    panel.innerHTML = `
      <div class="who-card">
        ${sync.avatar(a, "avatar xl")}
        <div class="who-text">
          <strong>${esc(a.name)}</strong>
          <span>${esc(a.email)}</span>
          <p class="sync-line" data-status="${status}">${esc(sync.statusLine())}</p>
        </div>
      </div>
      <div class="actions">
        ${status === "reconnect" ? `<button type="button" class="primary" data-act="signin">${t("Reconnect Google Drive", "Google 드라이브 다시 연결")}</button>` : `<button type="button" data-act="sync">${t("Sync now", "지금 동기화")}</button>`}
        <a class="button" href="${esc(sync.folderUrl())}" target="_blank" rel="noopener">${t("Open the folder in Google Drive", "Google 드라이브에서 폴더 열기")} ↗</a>
      </div>
      <label class="check">
        <input type="checkbox" data-act="md" ${data.settings().driveMarkdown ? "checked" : ""}>
        <span>${t("Also keep a readable copy of each study's notes in Drive, as a Markdown file you can open anywhere.", "각 공부의 노트를 어디서나 열 수 있는 Markdown 파일로도 드라이브에 보관합니다.")}</span>
      </label>
      <div class="actions signout">
        <button type="button" data-act="signout">${t("Sign out", "로그아웃")}</button>
        <button type="button" data-act="signout-forget" class="danger">${t("Sign out and remove notes from this browser", "로그아웃하고 이 브라우저에서 노트 지우기")}</button>
      </div>
      <p class="hint">${t("Signing out keeps everything in Google Drive. Use the second button on a shared or public computer.", "로그아웃해도 Google 드라이브의 내용은 그대로 남습니다. 여러 사람이 쓰는 컴퓨터에서는 두 번째 버튼을 쓰십시오.")}</p>`;
  }

  panel.addEventListener("click", (e) => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "signin") sync.signIn();
    else if (act === "sync") sync.syncNow();
    else if (act === "signout") sync.signOut();
    else if (act === "signout-forget") sync.signOut({ forget: true });
  });
  panel.addEventListener("change", (e) => {
    if (e.target.dataset.act === "md") data.setSetting("driveMarkdown", e.target.checked);
  });

  // ---- Data ----------------------------------------------------------------

  function counts() {
    let notes = 0, studies = 0;
    for (const qs of Object.values(data.allNotes())) {
      const n = Object.values(qs).filter((l) => (l.v || "").trim()).length;
      notes += n;
      if (n) studies++;
    }
    return { notes, studies };
  }
  function renderSummary() {
    const { notes, studies } = counts();
    $("#data-summary").textContent = notes
      ? t(`You have ${notes} note${notes === 1 ? "" : "s"} across ${studies} stud${studies === 1 ? "y" : "ies"}.`, `공부 ${studies}과에 노트 ${notes}개가 있습니다.`)
      : t("You haven't written any notes yet.", "아직 쓴 노트가 없습니다.");
  }

  const message = (m) => { $("#data-message").textContent = m; };
  const download = (name, text, type) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const stamp = () => new Date().toISOString().slice(0, 10);

  $("#export-json").addEventListener("click", () => download("bible-study-backup-" + stamp() + ".json", data.exportJSON(), "application/json"));

  $("#export-md").addEventListener("click", async () => {
    let titles = {};
    try {
      const res = await fetch(document.querySelector(".brand").href + "search_index.en.json");
      for (const d of await res.json()) titles[new URL(d.url).pathname.replace(/^\/|\/$/g, "")] = d.title;
    } catch {}
    let md = "# Bible Study notes\n\n_Exported " + stamp() + "_\n";
    for (const key of Object.keys(data.allNotes()).sort()) {
      const notes = data.notes(key);
      if (!Object.keys(notes).length) continue;
      md += "\n---\n\n# " + (titles[key] || key) + "\n\n`" + key + "`" + (data.done(key) ? " · complete" : "") + "\n";
      const order = Object.keys(notes).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      for (const q of order) md += "\n## " + q + "\n\n" + notes[q].trim() + "\n";
    }
    download("bible-study-notes-" + stamp() + ".md", md, "text/markdown");
  });

  $("#import-json").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      data.importJSON(await file.text());
      message(t("Backup restored and merged with your notes (newest version of each note kept).", "백업을 복원해 지금 노트와 합쳤습니다 (노트마다 가장 최근 것을 남김)."));
    } catch (err) {
      message(t("That file couldn't be read as a Bible Study backup.", "이 파일은 성경공부 백업으로 읽을 수 없습니다."));
    }
    e.target.value = "";
  });

  $("#reset-settings").addEventListener("click", () => { data.resetSettings(); message(t("Settings reset to defaults.", "설정을 기본값으로 되돌렸습니다.")); });

  $("#clear-local").addEventListener("click", () => {
    $("#clear-warning").textContent = sync.account
      ? t("You will be signed out; your copy in Google Drive is kept and comes back when you sign in again.", "로그아웃됩니다. Google 드라이브의 사본은 남아 있다가 다시 로그인하면 돌아옵니다.")
      : t("You are not signed in, so anything not exported will be lost.", "로그인하지 않았으므로 내보내지 않은 내용은 사라집니다.");
    $("#clear-confirm").hidden = false;
  });
  $("#clear-no").addEventListener("click", () => ($("#clear-confirm").hidden = true));
  $("#clear-yes").addEventListener("click", () => {
    if (sync.account) sync.signOut({ forget: true });
    else data.clearLocal();
    $("#clear-confirm").hidden = true;
    message(t("Removed from this browser.", "이 브라우저에서 지웠습니다."));
  });

  // ---- Start ---------------------------------------------------------------

  render();
  renderAccount();
  on("change", render);
  on("status", renderAccount);
  document.addEventListener("uichange", () => { fillThemes(); fillGrid(); render(); renderAccount(); });
  setInterval(() => sync.status.status === "synced" && renderAccount(), 30_000);
})();
