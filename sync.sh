#!/bin/sh
# Pull the latest study materials into the site.
# One line per series: import <source folder> <book>/<series>
set -e
cd "$(dirname "$0")"

import() {
  cargo run -q --release --manifest-path tools/import/Cargo.toml -- "$@"
}

# Mark Yang's study materials (organized copy, English + Korean, with messages)
# Where the organized source materials live (set MY to override).
MY="${MY:-/Volumes/Matthew_8TB/Mark Yang's Bible Study materials - Organized}"
import "$MY/Old Testament/01 Genesis/Study" genesis/book-study
import "$MY/Old Testament/02 Exodus/Study" exodus/book-study
import "$MY/Old Testament/03 Leviticus/Study" leviticus/book-study
import "$MY/Old Testament/04 Numbers/Study" numbers/book-study
import "$MY/Old Testament/05 Deuteronomy/Study" deuteronomy/book-study
import "$MY/Old Testament/06 Joshua/Study" joshua/book-study
import "$MY/Old Testament/07 Judges/Study" judges/book-study
import "$MY/Old Testament/08 Ruth/Study" ruth/book-study
import "$MY/Old Testament/09 1 Samuel/Study" 1-samuel/book-study
import "$MY/Old Testament/10 2 Samuel/Study" 2-samuel/book-study
import "$MY/Old Testament/11 1 Kings/Study" 1-kings/book-study
import "$MY/Old Testament/12 2 Kings/Study" 2-kings/book-study
import "$MY/Old Testament/13 1 Chronicles/Study" 1-chronicles/book-study
import "$MY/Old Testament/14 2 Chronicles/Study" 2-chronicles/book-study
import "$MY/Old Testament/15 Ezra/Study" ezra/book-study
import "$MY/Old Testament/16 Nehemiah/Study" nehemiah/book-study
import "$MY/Old Testament/17 Esther/Study" esther/book-study
import "$MY/Old Testament/18 Job/Study" job/book-study
import "$MY/Old Testament/19 Psalms/Study" psalms/book-study
import "$MY/Old Testament/20 Proverbs/Study" proverbs/book-study
import "$MY/Old Testament/21 Ecclesiastes/Study" ecclesiastes/book-study
import "$MY/Old Testament/22 Song of Songs/Study" song-of-songs/book-study
import "$MY/Old Testament/23 Isaiah/Study" isaiah/book-study
import "$MY/Old Testament/24 Jeremiah/Study" jeremiah/book-study
import "$MY/Old Testament/25 Lamentations/Study" lamentations/book-study
import "$MY/Old Testament/26 Ezekiel/Study" ezekiel/book-study
import "$MY/Old Testament/27 Daniel/Study" daniel/book-study
import "$MY/Old Testament/28 Hosea/Study" hosea/book-study
import "$MY/Old Testament/29 Joel/Study" joel/book-study
import "$MY/Old Testament/30 Amos/Study" amos/book-study
import "$MY/Old Testament/31 Obadiah/Study" obadiah/book-study
import "$MY/Old Testament/32 Jonah/Study" jonah/book-study
import "$MY/Old Testament/33 Micah/Study" micah/book-study
import "$MY/Old Testament/34 Nahum/Study" nahum/book-study
import "$MY/Old Testament/35 Habakkuk/Study" habakkuk/book-study
import "$MY/Old Testament/36 Zephaniah/Study" zephaniah/book-study
import "$MY/Old Testament/37 Haggai/Study" haggai/book-study
import "$MY/Old Testament/38 Zechariah/Study" zechariah/book-study
import "$MY/Old Testament/39 Malachi/Study" malachi/book-study
import "$MY/New Testament/40 Matthew/Study" matthew/book-study
import "$MY/New Testament/41 Mark/Study" mark/book-study
import "$MY/New Testament/42 Luke/Study" luke/book-study
import "$MY/New Testament/43 John/Study" john/book-study
import "$MY/New Testament/44 Acts/Study" acts/book-study
import "$MY/New Testament/45 Romans/Study" romans/book-study
import "$MY/New Testament/46 1 Corinthians/Study" 1-corinthians/book-study
import "$MY/New Testament/47 2 Corinthians/Study" 2-corinthians/book-study
import "$MY/New Testament/48 Galatians/Study" galatians/book-study
import "$MY/New Testament/49 Ephesians/Study" ephesians/book-study
import "$MY/New Testament/50 Philippians/Study" philippians/book-study
import "$MY/New Testament/51 Colossians/Study" colossians/book-study
import "$MY/New Testament/52 1 Thessalonians/Study" 1-thessalonians/book-study
import "$MY/New Testament/53 2 Thessalonians/Study" 2-thessalonians/book-study
import "$MY/New Testament/54 1 Timothy/Study" 1-timothy/book-study
import "$MY/New Testament/55 2 Timothy/Study" 2-timothy/book-study
import "$MY/New Testament/56 Titus/Study" titus/book-study
import "$MY/New Testament/57 Philemon/Study" philemon/book-study
import "$MY/New Testament/58 Hebrews/Study" hebrews/book-study
import "$MY/New Testament/59 James/Study" james/book-study
import "$MY/New Testament/60 1 Peter/Study" 1-peter/book-study
import "$MY/New Testament/61 2 Peter/Study" 2-peter/book-study
import "$MY/New Testament/62 1 John/Study" 1-john/book-study
import "$MY/New Testament/63 2 John/Study" 2-john/book-study
import "$MY/New Testament/64 3 John/Study" 3-john/book-study
import "$MY/New Testament/65 Jude/Study" jude/book-study
import "$MY/New Testament/66 Revelation/Study" revelation/book-study
