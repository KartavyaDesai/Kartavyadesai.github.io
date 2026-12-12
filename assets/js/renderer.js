// Reusable rendering functions. They take a container + context and build DOM
// from JSON. Missing/optional fields are skipped; nothing is injected as raw HTML.

export function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
        if (v == null || v === false) continue;
        if (k === 'class') n.className = v;
        else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) {
        if (c == null || c === false) continue;
        n.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return n;
}

// Tiny inline markup used in JSON strings:
//   {g|text} green highlight   {y|text} yellow highlight   [label](url) link
const TOKEN = /\{(g|y)\|([^}]*)\}|\[([^\]]+)\]\(([^)\s]+)\)/g;
const safeUrl = (u) => (/^(https?:|mailto:|\/|\.|#)/i.test(u) ? u : null);

export function rich(text) {
    const frag = document.createDocumentFragment();
    if (typeof text !== 'string') return frag;
    let last = 0, m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(text))) {
        if (m.index > last) frag.append(text.slice(last, m.index));
        if (m[1]) frag.append(el('span', { class: m[1] === 'g' ? 'highlight-green' : 'highlight' }, m[2]));
        else {
            const href = safeUrl(m[4]);
            frag.append(href ? el('a', { href }, m[3]) : m[3]);
        }
        last = TOKEN.lastIndex;
    }
    if (last < text.length) frag.append(text.slice(last));
    return frag;
}

const fill = (c, ...kids) => c.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
const items = (d) => (Array.isArray(d?.items) ? d.items.filter((i) => i && typeof i === 'object') : []);
const h2 = (text) => el('h2', {}, el('span', { class: 'highlight' }, text));
const t = (v, fallback = '') => (typeof v === 'string' ? v : fallback);

function entryList(list) {
    return el(
        'ul',
        { class: 'reading-list' },
        list.map((e) =>
            el('li', {}, e.url ? el('a', { href: e.url, target: '_blank', rel: 'noopener' }, t(e.title, e.url)) : t(e.title))
        )
    );
}

export const RENDERERS = {
    title: (c, { data, ui, page }) =>
        fill(c, el('span', { class: 'highlight' }, page === 'home' ? t(data.profile.name) : t(ui.completePage?.title))),

    subtitle: (c, { data, ui, page }) =>
        fill(c, page === 'home' ? rich(data.profile.subtitle) : t(ui.completePage?.subtitle)),

    about: (c, { data, ui }) =>
        fill(c, h2(ui.sections.about), ...[].concat(data.profile.about || []).map((p) => el('p', {}, rich(p)))),

    experience: (c, { data, ui }) =>
        fill(c, 
            h2(ui.sections.experience),
            items(data.experience).map((e) =>
                el(
                    'div',
                    { class: 'item' },
                    el('h3', {}, [t(e.role), e.org ? ` | ${e.org}` : '']),
                    e.period && el('span', { class: 'meta' }, e.period),
                    e.summary && el('p', {}, rich(e.summary))
                )
            )
        ),

    skills: (c, { data, ui }) =>
        fill(c, h2(ui.sections.skills), el('p', {}, (data.profile.skills || []).join(', '))),

    projects: (c, { data, ui }) =>
        fill(c, 
            h2(ui.sections.projects),
            items(data.projects).map((p) =>
                el(
                    'article',
                    { class: 'project' },
                    el('header', { class: 'project-header' }, el('h3', {}, t(p.name)), p.tag && el('span', { class: 'project-tag' }, p.tag)),
                    p.image && el('img', { class: 'project-image', src: p.image, alt: t(p.imageAlt), loading: 'lazy', decoding: 'async' }),
                    p.summary && el('p', { class: 'project-desc' }, rich(p.summary)),
                    (p.focus || p.stack) &&
                        el(
                            'ul',
                            { class: 'project-meta' },
                            p.focus && el('li', {}, el('strong', {}, ui.labels.focus), ' ', p.focus),
                            p.stack && el('li', {}, el('strong', {}, ui.labels.stack), ' ', p.stack)
                        ),
                    Array.isArray(p.links) && p.links.length > 0 &&
                        el('div', { class: 'project-links' }, p.links.filter((l) => l?.url).map((l) => el('a', { href: l.url }, t(l.label, l.url))))
                )
            )
        ),

    // Homepage: one list, capped, with a link to the complete list when more exist.
    reading: (c, { data, ui, listUrl, limit }) => {
        const all = items(data.reading);
        fill(
            c,
            h2(ui.sections.reading),
            all.length ? entryList(all.slice(0, limit)) : el('p', { class: 'muted' }, ui.labels.empty),
            all.length > limit && el('p', { class: 'explore' }, el('a', { href: listUrl }, ui.labels.exploreAll))
        );
    },

    connect: (c, { data, ui }) => fill(c, h2(ui.sections.connect), el('p', {}, rich(data.profile.connect))),

    // Complete list page: the same list, no cap.
    'list-reading': (c, { data, ui }) => {
        const all = items(data.reading);
        fill(c, h2(ui.sections.reading), all.length ? entryList(all) : el('p', { class: 'muted' }, ui.labels.empty));
    },

    footer: (c, { ui }) => fill(c, t(ui.footer)),
};
