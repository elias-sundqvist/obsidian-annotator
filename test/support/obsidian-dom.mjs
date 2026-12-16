// Loaded before every test file (`node --import`, see "test:reader" in package.json). Obsidian gives each of its windows
// functions for making elements, and every node the way to its window (`node.win`); a window jsdom makes has neither.
// Here each gets them, doing what Obsidian's do as far as the reader uses them.
import { createRequire } from 'node:module';

const jsdom = createRequire(import.meta.url)('jsdom');

function equip(window) {
    const { document, Node, Element } = window;
    const getter = (target, name, get) => Object.defineProperty(target, name, { configurable: true, get });
    getter(Node.prototype, 'doc', function () { return this.ownerDocument || document; });
    getter(Node.prototype, 'win', function () { return this.doc.defaultView || window; });
    Element.prototype.setCssStyles = function (styles) { Object.assign(this.style, styles); };
    const dress = (element, options, callback) => {
        const { cls, text, attr } = typeof options === 'string' ? { cls: options } : options || {};
        if (cls) element.classList.add(...[cls].flat().flatMap(names => names.split(' ')).filter(Boolean));
        if (text) element.textContent = text;
        for (const [name, value] of Object.entries(attr || {})) element.setAttribute(name, String(value));
        callback?.(element);
        return element;
    };
    window.createEl = (tag, options, callback) => dress(document.createElement(tag), options, callback);
    window.createDiv = (options, callback) => window.createEl('div', options, callback);
    window.createSpan = (options, callback) => window.createEl('span', options, callback);
    window.createSvg = (tag, options, callback) => dress(document.createElementNS('http://www.w3.org/2000/svg', tag), options, callback);
    window.createFragment = callback => { const fragment = document.createDocumentFragment(); callback?.(fragment); return fragment; };
}

jsdom.JSDOM = class JSDOM extends jsdom.JSDOM {
    constructor(...input) { super(...input); equip(this.window); }
};
