# INDUCTIVE: Bible Study

*INDUCTIVE: 귀납적 성경 공부*

An open-source Zola site for inductive Bible study, live at
**https://inductive-bible-study.pages.dev**: the passage on one side (Bible Gateway, or
개역개정 from the Korean Bible Society) and the study questions on the other, with a
notes box under each question. English and Korean.

## Open source and license

The whole site is public for transparency: the code, the study text as published, and
its history. The code is under the [MIT License](LICENSE). The study questions and
messages (`content/`, `messages/`) are **not** covered by that license; they remain the
work of their credited writers (most by Dr. Mark Yang, edited by Dr. Matthew Son) and are
shared with credit for personal and group Bible study.

Readers' notes never reach this repository or any server: they stay in the reader's
browser and, if they sign in, in their own Google Drive (`drive.file` scope only). See
the site's Privacy page and `static/core.js`.

## Use

```sh
./sync.sh                 # pull the latest .md notes from Google Drive into content/
zola serve --port 1122    # http://127.0.0.1:1122
```

## How it's organized

The studies are Dr. Mark Yang's (UBF) materials, English and Korean, with messages.
Everything is filed **Book → Series → Study**:

```
content/
  genesis/_index.md                      book page (intro text goes here)
  genesis/book-study/_index.md           series (collection, year, status)
  genesis/book-study/01-god-created-the-heavens-and-the-earth.md   one study (generated)
messages/genesis/book-study/...          messages, English and Korean (generated)
books.toml                               the 66 books for the home-page bookshelf
hymns.toml                               hymn links per study
```

- The home page is a mahogany bookcase of all 66 books (thickness follows `c`, the
  chapter count in `books.toml`); a book is bound in full leather, with a ribbon, once its
  folder exists. Below it: series marked `status = "current"` and a search over every
  study and your own notes.
- Study pages have a book list on the left (toggle with the button in the top bar or the
  `B` key): every book, and for books with studies each sheet by number and passage.
- `content/about.md` is the About page; fill in the authors' `bio`, `photo` and `links`
  in its front matter.
- The study files in Google Drive are the source. Edit them there, then run `./sync.sh`;
  the generated study pages are overwritten each time. Book and series `_index.md`
  files are created once and then left for hand editing.

## Adding a series

Add a line to `sync.sh`:

```sh
import "$DRIVE/<book folder>/<series folder>/Personal_Notes" <book>/<series>
```

`<book>` is the book's `s` name from `books.toml` (e.g. `romans`, `1-john`). Run
`./sync.sh`, then fill in the new `_index.md` files (title, collection, year, status).

## Settings and themes

`/settings/` holds every preference: theme (8 themes, including "Match my device"), text and
heading fonts, study/notes text size, line spacing, Bible position (left or right), Bible
text size and pane width, and the default translation. On a study page, the **Aa** button
next to Export changes the sizes and theme without leaving the page, and the edge of the
Bible pane can be dragged.

Themes are colour sets in `static/style.css` (`[data-theme="…"]`); their names and the
font list are in `static/prefs.js`, which runs in `<head>` so the page never flashes the
wrong theme.

## Notes and Google Drive sync

Notes, progress ("Mark this study complete") and settings are kept in the browser
(localStorage, key `bible-study:data`) and, once the reader signs in with Google, synced
to a **Inductive Notes** folder in *their own* Google Drive:

- `bible-study-notes.json` holds everything. Each value carries the time it was changed,
  so copies from different devices merge note by note, newest wins.
- With "readable copy" on (Settings → Account), each study also gets a Markdown file,
  e.g. `Genesis – 01 God Created the Heavens and the Earth.md`.

There is no server: the browser talks to Google directly (`static/core.js`). The only
permission asked for is `drive.file`, which lets the site see just the files it created.
Google's browser sign-in gives a one-hour token with no refresh, so after an hour the
avatar shows a red dot and **Reconnect Google Drive**. Notes keep saving locally and sync
on reconnect.

### Google Cloud setup

- Project **Bible Study** (`bible-study-516720`), Google Auth Platform, External audience.
- OAuth client "Bible Study site" (Web application). Its ID is `google_client_id` in
  `config.toml`. Authorized JavaScript origins: `http://127.0.0.1:1122`,
  `http://localhost:1122`. **When the site is deployed, add its address there too.**
- The app is in **Testing** mode: only accounts listed under Audience → Test users can
  sign in (up to 100). Add family members there, or publish the app (Audience → Publish
  app). With only `drive.file` it needs no Google verification, but until it is verified
  readers see an "unverified app" notice.

To use a different Google project, create a Web OAuth client with the site's origins,
enable the Google Drive API, and put the client ID in `config.toml`. Leave it empty to
keep notes in the browser only.

## Publishing (Cloudflare Pages)

The site is built and served by Cloudflare Pages from this repository; every push to
`main` publishes a new version.

- Framework preset: **Zola** (or none)
- Build command: `zola build --base-url "${SITE_URL:-$CF_PAGES_URL}"`
- Build output directory: `public`
- Environment variables: `ZOLA_VERSION` = `0.23.6`, `SITE_URL` = the site's address
  (e.g. `https://inductive-bible.pages.dev`, or a custom domain)

`base_url` in `config.toml` stays the local address for `zola serve`; the build command
replaces it. When the address changes, update `SITE_URL` and add the new address to the
Google OAuth client's "Authorized JavaScript origins".
