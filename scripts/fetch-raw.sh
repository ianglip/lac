#!/usr/bin/env bash
# Download the open datasets lac's seed data is built from into data/raw
# (gitignored). Re-runnable: files already present are kept unless --force.
#   bash scripts/fetch-raw.sh [--force]
# Then: npx tsx scripts/enrich.ts && npx tsx scripts/seed-sql.ts
set -euo pipefail
cd "$(dirname "$0")/.."
RAW=data/raw
mkdir -p "$RAW"
FORCE=${1:-}
UA="lac/2 (personal study app; data ingest)"

get() { # url dest
  if [[ -s "$RAW/$2" && "$FORCE" != "--force" ]]; then echo "have  $2"; return; fi
  echo "fetch $2"
  curl -fL --retry 3 --retry-delay 5 -sS -A "$UA" "$1" -o "$RAW/$2.part"
  mv "$RAW/$2.part" "$RAW/$2"
}

# CC-CEDICT (CC BY-SA 4.0): readings, Taiwan pr., simplified forms.
get "https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz" cedict.txt.gz
[[ -s $RAW/cedict.txt && "$FORCE" != "--force" ]] || gunzip -kc "$RAW/cedict.txt.gz" > "$RAW/cedict.txt"

# Unicode (Unicode License v3): Kangxi radical + strokes per character, the 214 radicals.
get "https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip" Unihan.zip
[[ -s $RAW/Unihan_IRGSources.txt && "$FORCE" != "--force" ]] || unzip -oq "$RAW/Unihan.zip" Unihan_IRGSources.txt Unihan_Readings.txt -d "$RAW"
get "https://www.unicode.org/Public/UCD/latest/ucd/CJKRadicals.txt" CJKRadicals.txt

# Wikipedia Kangxi radical table (CC BY-SA 4.0): curated variants, meaning, pinyin.
get "https://en.wikipedia.org/w/index.php?title=Kangxi_radicals&action=raw" kangxi-radicals.wiki

# Dong Chinese dictionary (CC BY-SA 4.0): component roles, etymology hints and
# the index of attested ancient forms (Academia Sinica images, CC0). ~170 MB.
DONG=$(curl -fsS -A "$UA" "https://www.dong-chinese.com/api/dictionary/dumps" | grep -oE 'https://data\.dong-chinese\.com/dictionary/dong-chinese-dictionary-[0-9-]+\.jsonl' | sort | tail -1 || true)
get "${DONG:-https://data.dong-chinese.com/dictionary/dong-chinese-dictionary-2026-12-02.jsonl}" dong.jsonl

# OpenCC (Apache-2.0): simplified → traditional, Taiwan-standard variants.
get "https://raw.githubusercontent.com/BYVoid/OpenCC/master/data/dictionary/STCharacters.txt" STCharacters.txt
get "https://raw.githubusercontent.com/BYVoid/OpenCC/master/data/dictionary/TWVariants.txt" TWVariants.txt

# 简化字总表 (1986), public domain: the systematic component simplifications (table 2).
get "https://zh.wikisource.org/wiki/%E7%AE%80%E5%8C%96%E5%AD%97%E6%80%BB%E8%A1%A8%EF%BC%881986%E5%B9%B4%E7%89%88%EF%BC%89?action=raw" jianhuazi.wiki

# TBCL 語法點表 (Taiwan Benchmarks for the Chinese Language, CC BY): the official
# leveled grammar points with Traditional example sentences.
get "https://coct.naer.edu.tw/file/files/%E8%87%BA%E7%81%A3%E8%8F%AF%E8%AA%9E%E6%96%87%E8%83%BD%E5%8A%9B%E5%9F%BA%E6%BA%96%E8%AA%9E%E6%B3%95%E9%BB%9E%E8%A1%A8_112-01-04(1).xlsx?download=true" tbcl-grammar.xlsx

# TBCL 華語文詞表 (CC BY): Taiwan's official leveled word list (14k words, zhuyin + pinyin),
# and the NAER general word-frequency table that orders words inside a level.
get "https://coct.naer.edu.tw/file/files/TBCL%E8%8F%AF%E8%AA%9E%E6%96%87%E8%A9%9E%E8%A1%A82026%E4%BF%AE%E8%A8%82%E7%89%88(%E5%90%AB%E4%B8%BB%E8%A9%9E%E8%A1%A8%E8%88%87%E9%99%84%E9%8C%84)_1130.xlsx?download=true" tbcl-words.xlsx
get "https://coct.naer.edu.tw/file/files/%E9%80%9A%E7%94%A8%E8%A9%9E%E9%A0%BB%E8%A1%A8%20-%20%E5%AE%9A%E7%A8%BF1141208.xlsx?download=true" tbcl-freq.xlsx

echo "done — $(du -sh "$RAW" | cut -f1) in $RAW"
