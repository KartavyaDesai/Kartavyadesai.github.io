// Entry point: loads data, renders the page, wires language switching and easter eggs.
import { loadAll, resolve } from './data.js';
import { getInitialLang, saveLang, renderToggle } from './language.js';
import { RENDERERS, el } from './renderer.js';
import { renderNav } from './navigation.js';
import { initPet } from './interactions/pet.js';
import { initPortal } from './interactions/portal.js';

const HOME_LIMIT = 10;
// Works at a domain root and under a repo subpath (resolved from this file's URL).
const root = new URL('../../', import.meta.url);
const page = document.body.dataset.page || 'home';

let lang = 'en';
let raw = null; // content exactly as written in the JSON files
let data = null; // content resolved for the current language
let portal = null;

async function setLang(next) {
    raw = raw || (await loadAll(root));
    const resolved = resolve(raw, next);
    if (!resolved.ui?.sections) throw new Error('UI strings missing');
    lang = next;
    data = resolved;
    saveLang(lang);
    render();
}

function render() {
    const ui = data.ui;
    const ctx = {
        data, ui, page, limit: HOME_LIMIT,
        homeUrl: root.pathname,
        listUrl: root.pathname + 'complete-list/',
    };
    document.documentElement.lang = lang;
    document.title = page === 'home' ? ui.meta?.title || data.profile.name : ui.meta?.completeTitle || ui.meta?.title;

    renderToggle(document.getElementById('lang-toggle'), ui, lang, (l) => setLang(l).catch(showError), el);
    renderNav(document.getElementById('nav'), ctx, el);

    document.querySelectorAll('[data-render]').forEach((node) => {
        try {
            RENDERERS[node.dataset.render]?.(node, ctx);
        } catch (err) {
            console.error(`[render] ${node.dataset.render} failed`, err); // one broken block must not break the page
        }
    });
    portal?.refresh();
    document.body.classList.add('ready');
}

function showError(err) {
    console.error(err);
    const msg = data?.ui?.labels?.loadError || 'Content could not be loaded. Please refresh the page.';
    document.querySelector('.page').append(el('p', { class: 'muted', role: 'alert' }, msg));
    document.body.classList.add('ready');
}

async function boot() {
    try {
        await setLang(getInitialLang());
    } catch (err) {
        return showError(err);
    }
    const strings = () => data.ui;
    initPet({ getStrings: strings });
    portal = initPortal({
        footer: document.getElementById('footer'),
        getEntries: () => (Array.isArray(data.reading?.items) ? data.reading.items : []),
        getStrings: () => data.ui.portal || {},
    });
    portal.refresh();
}

boot();
