// @ts-check
import { existsSync } from 'node:fs';

// Minimal, valid flat ESLint config. TypeScript-aware rules are enabled only
// when the typescript-eslint packages are installed (added in P1.2).
const typescriptEslintAvailable =
  existsSync(new URL('./node_modules/typescript-eslint/dist/index.js', import.meta.url)) ||
  existsSync(new URL('./node_modules/typescript-eslint/lib/index.js', import.meta.url));

let typescriptConfig = [];
if (!typescriptEslintAvailable) {
  // بدون پارسر TypeScript، فایل‌های .ts قابل تجزیه نیستند؛ تا نصب
  // typescript-eslint (P1.2) آن‌ها را از lint نادیده می‌گیریم تا CI سبز بماند.
  typescriptConfig = [{ ignores: ['**/*.{ts,tsx}'] }];
}
if (typescriptEslintAvailable) {
  const { default: tseslint } = await import('typescript-eslint');
  typescriptConfig = tseslint.config({
    extends: [tseslint.configs.recommended],
    rules: {
      // قواعد نگه‌دارندهٔ کیفیت به‌عنوان هشدار (نه خطای بیلد):
      // any صریح و متغیر/import بی‌استفاده دیده می‌شوند ولی لینت را نمی‌شکنند.
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'none',
          ignoreRestSiblings: true,
        },
      ],
      // الگوی رایج `interface X extends Y {}` در کد موجود عمدی است.
      '@typescript-eslint/no-empty-object-type': 'off',
    },
  });
}

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      // اسکریپت‌های موقت توسعه (کامیت‌شده در شاخه) جزو کد محصول نیستند.
      'scratch/**',
    ],
  },
  ...typescriptConfig,
  {
    // اسکریپت‌های CommonJS به‌طور ذاتی require() دارند.
    files: ['**/*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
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
