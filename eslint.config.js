// @ts-check
import { existsSync } from 'node:fs';

// Minimal, valid flat ESLint config. TypeScript-aware rules are enabled only
// when the typescript-eslint packages are installed.
const typescriptEslintAvailable =
  existsSync(new URL('./node_modules/typescript-eslint/dist/index.js', import.meta.url)) ||
  existsSync(new URL('./node_modules/typescript-eslint/lib/index.js', import.meta.url));

let typescriptConfig = [];
if (typescriptEslintAvailable) {
  const { default: tseslint } = await import('typescript-eslint');
  typescriptConfig = tseslint.config(
    {
      extends: [tseslint.configs.recommended],
    },
    {
      files: ['**/*.{ts,tsx}'],
      rules: {
        // `_`-prefixed names are intentionally unused (mirrors tsc noUnusedLocals).
        '@typescript-eslint/no-unused-vars': [
          'error',
          {
            varsIgnorePattern: '^_',
            argsIgnorePattern: '^_',
            caughtErrorsIgnorePattern: '^_',
          },
        ],
        // The kysely data-mapping layers use `any` pervasively for DB rows;
        // a dedicated typing pass is tracked separately. tsc strict still
        // applies to everything, so this only silences the style rule.
        '@typescript-eslint/no-explicit-any': 'off',
      },
    },
  );
}

export default [
  { ignores: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/coverage/**', '**/scratch/**', 'scratch/**', 'eslint-out.txt', 'eslint-full.txt'] },
  ...typescriptConfig,
  {
    files: ['**/*.{js,mjs,cjs,ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
    },
    rules: {
      'no-console': 'off',
    },
  },
];
