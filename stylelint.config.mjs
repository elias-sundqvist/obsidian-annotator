import obsidianmd from 'stylelint-config-obsidianmd';

const browsers = obsidianmd.rules['plugin/no-unsupported-browser-features'];

/**
 * Obsidian's own CSS rules (stylelint-config-obsidianmd) on stylelint's
 * recommended set. The formatting and naming conventions of
 * stylelint-config-standard, which Obsidian's config also brings, are left
 * out: following them would rewrite most of the stylesheet without changing
 * what it does.
 * @type {import('stylelint').Config}
 */
export default {
    extends: ['stylelint-config-recommended'],
    plugins: obsidianmd.plugins,
    rules: {
        ...obsidianmd.rules,
        // Annotator supports Obsidian 1.11.4, which runs Electron 39. "Partial support" in the browser data
        // names parts of a feature these rules do not use (text-decoration-skip, clip-path on external SVG
        // shapes, column breaks), so only features missing outright are reported.
        'plugin/no-unsupported-browser-features': [
            true,
            { ...browsers[1], browsers: ['electron >= 39'], ignorePartialSupport: true }
        ],
        // A second declaration with another value is a fallback: the first is what an older phone's web view
        // (iOS 15, which has no container query units) keeps when it cannot read the second.
        'declaration-block-no-duplicate-properties': [
            true,
            { severity: 'warning', ignore: ['consecutive-duplicates-with-different-values'] }
        ],
        // The stylesheet is ordered by component, not by specificity; this rule's guess at a mistake
        // fires on most rules that style the same element in two components.
        'no-descending-specificity': null
    }
};
