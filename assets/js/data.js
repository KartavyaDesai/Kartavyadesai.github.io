// Loads the JSON content (one file per topic) and picks the right language.
//
// Translatable text is written inline as { "en": "...", "de": "..." }.
// Anything that is a plain value (name, role, project title, URL, tech stack…) is
// used as-is in every language. If a translation is missing, English is used.

import { LANGS } from './language.js';

export const FILES = ['ui', 'profile', 'experience', 'projects', 'reading'];
const cache = new Map();

async function fetchJSON(url) {
    if (cache.has(url)) return cache.get(url);
    const p = fetch(url)
        .then((r) => {
            if (!r.ok) throw new Error(`${r.status} ${url}`);
            return r.json();
        })
        .catch((err) => {
            console.warn('[data] could not load', url, err);
            return null;
        });
    cache.set(url, p);
    return p;
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const isLocalized = (o) => {
    const keys = Object.keys(o);
    return keys.length > 0 && keys.every((k) => LANGS.includes(k));
};
const has = (v) => v !== undefined && v !== null && v !== '';

/** Replaces every {en, de} object in `node` with the text for `lang`. */
export function resolve(node, lang) {
    if (Array.isArray(node)) return node.map((n) => resolve(n, lang));
    if (isObj(node)) {
        if (isLocalized(node)) {
            const picked = has(node[lang]) ? node[lang] : has(node.en) ? node.en : node[Object.keys(node)[0]];
            return resolve(picked, lang);
        }
        return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, resolve(v, lang)]));
    }
    return node;
}

/** Loads all content files once. Returns { ui, profile, experience, projects, reading } (raw, unresolved). */
export async function loadAll(root) {
    const entries = await Promise.all(
        FILES.map(async (f) => [f, (await fetchJSON(new URL(`data/${f}.json`, root).href)) ?? {}])
    );
    return Object.fromEntries(entries);
}
