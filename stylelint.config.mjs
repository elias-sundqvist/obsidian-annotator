import obsidianmd from 'stylelint-config-obsidianmd';

/**
 * Obsidian's own CSS rules (stylelint-config-obsidianmd), as they are, on stylelint's recommended set: what they
 * report here is what the review on the community site reports. The formatting and naming conventions of
 * stylelint-config-standard, which Obsidian's config also brings, are left out: the review does not report them,
 * and following them would rewrite most of the stylesheet without changing what it does.
 * @type {import('stylelint').Config}
 */
export default {
    extends: ['stylelint-config-recommended'],
    plugins: obsidianmd.plugins,
    rules: {
        ...obsidianmd.rules,
        // The review warns of this one; here it is an error, so that a clean lint is a clean review.
        'declaration-no-important': true,
        // The review does not report this one either. The stylesheet is ordered by component, not by specificity, and
        // the rule's guess at a mistake fires on most rules that style the same element in two components.
        'no-descending-specificity': null
    }
};
