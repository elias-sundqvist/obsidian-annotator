// The rules Obsidian's community review applies (eslint-plugin-obsidianmd's recommended config: ESLint and
// typescript-eslint's type-checked recommended rules, Obsidian's own rules, and the rules about directive comments),
// plus browser compatibility, for the plugin's source and the files the review reads beside it (manifest.json and
// package.json). Run from the repository root (`npm run lint`), so those files are linted too. Formatting is
// Prettier's (.prettierrc.json); eslint-config-prettier switches off the rules that would argue with it.
import { defineConfig, globalIgnores } from 'eslint/config';
import obsidianmd from 'eslint-plugin-obsidianmd';
import compat from 'eslint-plugin-compat';
import prettier from 'eslint-config-prettier';

export default defineConfig([
    // Only the plugin's source is plugin code: the build script, proofs, tests, tools and site run in Node or elsewhere.
    globalIgnores(['**', '!src', '!src/**', '!manifest.json', '!package.json']),
    ...obsidianmd.configs.recommended,
    {
        files: ['src/**/*.ts'],
        extends: [compat.configs['flat/recommended']],
        languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } }
    },
    {
        files: ['src/**/*.ts'],
        rules: {
            // A name that begins with an underscore says it is not used on purpose (a value taken out of a pattern to drop it).
            '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }],
            // Obsidian 1.13's declarative settings would redraw the settings tab, which is drawn by hand
            // and in groups that open and close, and it needs 1.13's own typings; the plugin supports 1.11.4.
            'obsidianmd/settings-tab/prefer-setting-definitions': 'off'
        }
    },
    prettier
]);
