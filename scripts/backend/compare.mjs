// Compares our four contracts with the running backend's OpenAPI document (its Scalar JSON).
//   node scripts/backend/compare.mjs http://127.0.0.1:8090/openapi/v1.json [--fields]
// Prints operations the backend lacks, operations we do not use, and (with --fields) response and request
// fields that differ. Report only: it never fails a build.
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const [source, ...flags] = process.argv.slice(2);
const withFields = flags.includes('--fields');
const back = JSON.parse(
  source.startsWith('http') ? await (await fetch(source)).text() : readFileSync(source, 'utf8'),
);
const CONTRACTS = {
  customer: 'contract/dokoon-openapi.yaml',
  restaurant: 'restaurant/dokoon-restaurant-openapi.yaml',
  courier: 'courier/dokoon-courier-openapi.yaml',
  admin: 'contract/dokoon-admin-openapi.yaml',
};
const VERBS = ['get', 'post', 'put', 'patch', 'delete'];
const norm = (p) =>
  p
    .replace(/^\/v1(?=\/)/, '')
    .replace(/\{[^}]+\}/g, '{}')
    .replace(/\/$/, '');
const ops = (doc) =>
  new Map(
    Object.entries(doc.paths ?? {}).flatMap(([p, item]) =>
      VERBS.filter((v) => item[v]).map((v) => [`${v.toUpperCase()} ${norm(p)}`, item[v]]),
    ),
  );
const deref = (doc, s) => {
  for (let i = 0; s?.$ref && i < 9; i++)
    s = s.$ref
      .slice(2)
      .split('/')
      .reduce((o, k) => o?.[k], doc);
  return s;
};
/** Flat `a.b[].c` field names of a schema, three levels deep. */
function fields(doc, schema, prefix = '', depth = 0, out = new Set()) {
  const s = deref(doc, schema);
  if (!s || depth > 3) return out;
  for (const part of [...(s.allOf ?? []), ...(s.oneOf ?? []), ...(s.anyOf ?? [])])
    fields(doc, part, prefix, depth, out);
  if (s.items) fields(doc, s.items, `${prefix}[]`, depth + 1, out);
  for (const [k, v] of Object.entries(s.properties ?? {})) {
    const name = prefix ? `${prefix}.${k}` : k;
    out.add(name);
    fields(doc, v, name, depth + 1, out);
  }
  return out;
}
const json = (doc, holder) => deref(doc, holder)?.content?.['application/json']?.schema;
const okBody = (doc, op) => {
  const code = Object.keys(op.responses ?? {}).find((c) => /^2/.test(c) && json(doc, op.responses[c]));
  return code && json(doc, op.responses[code]);
};
const backOps = ops(back);
const used = new Set();
for (const [name, file] of Object.entries(CONTRACTS)) {
  const doc = parse(readFileSync(file, 'utf8'));
  const mine = ops(doc);
  const missing = [...mine.keys()].filter((k) => !backOps.has(k));
  console.log(`\n# ${name}: ${mine.size} operations, ${missing.length} not in the backend`);
  missing.forEach((k) => console.log(`  - ${k}`));
  for (const [k, op] of mine) {
    if (!backOps.has(k)) continue;
    used.add(k);
    if (!withFields) continue;
    const other = backOps.get(k);
    const show = (label, a, b) => {
      if (!a || !b) return;
      const [x, y] = [fields(doc, a), fields(back, b)];
      if (!x.size || !y.size) return;
      const gone = [...x].filter((f) => !y.has(f));
      const extra = [...y].filter((f) => !x.has(f));
      if (gone.length) console.log(`  ${k} ${label} lacks: ${gone.join(', ')}`);
      if (extra.length && flags.includes('--extra')) console.log(`  ${k} ${label} adds: ${extra.join(', ')}`);
    };
    show('response', okBody(doc, op), okBody(back, other));
    show('request', json(doc, op.requestBody), json(back, other.requestBody));
  }
}
const unused = [...backOps.keys()].filter((k) => !used.has(k));
console.log(`\n# backend: ${backOps.size} operations, ${unused.length} not in our contracts`);
unused.forEach((k) => console.log(`  + ${k}`));
