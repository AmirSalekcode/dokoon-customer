/**
 * Test-side reader of the .xlsx files `src/lib/xlsx.ts` writes (stored ZIP entries, inline strings): unzips,
 * checks each entry's CRC and returns every sheet's name and cells with their type. Runs in vitest and in
 * Playwright (Node) alike: no DOM, no dependency.
 */
export interface ReadCell {
  ref: string;
  /** `n`: numeric cell; `s`: text cell. */
  type: 'n' | 's';
  value: number | string;
}
export interface ReadSheet {
  name: string;
  rtl: boolean;
  rows: ReadCell[][];
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (d: Uint8Array) => {
  let c = 0xffffffff;
  for (const b of d) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

export function unzipStored(bytes: Uint8Array): Map<string, string> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dec = new TextDecoder();
  const eocd = bytes.length - 22;
  if (v.getUint32(eocd, true) !== 0x06054b50) throw new Error('not a zip');
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('bad central directory');
    const crc = v.getUint32(p + 16, true);
    const size = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = bytes.subarray(start, start + size);
    if (crc32(data) !== crc) throw new Error(`bad crc: ${name}`);
    out.set(name, dec.decode(data));
    p += 46 + nameLen;
  }
  return out;
}

const unesc = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');

export function readXlsx(bytes: Uint8Array): ReadSheet[] {
  const files = unzipStored(bytes);
  const book = files.get('xl/workbook.xml') ?? '';
  const names = [...book.matchAll(/<sheet name="([^"]*)"/g)].map((m) => unesc(m[1]));
  return names.map((name, i) => {
    const xml = files.get(`xl/worksheets/sheet${i + 1}.xml`) ?? '';
    const rows = [...xml.matchAll(/<row [^>]*>(.*?)<\/row>/g)].map((r) =>
      [...r[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*)>(.*?)<\/c>/g)].map((c): ReadCell => {
        if (c[2].includes('t="inlineStr"')) {
          const t = /<t[^>]*>(.*?)<\/t>/.exec(c[3]);
          return { ref: c[1], type: 's', value: unesc(t?.[1] ?? '') };
        }
        return { ref: c[1], type: 'n', value: Number(/<v>(.*?)<\/v>/.exec(c[3])?.[1]) };
      }),
    );
    return { name, rtl: xml.includes('rightToLeft="1"'), rows };
  });
}
