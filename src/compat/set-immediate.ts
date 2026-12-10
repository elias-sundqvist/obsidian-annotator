// jszip (which opens EPUB, FB3 and zipped FB2 books) yields between its steps with `setImmediate`. Its own build
// carries a polyfill for browsers that lack it, and one of that polyfill's ways creates <script> elements at runtime.
// The plugin bundles jszip from its source instead (build.mjs), with this in the polyfill's place: the native
// function where there is one (Obsidian on the desktop), and otherwise a task posted through a MessageChannel, the
// same kind of task the polyfill would have used on a phone. Nothing is added to the window.
type Callback = () => void;
let channel: MessageChannel | undefined;
const waiting: Callback[] = [];

export function immediate(callback: Callback): void {
    if (typeof setImmediate === 'function') {
        setImmediate(callback);
        return;
    }
    if (!channel) {
        channel = new MessageChannel();
        channel.port1.onmessage = () => waiting.shift()?.();
    }
    waiting.push(callback);
    channel.port2.postMessage(0);
}
