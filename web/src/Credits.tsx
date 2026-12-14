// Credits: every dataset the app is built from, with its licence. The CC BY and
// CC BY-SA licences require this attribution to stay visible in the app.
type Source = { name: string; what: string; licence: string; href: string };

const SOURCES: Source[] = [
  {
    name: "TOCFL vocabulary list",
    what: "The original word list and its bands",
    licence: "Steering Committee for the Test Of Proficiency – Huayu",
    href: "https://tocfl.edu.tw/",
  },
  {
    name: "CC-CEDICT",
    what: "Meanings, readings and simplified forms",
    licence: "CC BY-SA 4.0",
    href: "https://cc-cedict.org/wiki/",
  },
  {
    name: "TBCL — Taiwan Benchmarks for the Chinese Language (NAER)",
    what: "Word list with Taiwan readings, word frequency, grammar points and their examples",
    licence: "CC BY 4.0 · National Academy for Educational Research",
    href: "https://coct.naer.edu.tw/",
  },
  {
    name: "Dong Chinese dictionary",
    what: "Etymology, component roles (meaning / sound) and the index of ancient forms",
    licence: "CC BY-SA 4.0",
    href: "https://www.dong-chinese.com/",
  },
  {
    name: "Academia Sinica 小學堂",
    what: "Images of oracle-bone, bronze, seal and clerical forms",
    licence: "CC0",
    href: "https://xiaoxue.iis.sinica.edu.tw/",
  },
  {
    name: "Unihan database and CJKRadicals.txt",
    what: "Radical and stroke count of every character; Taiwan readings",
    licence: "Unicode License v3",
    href: "https://www.unicode.org/charts/unihan.html",
  },
  {
    name: "Wikipedia: Kangxi radicals",
    what: "The 214 radicals, their variants, names and meanings",
    licence: "CC BY-SA 4.0",
    href: "https://en.wikipedia.org/wiki/Kangxi_radical",
  },
  {
    name: "OpenCC",
    what: "Simplified → traditional character mappings, Taiwan forms",
    licence: "Apache-2.0",
    href: "https://github.com/BYVoid/OpenCC",
  },
  {
    name: "简化字总表 (1986)",
    what: "The systematic simplified component conversions",
    licence: "Public domain",
    href: "https://zh.wikisource.org/wiki/简化字总表",
  },
  {
    name: "cjkvi-ids",
    what: "How characters decompose into components",
    licence: "GPL-2.0 (data)",
    href: "https://github.com/cjkvi/cjkvi-ids",
  },
  {
    name: "hanzi-writer-data",
    what: "Stroke order and stroke shapes",
    licence: "Arphic Public License",
    href: "https://github.com/chanind/hanzi-writer-data",
  },
];

export function Credits({ onExit }: { onExit: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 pb-16 pt-4">
      <div className="mb-6 flex items-center gap-3">
        <button onClick={onExit} className="text-2xl text-muted" aria-label="Back">
          ←
        </button>
        <h1 className="text-2xl font-extrabold">Credits</h1>
      </div>
      <p className="mb-6 text-sm text-muted">
        Everything in lac comes from open data. Meanings shared under CC BY-SA stay under that licence; the authored
        lessons and drills are built from these sources by deterministic code. Audio is your device’s own voice.
      </p>
      <ul className="space-y-3">
        {SOURCES.map((s) => (
          <li key={s.name} className="rounded-2xl border-2 border-line bg-panel px-4 py-3">
            <a href={s.href} target="_blank" rel="noreferrer" className="font-extrabold underline-offset-2 hover:underline">
              {s.name}
            </a>
            <div className="text-sm">{s.what}</div>
            <div className="text-xs text-muted">{s.licence}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
