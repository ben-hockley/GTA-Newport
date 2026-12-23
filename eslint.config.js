import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';
import { folderBoundaries } from './tools/lint/folder-boundaries.ts';

export default defineConfig(
  globalIgnores(['dist/', '.shots/', '.cache/', 'assets/raw/']),
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['src/**/*.ts'],
    plugins: { local: { rules: { 'folder-boundaries': folderBoundaries } } },
    rules: { 'local/folder-boundaries': 'error' },
  },
);
