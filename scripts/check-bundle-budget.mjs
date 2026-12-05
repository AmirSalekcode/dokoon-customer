// KAN-175 (D-159): initial-JS budget for a built app (the site: ≤ 170 KB gzip).
//   node scripts/check-bundle-budget.mjs dist-site --html site.html --budget-kb 170 --forbid assets/Panel
// "Initial JS" = the HTML's module entry script + its modulepreloads + every chunk they import
// statically (followed recursively). Dynamic import("…") chunks are lazy and never counted.
// Exit 1 when the gzip total is over budget, when an initial chunk starts with a --forbid prefix
// (e.g. panel code in the customer's first load), or when the build/entry is missing.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export const SITE_BUDGET_KB = 170;

const ENTRY = /<script\b[^>]*\btype="module"[^>]*\bsrc="\/?([^"]+\.js)"/g;
const PRELOAD = /<link\b[^>]*\brel="modulepreload"[^>]*\bhref="\/?([^"]+\.js)"/g;
// Static `import … from"./x.js"` / `export … from"./x.js"` / bare `import"./x.js"`; not `import("./x.js")`.
const STATIC_IMPORT = /(?:\bfrom\s*|\bimport\s*)["'](\.{1,2}\/[^"']+\.js)["']/g;

/** Build-relative paths (posix) of every chunk loaded before any lazy route. */
export function initialChunks(dir, htmlFile) {
  const html = readFileSync(path.join(dir, htmlFile), 'utf8');
  const queue = [...html.matchAll(ENTRY), ...html.matchAll(PRELOAD)].map((m) => m[1]);
  const seen = new Set();
  while (queue.length) {
    const rel = queue.shift();
    if (seen.has(rel)) continue;
    seen.add(rel);
    const file = path.join(dir, rel);
    if (!existsSync(file)) throw new Error(`initial chunk not found: ${rel}`);
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(STATIC_IMPORT)) {
      queue.push(path.posix.normalize(path.posix.join(path.posix.dirname(rel), m[1])));
    }
  }
  return [...seen];
}

/** Raw and gzip (level 9) size of every initial chunk, largest first. */
export function measure(dir, htmlFile) {
  const chunks = initialChunks(dir, htmlFile)
    .map((file) => {
      const buf = readFileSync(path.join(dir, file));
      return { file, raw: buf.length, gzip: gzipSync(buf, { level: 9 }).length };
    })
    .sort((a, b) => b.gzip - a.gzip);
  return { chunks, totalGzip: chunks.reduce((s, c) => s + c.gzip, 0) };
}

const kb = (n) => (n / 1024).toFixed(1);

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : fallback;
  };
  const dir = args[0];
  const htmlFile = opt('--html', 'index.html');
  const budgetKb = Number(opt('--budget-kb', String(SITE_BUDGET_KB)));
  const forbid = opt('--forbid');
  if (!dir || !existsSync(path.join(dir, htmlFile))) {
    console.error(`check-bundle-budget: ${path.join(dir ?? '(none)', htmlFile)} not found — build first.`);
    process.exit(1);
  }
  let result;
  try {
    result = measure(dir, htmlFile);
  } catch (e) {
    console.error(`check-bundle-budget: ${e.message}`);
    process.exit(1);
  }
  const { chunks, totalGzip } = result;
  if (!chunks.length) {
    console.error(`check-bundle-budget: no module entry script in ${htmlFile}.`);
    process.exit(1);
  }
  console.log(`Initial JS of ${path.join(dir, htmlFile)} (gzip -9):`);
  for (const c of chunks) console.log(`  ${kb(c.gzip).padStart(7)} KB  (raw ${kb(c.raw)} KB)  ${c.file}`);
  console.log(`  ${kb(totalGzip).padStart(7)} KB  total, budget ${budgetKb} KB`);
  let failed = false;
  if (totalGzip > budgetKb * 1024) {
    console.error(
      `check-bundle-budget FAILED: initial JS ${kb(totalGzip)} KB gzip is over budget (${budgetKb} KB).`,
    );
    failed = true;
  }
  const bad = forbid ? chunks.filter((c) => c.file.startsWith(forbid)) : [];
  for (const c of bad) {
    console.error(
      `check-bundle-budget FAILED: ${c.file} is in the initial load (forbidden prefix ${forbid}).`,
    );
    failed = true;
  }
  if (failed) process.exit(1);
  console.log('check-bundle-budget: OK');
}
