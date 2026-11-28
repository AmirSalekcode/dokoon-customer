// Capacitor needs an index.html entry in its webDir; the courier shell is courier.html (D-125).
// Copies dist-courier/courier.html → dist-courier/index.html before `cap sync` (KAN-103). Web hosting is
// unaffected: the courier image serves courier.html and builds its own dist-courier.
import { copyFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist-courier');
const shell = path.join(dist, 'courier.html');
if (!existsSync(shell)) {
  console.error(
    'dist-courier/courier.html not found: run `npm run build:courier` (or build:courier:mock) first',
  );
  process.exit(1);
}
copyFileSync(shell, path.join(dist, 'index.html'));
console.log('dist-courier/index.html ← courier.html');
