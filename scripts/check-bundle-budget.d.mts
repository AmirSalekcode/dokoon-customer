/** Types for scripts/check-bundle-budget.mjs (imported by its vitest). */
export declare const SITE_BUDGET_KB: number;
export declare function initialChunks(dir: string, htmlFile: string): string[];
export declare function measure(
  dir: string,
  htmlFile: string,
): { chunks: { file: string; raw: number; gzip: number }[]; totalGzip: number };
