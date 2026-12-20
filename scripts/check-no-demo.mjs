// KAN-128: design sample data (src/site/config/demoData.ts) must never reach the production site build.
//   node scripts/check-no-demo.mjs dist-site                 → exit 1 if any marker is found
//   node scripts/check-no-demo.mjs dist-admin --set=admin   → the admin panel's demo accounts (KAN-238)
//   node scripts/check-no-demo.mjs dist-site --expect-demo   → exit 1 if none is found (a mock build must have them)
// Every marker must appear in demoData.ts (src/site/config/demo.test.ts), so the check can never go vacuous.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEMO_MARKERS = [
  '09130000001',
  '۰۹۱۳۰۰۰۰۰۰۱',
  'ورود نمونه',
  'حساب آزمایشی رستوران‌دار',
  'فقط برای بررسی طراحی',
  'آدرس نمونه',
  '۰۳۱-۰۰۰۰۰۰۰۰',
  '+983100000000',
  'جای نماد',
];

/** Admin panel (KAN-238): the demo accounts and the mock-session cookie live only in src/admin/mocks. */
export const ADMIN_DEMO_MARKERS = [
  'Dokoon@1405',
  'founder@dokoon.app',
  'shahreza@dokoon.app',
  'dk_mock_admin',
  'نماینده‌ی شهرضا',
];

const TEXT = /\.(html|js|mjs|css|json|webmanifest|txt|svg|map)$/;

/** The marker as a minifier may print it: every non-ASCII character as a \uXXXX escape. */
const escaped = (s) =>
  s.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** Every (file, marker) pair where the marker appears raw or escaped. */
export function findDemoMarkers(files, markers = DEMO_MARKERS) {
  return files.flatMap(({ file, text }) =>
    markers
      .filter((m) => text.includes(m) || text.toLowerCase().includes(escaped(m).toLowerCase()))
      .map((marker) => ({ file, marker })),
  );
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = path.join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const args = process.argv.slice(2);
  const expectDemo = args.includes('--expect-demo');
  const markers = args.includes('--set=admin') ? ADMIN_DEMO_MARKERS : DEMO_MARKERS;
  const dir = args.find((a) => !a.startsWith('--'));
  if (!dir || !existsSync(dir)) {
    console.error(`check-no-demo: build folder not found: ${dir ?? '(none given)'}`);
    process.exit(1);
  }
  const files = walk(dir)
    .filter((f) => TEXT.test(f))
    .map((f) => ({ file: path.relative(dir, f), text: readFileSync(f, 'utf8') }));
  const hits = findDemoMarkers(files, markers);
  if (expectDemo) {
    if (!hits.length) {
      console.error(`check-no-demo: expected design sample data in the demo build ${dir}, found none.`);
      process.exit(1);
    }
    console.log(`check-no-demo: demo build ${dir} carries sample data (${hits.length} hits), as expected.`);
  } else {
    if (hits.length) {
      console.error(`check-no-demo FAILED: design sample data in ${dir}:`);
      for (const h of hits) console.error(`  ${h.file}: ${h.marker}`);
      process.exit(1);
    }
    console.log(`check-no-demo: OK, no design sample data in ${dir} (${files.length} files).`);
  }
}
