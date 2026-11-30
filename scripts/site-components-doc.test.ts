import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// KAN-133: docs/site-components.md maps every site prototype component to what the code uses.
const root = path.resolve(__dirname, '..');

describe('docs/site-components.md', () => {
  it('has a row with a decision for every prototype-site component', () => {
    const doc = readFileSync(path.join(root, 'docs/site-components.md'), 'utf8');
    const rows = new Map(
      doc
        .split('\n')
        .filter((line) => line.startsWith('| `'))
        .map((line) => {
          const cells = line.split('|').map((c) => c.trim());
          return [cells[1].replace(/`/g, ''), cells.slice(2, -1)] as const;
        }),
    );
    const prototypes = readdirSync(path.join(root, 'prototype-site'))
      .filter((f) => f.endsWith('.dc.html'))
      .map((f) => f.replace('.dc.html', ''));

    expect(prototypes.filter((name) => !rows.has(name))).toEqual([]);
    for (const [name, cells] of rows) expect(cells.every(Boolean), `empty cell: ${name}`).toBe(true);
  });
});
