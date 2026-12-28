/** Types for scripts/check-no-demo.mjs (imported by scripts/check-no-demo.test.ts and src/admin/mocks/demo.test.ts). */
export declare const DEMO_MARKERS: readonly string[];
export declare const ADMIN_DEMO_MARKERS: readonly string[];
export declare function findDemoMarkers(
  files: { file: string; text: string }[],
  markers?: readonly string[],
): { file: string; marker: string }[];
