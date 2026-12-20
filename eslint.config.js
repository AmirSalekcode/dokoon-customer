import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import dokoon from './scripts/eslint-app-boundaries.mjs';

const NO_HEX_STYLE = {
  selector: "JSXAttribute[name.name='style'] Literal[value=/#[0-9a-fA-F]{3,8}\\b/]",
  message: 'Use design tokens (var(--…)) instead of hard-coded colors.',
};
const RAW_HTML = 'No raw HTML in the site (KAN-171): render text, never HTML strings.';
const NO_RAW_HTML = [
  { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: RAW_HTML },
  {
    selector: 'AssignmentExpression > MemberExpression.left[property.name=/^(innerHTML|outerHTML)$/]',
    message: RAW_HTML,
  },
  { selector: "CallExpression[callee.property.name='insertAdjacentHTML']", message: RAW_HTML },
  {
    selector: "CallExpression[callee.object.name='document'][callee.property.name=/^(write|writeln)$/]",
    message: RAW_HTML,
  },
];

export default tseslint.config(
  {
    ignores: [
      'dist',
      'dist-panel',
      'dist-courier',
      'dist-site',
      'dist-site-mock',
      'dist-admin-mock',
      'dist-admin',
      'dev-dist',
      'storybook-static',
      'android',
      'android-panel/android',
      'android-courier/android',
      'prototype',
      'prototype-restaurant',
      'prototype-courier',
      'prototype-site',
      'prototype-admin',
      'public/mockServiceWorker.js',
      'public-site/mockServiceWorker.js',
      'src/api/schema.d.ts',
      'src/panel/api/schema.d.ts',
      'public-panel/mockServiceWorker.js',
      'src/courier/api/schema.d.ts',
      'src/admin/api/schema.d.ts',
      'public-admin/mockServiceWorker.js',
      'public-courier/mockServiceWorker.js',
      'test-results',
      'playwright-report',
    ],
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2023, globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh, dokoon },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': 'off',
      // Customer app ↔ restaurant panel import boundary (D-91).
      'dokoon/app-boundaries': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Design rule: no hard-coded colors in components (tokens only). Inline style hex is flagged.
      'no-restricted-syntax': ['error', NO_HEX_STYLE],
    },
  },
  {
    // KAN-171: the public site never renders raw HTML (ROADMAP-SITE §2); server text is plain text.
    // A later `no-restricted-syntax` replaces the earlier one, so the design rule is repeated here.
    files: ['src/site/**/*.{ts,tsx}', 'src/admin/**/*.{ts,tsx}'],
    rules: { 'no-restricted-syntax': ['error', NO_HEX_STYLE, ...NO_RAW_HTML] },
  },
  {
    // Story render functions use hooks for interactive demos.
    files: ['**/*.stories.tsx'],
    rules: { 'react-hooks/rules-of-hooks': 'off' },
  },
);
