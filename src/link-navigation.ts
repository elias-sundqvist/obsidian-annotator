/** Intercept only recognized annotation links; preserve Obsidian's normal routing. */
// `never[]` is a bound any function's arguments meet: `unknown[]` would refuse the host's own signature.
export function installAnnotationLinks<T extends { openLinkText: (...args: never[]) => Promise<void> }>(
    workspace: T,
    route: (...args: Parameters<T['openLinkText']>) => Promise<boolean>
) {
    const original = workspace.openLinkText;
    const wrapped = async (...args: Parameters<T['openLinkText']>) => {
        if (!(await route(...args))) await original.apply(workspace, args);
    };
    workspace.openLinkText = wrapped as T['openLinkText'];
    return () => {
        if (workspace.openLinkText === wrapped) workspace.openLinkText = original;
    };
}
