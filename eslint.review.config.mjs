// The rules of the version of eslint-plugin-obsidianmd that the community site's "Review branch" runs: what it reports
// on this source is what that version reports, finding for finding. It is older than the one in eslint.config.mjs and
// differs from it (it looks for document.createElement in every document, for one), and both call themselves
// "obsidianmd", so it has a configuration of its own. `npm run lint` runs both.
import { defineConfig, globalIgnores } from 'eslint/config';
import obsidianmd from 'eslint-plugin-obsidianmd-review';

export default defineConfig([
    globalIgnores(['**', '!src', '!src/**']),
    ...obsidianmd.configs.recommended,
    {
        files: ['src/**/*.ts'],
        languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
        rules: {
            // This version of the rule stops with an error on this package.json. eslint.config.mjs runs the later one.
            'obsidianmd/no-unsupported-api': 'off',
            // Neither is among what the site reports. The compiler knows which names exist, and the later version of the
            // plugin checks the wording.
            'no-undef': 'off',
            'obsidianmd/ui/sentence-case': 'off',
            // As in eslint.config.mjs.
            '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' }]
        }
    }
]);
