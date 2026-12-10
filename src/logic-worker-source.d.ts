/**
 * The built worker script (logic-worker.ts), as the body of a function of the worker's `self`. Provided by build.mjs.
 * It uses nothing from outside itself, so its own source text is a whole worker script too.
 */
declare module 'logic-worker-source' {
    /** `self` is the worker's own, or a stand-in with `onmessage` and `postMessage`, which the script sets and calls. */
    const logicWorker: (self: object) => void;
    export default logicWorker;
}
