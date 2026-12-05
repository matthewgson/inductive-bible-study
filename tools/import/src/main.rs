//! Turns the study .md files kept in Google Drive into Zola pages.
//!
//! Usage: `import <source-dir> <book>/<series>`, e.g. `import ... genesis/book-study`.
//!
//! Source files are named like `01 - 1 Pe 1.01-12 - A Living Hope - QUESTIONS.md`
//! (and `... - STUDY READ.md`). Each QUESTIONS file becomes
//! `content/<book>/<series>/01-a-living-hope.md`; a matching STUDY READ file is copied to
//! `studyread/<book>/<series>/01-a-living-hope.md` and shown as a second tab on that page.
//! The book and series `_index.md` files are created the first time and then left alone,
//! so their titles and descriptions can be edited by hand.
//!
//! Optional companions, matched by the same number and title:
//! - `... - MESSAGE.md`: the sermon, copied to `messages/<book>/<series>/<slug>.md` and
//!   shown as a "Message" tab.
//! - `... - QUESTIONS.ko.md` / `... - MESSAGE.ko.md`: Korean versions. Each question is
//!   written once under its "## Question N" heading with both languages inside
//!   `<div class="lang-en">` / `<div class="lang-ko">`, so notes stay keyed by the
//!   question number; the reader's language setting decides which one shows.

use std::collections::BTreeMap;
use std::error::Error;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Default)]
struct Study {
    number: u32,
    questions: Option<PathBuf>,
    questions_ko: Option<PathBuf>,
    message: Option<PathBuf>,
    message_ko: Option<PathBuf>,
    study_read: Option<PathBuf>,
}

/// The title, passage and key verse at the top of a source file, plus the rest of it.
struct Parsed {
    title: String,
    passage: Option<String>,
    key_verse: Option<String>,
    /// From an optional `**Author: ...**` header line; "none" means no credit. In a
    /// MESSAGE file it names the message's writer (extra.message_author).
    author: Option<String>,
    /// From an optional `**Question Map: 1,2; 3; 4,5,6**` header line: for each question, in
    /// order, the numbers of the earlier (version 1) questions it was made from. The site
    /// uses it to move readers' notes onto the merged questions.
    question_map: Option<Vec<Vec<u32>>>,
    body: String,
}

fn main() -> Result<(), Box<dyn Error>> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [src, series] = args.as_slice() else {
        eprintln!("usage: import <source-dir> <book>/<series>");
        std::process::exit(2);
    };
    let Some((book, series_slug)) = series.split_once('/') else {
        eprintln!("the target must look like <book>/<series>, e.g. genesis/book-study");
        std::process::exit(2);
    };

    let site = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let pages_dir = site.join("content").join(series);
    let reads_dir = site.join("studyread").join(series);
    let msgs_dir = site.join("messages").join(series);
    fs::create_dir_all(&pages_dir)?;
    fs::create_dir_all(&reads_dir)?;

    create_if_missing(
        &site.join("content").join(book).join("_index.md"),
        &format!("+++\ntitle = {}\ntemplate = \"book.html\"\n+++\n", toml_str(&title_from_slug(book))),
    )?;
    create_if_missing(
        &pages_dir.join("_index.md"),
        &format!(
            "+++\ntitle = {}\ntemplate = \"series.html\"\npage_template = \"study.html\"\nsort_by = \"weight\"\n\n[extra]\ncollection = \"\"\nyear = \"\"\nstatus = \"\"  # \"current\" shows it on the home page\n+++\n",
            toml_str(&title_from_slug(series_slug))
        ),
    )?;

    let mut studies: BTreeMap<String, Study> = BTreeMap::new();
    for entry in fs::read_dir(src)? {
        let path = entry?.path();
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else { continue };
        let Some(stem) = name.strip_suffix(".md") else { continue };
        let parts: Vec<&str> = stem.split(" - ").collect();
        if parts.len() < 4 {
            continue;
        }
        let Ok(number) = parts[0].trim().parse::<u32>() else { continue };
        let title = parts[2..parts.len() - 1].join(" - ");
        let slug = format!("{number:02}-{}", slugify(&title));
        let study = studies.entry(slug).or_default();
        study.number = number;
        match parts[parts.len() - 1].trim() {
            "QUESTIONS" => study.questions = Some(path),
            "QUESTIONS.ko" => study.questions_ko = Some(path),
            "MESSAGE" => study.message = Some(path),
            "MESSAGE.ko" => study.message_ko = Some(path),
            "STUDY READ" => study.study_read = Some(path),
            _ => {}
        }
    }

    for (slug, study) in &studies {
        let Some(questions) = &study.questions else {
            eprintln!("skipping {slug}: no QUESTIONS file");
            continue;
        };
        let mut parsed = parse(&fs::read_to_string(questions)?);
        let mut title_ko = None;
        if let Some(path) = &study.questions_ko {
            let ko = parse(&fs::read_to_string(path)?);
            parsed.body = merge_languages(&parsed.body, &ko.body);
            title_ko = Some(ko.title);
        }
        let mut message_paths = Vec::new();
        let mut message_author: Option<String> = None;
        for (path, suffix) in [(&study.message, ""), (&study.message_ko, ".ko")] {
            if let Some(path) = path {
                fs::create_dir_all(&msgs_dir)?;
                let m = parse(&fs::read_to_string(path)?);
                if message_author.is_none() {
                    message_author = m.author.clone().filter(|a| !a.is_empty());
                }
                let rel = format!("messages/{series}/{slug}{suffix}.md");
                fs::write(site.join(&rel), m.body)?;
                message_paths.push((suffix, rel));
            }
        }

        let study_read = match &study.study_read {
            Some(path) => {
                let read = parse(&fs::read_to_string(path)?);
                let rel = format!("studyread/{series}/{slug}.md");
                fs::write(site.join(&rel), read.body)?;
                Some(rel)
            }
            None => None,
        };

        let mut out = String::from("+++\n");
        out += "# Generated by tools/import from the Google Drive notes; edit those, then re-run ./sync.sh\n";
        out += &format!("title = {}\n", toml_str(&parsed.title));
        out += &format!("weight = {0}\n\n[extra]\nnumber = {0}\n", study.number);
        if let Some(p) = &parsed.passage {
            out += &format!("passage = {}\n", toml_str(p));
            // "1 Peter 1:1-12" -> "1 Peter", so a key verse like "1:3" can be looked up.
            if let Some((book, _)) = p.rsplit_once(' ') {
                out += &format!("book = {}\n", toml_str(book));
            }
        }
        if let Some(k) = &parsed.key_verse {
            out += &format!("key_verse = {}\n", toml_str(k));
        }
        if let Some(r) = &study_read {
            out += &format!("study_read = {}\n", toml_str(r));
        }
        if let Some(a) = &parsed.author {
            out += &format!("author = {}\n", toml_str(a));
        }
        if let Some(map) = &parsed.question_map {
            let groups: Vec<String> = map.iter()
                .map(|g| format!("[{}]", g.iter().map(|n| n.to_string()).collect::<Vec<_>>().join(", ")))
                .collect();
            out += &format!("questions_version = 2\nquestion_map = [{}]\n", groups.join(", "));
        }
        if let Some(a) = &message_author {
            out += &format!("message_author = {}\n", toml_str(a));
        }
        if let Some(t) = &title_ko {
            out += &format!("title_ko = {}\n", toml_str(t));
        }
        for (suffix, rel) in &message_paths {
            let key = if suffix.is_empty() { "message" } else { "message_ko" };
            out += &format!("{key} = {}\n", toml_str(rel));
        }
        out += "+++\n\n";
        out += &parsed.body;
        fs::write(pages_dir.join(format!("{slug}.md")), out)?;
        let mut extras = Vec::new();
        if study_read.is_some() { extras.push("study read"); }
        if !message_paths.is_empty() { extras.push("message"); }
        if title_ko.is_some() { extras.push("korean"); }
        println!("{series}/{slug}{}", if extras.is_empty() { String::new() } else { format!("  (+ {})", extras.join(", ")) });
    }
    Ok(())
}

fn parse(text: &str) -> Parsed {
    let mut title = String::new();
    let mut passage = None;
    let mut key_verse = None;
    let mut author = None;
    let mut question_map = None;
    let mut lines = text.lines().peekable();

    // The header is the `# Title` line and the bold lines under it, up to the first
    // quote, rule or heading.
    while let Some(line) = lines.peek() {
        let t = line.trim();
        if t.starts_with('>') || t.starts_with("---") || t.starts_with("##") {
            break;
        }
        if let Some(h) = t.strip_prefix("# ") {
            title = h.trim().to_string();
        } else if let Some(bold) = t.strip_prefix("**").and_then(|b| b.strip_suffix("**")) {
            match bold.split_once(':') {
                Some((label, rest)) if label.starts_with("Key Verse") => {
                    key_verse = Some(rest.trim().to_string())
                }
                Some((label, rest)) if label.trim() == "Question Map" => {
                    question_map = Some(
                        rest.split(';')
                            .map(|g| g.split(',').filter_map(|n| n.trim().parse::<u32>().ok()).collect::<Vec<_>>())
                            .collect::<Vec<_>>(),
                    )
                }
                Some((label, rest)) if label.trim() == "Author" => {
                    let a = rest.trim();
                    author = Some(if a.eq_ignore_ascii_case("none") { String::new() } else { a.to_string() })
                }
                _ if passage.is_none() => passage = Some(bold.trim().to_string()),
                _ => break,
            }
        } else if !t.is_empty() {
            break;
        }
        lines.next();
    }

    let body = lines.map(format_verse).collect::<Vec<_>>().join("\n").trim_start().to_string() + "\n";
    Parsed { title: tidy_title(&title), passage, key_verse, author, question_map, body }
}

/// Splits a body into the part before the first "## Question" heading and one block per
/// question (heading line excluded, trailing rules and blank lines trimmed).
fn split_questions(body: &str) -> (String, Vec<(String, String)>) {
    let mut pre = String::new();
    let mut qs: Vec<(String, String)> = Vec::new();
    for line in body.lines() {
        if line.trim_start().starts_with("## Question") {
            qs.push((line.trim().to_string(), String::new()));
        } else if let Some((_, text)) = qs.last_mut() {
            text.push_str(line);
            text.push('\n');
        } else {
            pre.push_str(line);
            pre.push('\n');
        }
    }
    let tidy = |s: &str| {
        let mut lines: Vec<&str> = s.lines().collect();
        while lines.last().is_some_and(|l| l.trim().is_empty() || l.trim() == "---") {
            lines.pop();
        }
        lines.join("\n").trim_start_matches('\n').to_string()
    };
    (pre, qs.into_iter().map(|(h, t)| (h, tidy(&t))).collect())
}

/// Writes each English question with its Korean counterpart under one heading. Blank lines
/// around the div tags let the Markdown inside them render.
fn merge_languages(en: &str, ko: &str) -> String {
    let (pre, en_qs) = split_questions(en);
    let (_, ko_qs) = split_questions(ko);
    let mut out = pre;
    for (i, (heading, text)) in en_qs.iter().enumerate() {
        out += &format!("{heading}\n\n<div class=\"lang-en\" lang=\"en\">\n\n{text}\n\n</div>\n");
        if let Some((_, k)) = ko_qs.get(i) {
            out += &format!("<div class=\"lang-ko\" lang=\"ko\">\n\n{k}\n\n</div>\n");
        }
        if i + 1 < en_qs.len() {
            out += "\n---\n\n";
        }
    }
    out
}

/// Quoted verses ("> 2 elect according to ...") get a small verse number and a line
/// break, so each verse sits on its own line instead of running into one paragraph.
fn format_verse(line: &str) -> String {
    let Some(rest) = line.strip_prefix("> ") else { return line.to_string() };
    let digits = rest.chars().take_while(char::is_ascii_digit).count();
    if digits == 0 || !rest[digits..].starts_with(' ') {
        return line.to_string();
    }
    format!("> <sup>{}</sup>{}  ", &rest[..digits], &rest[digits..])
}

/// Some titles are typed in all caps; show those in title case.
fn tidy_title(title: &str) -> String {
    if title.chars().any(char::is_lowercase) {
        return title.to_string();
    }
    const SMALL: [&str; 9] = ["a", "an", "and", "as", "for", "in", "of", "the", "to"];
    title
        .split_whitespace()
        .enumerate()
        .map(|(i, word)| {
            let lower = word.to_lowercase();
            if i > 0 && SMALL.contains(&lower.as_str()) {
                return lower;
            }
            let mut chars = lower.chars();
            chars.next().map(|c| c.to_uppercase().chain(chars).collect()).unwrap_or_default()
        })
        .collect::<Vec<String>>()
        .join(" ")
}

fn create_if_missing(path: &Path, text: &str) -> std::io::Result<()> {
    if path.exists() {
        return Ok(());
    }
    println!("created {}", path.display());
    fs::write(path, text)
}

/// "1-peter" -> "1 Peter"; a starting point for hand-edited section titles.
fn title_from_slug(slug: &str) -> String {
    tidy_title(&slug.replace('-', " ").to_uppercase())
}

fn slugify(s: &str) -> String {
    let mut slug = String::new();
    for c in s.chars().filter(|c| !matches!(c, '\'' | '’')) {
        if c.is_ascii_alphanumeric() {
            slug.push(c.to_ascii_lowercase());
        } else if !slug.is_empty() && !slug.ends_with('-') {
            slug.push('-');
        }
    }
    slug.trim_end_matches('-').to_string()
}

fn toml_str(s: &str) -> String {
    format!("\"{}\"", s.replace('\\', "\\\\").replace('"', "\\\""))
}
